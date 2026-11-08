"""Permission-checked authoring and publication workflow for Radar content."""

import hashlib
import json

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from core.models import (
    RegulatoryApplicabilityCondition,
    RegulatoryAuditEvent,
    RegulatorySourceCheck,
    RegulatoryUpdate,
    RegulatoryUpdateRevision,
)


def _require_permission(actor, permission):
    if not actor or not actor.is_authenticated or not actor.has_perm(permission):
        raise PermissionDenied("You are not authorized to perform this action.")


def _audit(update, action, *, actor=None, revision=None, details=None):
    return RegulatoryAuditEvent.objects.create(
        update=update,
        revision=revision,
        actor=actor,
        action=action,
        details=details or {},
    )


def revision_fingerprint(revision):
    """Bind each review check to the exact bilingual content and rule set."""
    fields = (
        "title_en", "title_ar", "summary_en", "summary_ar", "source_url",
        "source_reference", "publication_date", "effective_from", "effective_until",
        "review_due_on", "scope", "jurisdiction", "uncertainty_label", "authority_id",
    )
    payload = {field: str(getattr(revision, field) or "") for field in fields}
    payload["rules"] = []
    for rule in revision.applicability_rules.order_by("id"):
        payload["rules"].append({
            "logic": rule.logic,
            "name_en": rule.name_en,
            "name_ar": rule.name_ar,
            "order": rule.order,
            "conditions": [
                {
                    "dimension": condition.dimension,
                    "operator": condition.operator,
                    "industry_id": condition.industry_id,
                    "activity_id": condition.activity_id,
                    "location_id": condition.location_id,
                    "question_id": condition.question_id,
                    "expected_value": condition.expected_value,
                    "unknown_values": condition.unknown_values,
                    "explanation_en": condition.explanation_en,
                    "explanation_ar": condition.explanation_ar,
                }
                for condition in rule.conditions.order_by("id")
            ],
        })
    encoded = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


@transaction.atomic
def create_regulatory_update(*, actor, reference_code):
    _require_permission(actor, "core.add_regulatoryupdate")
    update = RegulatoryUpdate.objects.create(
        reference_code=reference_code.strip(),
        created_by=actor,
    )
    _audit(update, RegulatoryAuditEvent.Action.CREATED, actor=actor)
    return update


@transaction.atomic
def create_initial_revision(*, actor, update, fields):
    _require_permission(actor, "core.change_regulatoryupdate")
    update = RegulatoryUpdate.objects.select_for_update().get(pk=update.pk)
    if update.publication_status != RegulatoryUpdate.PublicationStatus.DRAFT:
        raise ValidationError("Initial content can only be added to a draft update.")
    if update.revisions.exists():
        raise ValidationError("This update already has a revision.")
    revision = RegulatoryUpdateRevision(
        update=update,
        revision_number=1,
        created_by=actor,
        **fields,
    )
    revision.full_clean()
    revision.save()
    _audit(
        update,
        RegulatoryAuditEvent.Action.REVISED,
        actor=actor,
        revision=revision,
        details={"revision_number": revision.revision_number},
    )
    return revision


@transaction.atomic
def create_revision(*, actor, update):
    _require_permission(actor, "core.change_regulatoryupdate")
    update = RegulatoryUpdate.objects.select_for_update().get(pk=update.pk)
    if update.publication_status != RegulatoryUpdate.PublicationStatus.PUBLISHED:
        raise ValidationError("Only a published update can be revised.")
    if update.current_published_revision_id is None:
        raise ValidationError("The published update has no current revision.")
    if update.revisions.filter(
        status__in=[
            RegulatoryUpdateRevision.Status.DRAFT,
            RegulatoryUpdateRevision.Status.IN_REVIEW,
        ]
    ).exists():
        raise ValidationError("A draft or in-review revision already exists.")
    current = update.current_published_revision
    if current.status != RegulatoryUpdateRevision.Status.PUBLISHED:
        raise ValidationError("The update's current revision is not published.")
    fields = {
        field: getattr(current, field)
        for field in (
            "title_en", "title_ar", "summary_en", "summary_ar", "authority",
            "source_url", "source_reference", "publication_date", "effective_from",
            "effective_until", "review_due_on", "scope", "jurisdiction",
            "uncertainty_label",
        )
    }
    revision = RegulatoryUpdateRevision.objects.create(
        update=update,
        revision_number=current.revision_number + 1,
        created_by=actor,
        **fields,
    )
    for rule in current.applicability_rules.all():
        new_rule = rule.__class__.objects.create(
            revision=revision,
            name_en=rule.name_en,
            name_ar=rule.name_ar,
            logic=rule.logic,
            order=rule.order,
        )
        for condition in rule.conditions.all():
            RegulatoryApplicabilityCondition.objects.create(
                rule=new_rule,
                dimension=condition.dimension,
                operator=condition.operator,
                industry_id=condition.industry_id,
                activity_id=condition.activity_id,
                location_id=condition.location_id,
                question_id=condition.question_id,
                expected_value=condition.expected_value,
                unknown_values=condition.unknown_values,
                explanation_en=condition.explanation_en,
                explanation_ar=condition.explanation_ar,
            )
    _audit(
        update,
        RegulatoryAuditEvent.Action.REVISED,
        actor=actor,
        revision=revision,
        details={"revision_number": revision.revision_number},
    )
    return revision


def _validate_revision_for_review(revision):
    errors = {}
    if not revision.source_url.startswith("https://"):
        errors["source_url"] = "Use an HTTPS official source URL."
    if revision.effective_until and revision.effective_until < revision.effective_from:
        errors["effective_until"] = "End date cannot be before start date."
    latest_check = revision.source_checks.first()
    if latest_check is None or latest_check.result != RegulatorySourceCheck.Result.VERIFIED:
        errors["source_url"] = "Record a successful official source check before review."
    elif latest_check.revision_fingerprint != revision_fingerprint(revision):
        errors["source_url"] = "The revision changed after its source check; verify it again."
    rules = list(revision.applicability_rules.all())
    if revision.scope == RegulatoryUpdate.Scope.TARGETED and not rules:
        errors["applicability_rules"] = "Targeted updates need at least one rule."
    if revision.scope == RegulatoryUpdate.Scope.ALL_BUSINESSES and rules:
        errors["applicability_rules"] = "Universal updates must not have targeted rules."
    if (
        revision.scope == RegulatoryUpdate.Scope.ALL_BUSINESSES
        and revision.jurisdiction != RegulatoryUpdate.Jurisdiction.NATIONAL
    ):
        errors["jurisdiction"] = (
            "All-business updates must use national jurisdiction; use a regional "
            "or local applicability rule for narrower coverage."
        )
    configured_dimensions = set()
    for rule in rules:
        conditions = list(rule.conditions.all())
        if not conditions:
            errors["applicability_rules"] = "Each rule must have at least one condition."
        for condition in conditions:
            configured_dimensions.add(condition.dimension)
            try:
                condition.full_clean()
            except ValidationError:
                errors["applicability_rules"] = "Fix invalid applicability conditions before review."
                break
    location_dimensions = {
        RegulatoryApplicabilityCondition.Dimension.REGION,
        RegulatoryApplicabilityCondition.Dimension.CITY,
        RegulatoryApplicabilityCondition.Dimension.MUNICIPALITY,
    }
    if (
        revision.jurisdiction == RegulatoryUpdate.Jurisdiction.REGIONAL
        and not configured_dimensions.intersection(location_dimensions)
    ):
        errors["applicability_rules"] = (
            "Regional updates need a region, city, or municipality condition."
        )
    if (
        revision.jurisdiction == RegulatoryUpdate.Jurisdiction.LOCAL
        and not configured_dimensions.intersection({
            RegulatoryApplicabilityCondition.Dimension.CITY,
            RegulatoryApplicabilityCondition.Dimension.MUNICIPALITY,
        })
    ):
        errors["applicability_rules"] = (
            "Local updates need a city or municipality condition."
        )
    if errors:
        raise ValidationError(errors)


@transaction.atomic
def record_source_check(*, actor, revision, result, note=""):
    _require_permission(actor, "core.review_regulatoryupdate")
    revision = (
        RegulatoryUpdateRevision.objects.select_for_update()
        .select_related("update")
        .get(pk=revision.pk)
    )
    if revision.update.publication_status in {
        RegulatoryUpdate.PublicationStatus.ARCHIVED,
        RegulatoryUpdate.PublicationStatus.WITHDRAWN,
    }:
        raise ValidationError("Closed updates cannot be source checked.")
    if revision.status not in {
        RegulatoryUpdateRevision.Status.DRAFT,
        RegulatoryUpdateRevision.Status.IN_REVIEW,
        RegulatoryUpdateRevision.Status.PUBLISHED,
    }:
        raise ValidationError("Source checks are not allowed for this revision state.")
    if result not in RegulatorySourceCheck.Result.values:
        raise ValidationError("Select a valid source-check result.")
    if result != RegulatorySourceCheck.Result.VERIFIED and not note.strip():
        raise ValidationError("Provide a note for an unsuccessful source check.")
    check = RegulatorySourceCheck.objects.create(
        revision=revision,
        checked_by=actor,
        result=result,
        revision_fingerprint=revision_fingerprint(revision),
        note=note.strip(),
    )
    _audit(
        revision.update,
        RegulatoryAuditEvent.Action.SOURCE_CHECKED,
        actor=actor,
        revision=revision,
        details={"result": result},
    )
    return check


@transaction.atomic
def submit_for_review(*, actor, revision):
    _require_permission(actor, "core.review_regulatoryupdate")
    revision = RegulatoryUpdateRevision.objects.select_for_update().select_related("update").get(pk=revision.pk)
    if revision.status != RegulatoryUpdateRevision.Status.DRAFT:
        raise ValidationError("Only draft revisions can be submitted for review.")
    if revision.update.publication_status in {
        RegulatoryUpdate.PublicationStatus.ARCHIVED,
        RegulatoryUpdate.PublicationStatus.WITHDRAWN,
    }:
        raise ValidationError("Closed updates cannot be submitted for review.")
    _validate_revision_for_review(revision)
    RegulatoryUpdateRevision.objects.filter(pk=revision.pk).update(
        status=RegulatoryUpdateRevision.Status.IN_REVIEW,
    )
    update = revision.update
    if update.current_published_revision_id is None:
        RegulatoryUpdate.objects.filter(pk=update.pk).update(
            publication_status=RegulatoryUpdate.PublicationStatus.IN_REVIEW,
            updated_at=timezone.now(),
        )
    _audit(update, RegulatoryAuditEvent.Action.SUBMITTED_FOR_REVIEW, actor=actor, revision=revision)
    return revision


@transaction.atomic
def return_to_draft(*, actor, revision, reason):
    _require_permission(actor, "core.review_regulatoryupdate")
    if not reason.strip():
        raise ValidationError("Provide a reason for returning this revision to draft.")
    revision = RegulatoryUpdateRevision.objects.select_for_update().select_related("update").get(pk=revision.pk)
    if revision.status != RegulatoryUpdateRevision.Status.IN_REVIEW:
        raise ValidationError("Only in-review revisions can be returned to draft.")
    RegulatoryUpdateRevision.objects.filter(pk=revision.pk).update(
        status=RegulatoryUpdateRevision.Status.DRAFT,
    )
    update = revision.update
    if update.current_published_revision_id is None:
        RegulatoryUpdate.objects.filter(pk=update.pk).update(
            publication_status=RegulatoryUpdate.PublicationStatus.DRAFT,
            updated_at=timezone.now(),
        )
    _audit(
        update,
        RegulatoryAuditEvent.Action.RETURNED_TO_DRAFT,
        actor=actor,
        revision=revision,
        details={"reason": reason.strip()},
    )
    return revision


@transaction.atomic
def publish_revision(*, actor, revision):
    _require_permission(actor, "core.publish_regulatoryupdate")
    revision = RegulatoryUpdateRevision.objects.select_for_update().select_related("update").get(pk=revision.pk)
    update = RegulatoryUpdate.objects.select_for_update().get(pk=revision.update_id)
    if revision.status != RegulatoryUpdateRevision.Status.IN_REVIEW:
        raise ValidationError("Only in-review revisions can be published.")
    if update.publication_status in {
        RegulatoryUpdate.PublicationStatus.ARCHIVED,
        RegulatoryUpdate.PublicationStatus.WITHDRAWN,
    }:
        raise ValidationError("Archived or withdrawn updates cannot be published.")
    _validate_revision_for_review(revision)
    previous = update.current_published_revision
    if previous and previous.pk != revision.pk:
        RegulatoryUpdateRevision.objects.filter(pk=previous.pk).update(
            status=RegulatoryUpdateRevision.Status.SUPERSEDED,
        )
        _audit(
            update,
            RegulatoryAuditEvent.Action.SUPERSEDED,
            actor=actor,
            revision=previous,
            details={"replaced_by_revision": revision.revision_number},
        )
    published_at = timezone.now()
    RegulatoryUpdateRevision.objects.filter(pk=revision.pk).update(
        status=RegulatoryUpdateRevision.Status.PUBLISHED,
        published_by=actor,
        published_at=published_at,
    )
    RegulatoryUpdate.objects.filter(pk=update.pk).update(
        current_published_revision=revision,
        publication_status=RegulatoryUpdate.PublicationStatus.PUBLISHED,
        updated_at=published_at,
    )
    _audit(
        update,
        RegulatoryAuditEvent.Action.PUBLISHED,
        actor=actor,
        revision=revision,
        details={"revision_number": revision.revision_number},
    )
    return revision


def _close_update(*, actor, update, status, reason, permission, revision_status, action):
    _require_permission(actor, permission)
    if not reason.strip():
        raise ValidationError("Provide a reason for this status change.")
    update = RegulatoryUpdate.objects.select_for_update().get(pk=update.pk)
    if update.publication_status not in {
        RegulatoryUpdate.PublicationStatus.PUBLISHED,
        RegulatoryUpdate.PublicationStatus.DRAFT,
        RegulatoryUpdate.PublicationStatus.IN_REVIEW,
    }:
        raise ValidationError("This update is already closed.")
    with transaction.atomic():
        revisions = update.revisions.filter(
            status__in=[
                RegulatoryUpdateRevision.Status.DRAFT,
                RegulatoryUpdateRevision.Status.IN_REVIEW,
                RegulatoryUpdateRevision.Status.PUBLISHED,
            ]
        )
        revision = update.current_published_revision
        revisions.update(status=revision_status)
        RegulatoryUpdate.objects.filter(pk=update.pk).update(
            publication_status=status,
            updated_at=timezone.now(),
        )
        _audit(
            update,
            action,
            actor=actor,
            revision=revision,
            details={"reason": reason.strip()},
        )
    return update


@transaction.atomic
def archive_update(*, actor, update, reason):
    return _close_update(
        actor=actor,
        update=update,
        status=RegulatoryUpdate.PublicationStatus.ARCHIVED,
        reason=reason,
        permission="core.archive_regulatoryupdate",
        revision_status=RegulatoryUpdateRevision.Status.ARCHIVED,
        action=RegulatoryAuditEvent.Action.ARCHIVED,
    )


@transaction.atomic
def withdraw_update(*, actor, update, reason):
    return _close_update(
        actor=actor,
        update=update,
        status=RegulatoryUpdate.PublicationStatus.WITHDRAWN,
        reason=reason,
        permission="core.withdraw_regulatoryupdate",
        revision_status=RegulatoryUpdateRevision.Status.WITHDRAWN,
        action=RegulatoryAuditEvent.Action.WITHDRAWN,
    )
