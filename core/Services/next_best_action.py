"""Deterministic, read-only recommendations from saved business records."""

from datetime import date, timedelta

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.utils import timezone

from core.models import Business, BusinessProfile, PathwayStep
from core.Services.compliance_service import get_business_compliance_calendar
from core.Services.regulatory_radar import get_business_regulatory_radar


PRIORITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
CATEGORY_ORDER = {
    "COMPLIANCE_DEADLINE": 0,
    "PATHWAY_STEP": 1,
    "REGULATORY_REVIEW": 2,
    "REGULATORY_CLARIFICATION": 3,
    "PATHWAY_CLARIFICATION": 4,
}


def _threshold(setting_name, default):
    try:
        return max(0, int(getattr(settings, setting_name, default)))
    except (TypeError, ValueError):
        return default


def _snapshot_dependencies_are_complete(snapshot, steps):
    """Validate the saved generator output without consulting live rules."""
    if not isinstance(snapshot, dict):
        return False
    saved_steps = snapshot.get("steps")
    missing_dependencies = snapshot.get("missing_dependencies")
    has_unresolved = snapshot.get("has_unresolved_dependencies")
    if (
        not isinstance(saved_steps, list)
        or not isinstance(missing_dependencies, list)
        or not isinstance(has_unresolved, bool)
        or has_unresolved != bool(missing_dependencies)
        or len(saved_steps) != len(steps)
    ):
        return False

    saved_orders = {}
    for saved in saved_steps:
        if not isinstance(saved, dict) or not isinstance(saved.get("service_code"), str):
            return False
        try:
            code = saved["service_code"]
            order = int(saved["order"])
        except (KeyError, TypeError, ValueError):
            return False
        if code in saved_orders:
            return False
        saved_orders[code] = order

    persisted_orders = {
        step.service_code_snapshot: step.order
        for step in steps
    }
    if saved_orders != persisted_orders:
        return False

    saved_codes = set(saved_orders)
    for dependency in missing_dependencies:
        if (
            not isinstance(dependency, (list, tuple))
            or len(dependency) != 2
            or not all(isinstance(value, str) and value for value in dependency)
        ):
            return False
        service_code, prerequisite_code = dependency
        if service_code not in saved_codes or prerequisite_code in saved_codes:
            return False
    return True


def _pathway_candidates(business, language):
    profile = (
        BusinessProfile.objects
        .select_related("pathway__current_version")
        .filter(business=business)
        .first()
    )
    if profile is None:
        return None, []
    pathway = getattr(profile, "pathway", None)
    version = pathway.current_version if pathway else None
    if version is None:
        return None, []

    steps = list(version.steps.order_by("order", "id"))
    snapshot = version.generation_snapshot
    missing_dependencies = snapshot.get("missing_dependencies") if isinstance(snapshot, dict) else None
    snapshot_is_usable = _snapshot_dependencies_are_complete(snapshot, steps)

    unresolved_codes = set()
    if isinstance(missing_dependencies, list):
        for dependency in missing_dependencies:
            if isinstance(dependency, (list, tuple)) and dependency:
                unresolved_codes.add(str(dependency[0]))
    for saved_step in steps:
        for warning in saved_step.warnings if isinstance(saved_step.warnings, list) else []:
            if isinstance(warning, str) and warning.startswith("Unresolved prerequisite:"):
                unresolved_codes.add(saved_step.service_code_snapshot)

    candidates = []
    prior_steps = []
    clarification_added = False
    for step in steps:
        if step.step_type != "SERVICE":
            prior_steps.append(step)
            continue
        if step.status in {
            PathwayStep.Status.COMPLETED,
            PathwayStep.Status.SKIPPED,
        }:
            prior_steps.append(step)
            continue

        name = (
            step.service_name_ar_snapshot
            if language == "ar"
            else step.service_name_en_snapshot
        )
        if step.status == PathwayStep.Status.BLOCKED:
            candidates.append({
                "id": f"pathway_blocked:{step.pk}",
                "category": "PATHWAY_CLARIFICATION",
                "priority": "LOW",
                "title": (
                    "راجع خطوة المسار المحظورة" if language == "ar"
                    else "Review blocked pathway step"
                ),
                "description": name,
                "explanation": (
                    "الإصدار المحفوظ الحالي يحدد حالة هذه الخطوة بأنها محظورة. هذه حالة أبلغ عنها المستخدم ولا تمثل تحققًا حكوميًا."
                    if language == "ar"
                    else "The current saved pathway marks this step BLOCKED. This is user-reported progress, not government verification."
                ),
                "related_record": {
                    "type": "PATHWAY_STEP",
                    "id": step.pk,
                    "pathway_version": version.version_number,
                    "service_code": step.service_code_snapshot,
                },
                "deadline": None,
                "effective_date": None,
                "readiness": "BLOCKED",
                "uncertainty_label": "SAVED_PATHWAY_STEP_BLOCKED",
                "verification_status": "USER_REPORTED_PROGRESS",
                "destination": {
                    "type": "PATHWAY",
                    "business_id": business.pk,
                    "pathway_version": version.version_number,
                    "pathway_step_id": step.pk,
                },
                "_sort_date": None,
                "_source_id": str(step.pk),
            })
            prior_steps.append(step)
            continue

        known_action_status = step.status in {
            PathwayStep.Status.NOT_STARTED,
            PathwayStep.Status.IN_PROGRESS,
        }
        has_saved_blocker = step.service_code_snapshot in unresolved_codes
        prior_steps_complete = all(
            prior.status == PathwayStep.Status.COMPLETED
            for prior in prior_steps
        )
        readiness_known = (
            snapshot_is_usable
            and known_action_status
            and not has_saved_blocker
            and prior_steps_complete
        )
        if readiness_known:
            candidates.append({
                "id": f"pathway_step:{step.pk}",
                "category": "PATHWAY_STEP",
                "priority": "MEDIUM",
                "title": (
                    f"ابدأ الخطوة: {name}" if language == "ar"
                    else f"Continue your pathway: {name}"
                ),
                "description": (
                    "هذه خطوة غير مكتملة في الإصدار المحفوظ الحالي لمسار منشأتك."
                    if language == "ar"
                    else "This is an unfinished step in your current saved pathway version."
                ),
                "explanation": (
                    "هذه أول خطوة خدمة غير مكتملة حسب ترتيب المسار المحفوظ، ولا يسجل الإصدار اعتمادًا سابقًا غير محسوم لها. الترتيب إرشادي ولا يثبت علاقة اعتماد نظامية."
                    if language == "ar"
                    else "This is the earliest unfinished service in the saved pathway order, and the snapshot records no unresolved prerequisite for it. Order is workflow guidance and does not establish a legal dependency."
                ),
                "related_record": {
                    "type": "PATHWAY_STEP",
                    "id": step.pk,
                    "pathway_version": version.version_number,
                    "service_code": step.service_code_snapshot,
                },
                "deadline": None,
                "effective_date": None,
                "readiness": "ACTIONABLE_FROM_SAVED_PATHWAY",
                "uncertainty_label": None,
                "verification_status": "USER_REPORTED_PROGRESS",
                "destination": {
                    "type": "PATHWAY",
                    "business_id": business.pk,
                    "pathway_version": version.version_number,
                    "pathway_step_id": step.pk,
                },
                "_sort_date": None,
                "_source_id": str(step.pk),
            })
        elif not clarification_added:
            reason = (
                "حالة الخطوة المحفوظة غير معروفة؛ يلزم التحقق قبل اعتبارها جاهزة."
                if language == "ar" and not known_action_status
                else "تحتوي بيانات المسار المحفوظة على اعتماد غير محسوم لهذه الخطوة."
                if language == "ar" and has_saved_blocker
                else "تعذر تأكيد جاهزية هذه الخطوة من معلومات الإصدار المحفوظة."
                if language == "ar"
                else "The saved step status is unrecognized; verify it before treating the step as ready."
                if not known_action_status
                else "The saved pathway records an unresolved prerequisite for this step."
                if has_saved_blocker
                else "The saved version does not provide enough dependency information to confirm this step is ready."
            )
            candidates.append({
                "id": f"pathway_clarification:{step.pk}",
                "category": "PATHWAY_CLARIFICATION",
                "priority": "LOW",
                "title": (
                    "تحقق من جاهزية خطوة المسار" if language == "ar"
                    else "Clarify pathway step readiness"
                ),
                "description": name,
                "explanation": reason,
                "related_record": {
                    "type": "PATHWAY_STEP",
                    "id": step.pk,
                    "pathway_version": version.version_number,
                    "service_code": step.service_code_snapshot,
                },
                "deadline": None,
                "effective_date": None,
                "readiness": "NEEDS_CLARIFICATION",
                "uncertainty_label": "DEPENDENCY_READINESS_UNKNOWN",
                "verification_status": "USER_REPORTED_PROGRESS",
                "destination": {
                    "type": "PATHWAY",
                    "business_id": business.pk,
                    "pathway_version": version.version_number,
                    "pathway_step_id": step.pk,
                },
                "_sort_date": None,
                "_source_id": str(step.pk),
            })
            clarification_added = True
        prior_steps.append(step)

    return version, candidates


def _compliance_candidates(*, actor, business, today, language):
    calendar = get_business_compliance_calendar(
        actor=actor,
        business_id=business.pk,
        today=today,
    )
    medium_days = _threshold("NEXT_BEST_ACTION_COMPLIANCE_MEDIUM_DAYS", 30)
    high_days = _threshold("NEXT_BEST_ACTION_COMPLIANCE_HIGH_DAYS", 7)
    cutoff = today + timedelta(days=medium_days)
    results = []
    seen = set()
    for event in calendar["events"]:
        if event["status"] != "OPEN":
            continue
        due_date = date.fromisoformat(event["due_date"])
        days_remaining = (due_date - today).days
        if due_date > cutoff:
            continue
        event_id = event["id"]
        if event_id in seen:
            continue
        seen.add(event_id)
        priority = "HIGH" if days_remaining <= high_days else "MEDIUM"
        is_overdue = days_remaining < 0
        if language == "ar":
            title = "راجع الموعد النهائي المتأخر" if is_overdue else "راجع الموعد النهائي القادم"
            description = "موعد امتثال مسجل لمنشأتك."
            explanation = "تجاوز تاريخ الاستحقاق المسجل." if is_overdue else f"يحل تاريخ الاستحقاق خلال {days_remaining} يومًا."
        else:
            title = "Review overdue compliance deadline" if is_overdue else "Review upcoming compliance deadline"
            description = "A compliance deadline recorded for your business."
            explanation = "The recorded due date has passed." if is_overdue else f"The recorded due date is in {days_remaining} days."
        results.append({
            "id": f"compliance_event:{event_id}",
            "category": "COMPLIANCE_DEADLINE",
            "priority": priority,
            "title": title,
            "description": description,
            "explanation": explanation,
            "related_record": {
                "type": "COMPLIANCE_EVENT",
                "id": event_id,
            },
            "deadline": event["due_date"],
            "effective_date": None,
            "readiness": "ACTIONABLE_REVIEW",
            "uncertainty_label": None,
            "verification_status": None,
            "destination": {
                "type": "COMPLIANCE_CALENDAR",
                "business_id": business.pk,
                "compliance_event_id": event_id,
            },
            "_sort_date": due_date,
            "_source_id": str(event_id),
        })
    return results


def _regulatory_candidates(*, actor, business, today, language):
    radar = get_business_regulatory_radar(
        actor=actor,
        business_id=business.pk,
        today=today,
        language=language,
    )
    review_days = _threshold("NEXT_BEST_ACTION_REGULATORY_REVIEW_DAYS", 30)
    results = []
    seen = set()
    radar_updates = sorted(
        radar["updates"],
        key=lambda item: (
            item.get("id", 0),
            item.get("revision", 0),
            0 if item.get("applicability_status") == "NEEDS_CLARIFICATION" else 1,
        ),
    )
    for update in radar_updates:
        status = update.get("applicability_status")
        if (
            status not in {"APPLIES", "NEEDS_CLARIFICATION"}
            or update.get("effective_status") not in {"ACTIVE", "UPCOMING"}
        ):
            continue
        update_id = update.get("id")
        revision = update.get("revision")
        key = (update_id, revision)
        if key in seen:
            continue
        seen.add(key)
        effective_date = date.fromisoformat(update["effective_from"])
        near_effective = (
            update.get("effective_status") == "UPCOMING"
            and 0 <= (effective_date - today).days <= review_days
        )
        clarification = status == "NEEDS_CLARIFICATION"
        if language == "ar":
            title = (
                "تحقق مما إذا كان التحديث التنظيمي ينطبق"
                if clarification
                else update.get("title") or "راجع التحديث التنظيمي المنشور"
            )
            description = update.get("summary") or update.get("title") or ""
            explanation = "تحتاج معلومات المنشأة إلى توضيح لتحديد مدى الانطباق." if clarification else "هذا تحديث تنظيمي منشور تطابق مع معلومات المنشأة؛ مراجعته إرشادية ولا تثبت وجود مخالفة."
        else:
            title = (
                "Clarify whether this regulatory update applies"
                if clarification
                else update.get("title") or "Review this published regulatory update"
            )
            description = update.get("summary") or update.get("title") or ""
            explanation = "Business information needs clarification to determine applicability." if clarification else "This published update matches the business information. Reviewing it is informational and does not establish noncompliance."
        radar_explanations = update.get("explanations") or []
        if clarification and radar_explanations:
            explanation = " ".join(str(item) for item in radar_explanations)
        results.append({
            "id": f"regulatory_update:{update_id}:r{revision}",
            "category": "REGULATORY_CLARIFICATION" if clarification else "REGULATORY_REVIEW",
            "priority": "LOW" if clarification else ("MEDIUM" if near_effective else "LOW"),
            "title": title,
            "description": description,
            "explanation": explanation,
            "related_record": {
                "type": "REGULATORY_UPDATE",
                "id": update_id,
                "reference_code": update.get("reference_code"),
                "revision": revision,
                "applicability_status": status,
                "effective_status": update.get("effective_status"),
            },
            "deadline": None,
            "effective_date": update.get("effective_from"),
            "readiness": "NEEDS_CLARIFICATION" if clarification else "INFORMATIONAL_REVIEW",
            "uncertainty_label": update.get("uncertainty_label"),
            "verification_status": update.get("source", {}).get("review_status"),
            "destination": {
                "type": "REGULATORY_RADAR",
                "business_id": business.pk,
                "regulatory_update_id": update_id,
                "revision": revision,
            },
            "_sort_date": effective_date if near_effective else None,
            "_source_id": f"{update_id}:{revision}",
        })
    return results


def get_business_next_best_actions(*, actor, business_id, today=None, language="en"):
    """Return ranked, owner-scoped recommendations without mutating source data."""
    if language not in {"en", "ar"}:
        raise ValueError("language must be 'en' or 'ar'.")
    if not actor or not getattr(actor, "is_authenticated", False):
        raise PermissionDenied("Authentication is required.")
    business = Business.objects.filter(pk=business_id, user=actor).first()
    if business is None:
        raise PermissionDenied("You cannot access this business.")
    today = today or timezone.localdate()

    pathway_version, recommendations = _pathway_candidates(business, language)
    recommendations.extend(_compliance_candidates(
        actor=actor,
        business=business,
        today=today,
        language=language,
    ))
    recommendations.extend(_regulatory_candidates(
        actor=actor,
        business=business,
        today=today,
        language=language,
    ))

    # A stable source key prevents duplicate events even if upstream data repeats.
    unique = {}
    for recommendation in recommendations:
        unique.setdefault(recommendation["id"], recommendation)
    ordered = sorted(
        unique.values(),
        key=lambda item: (
            PRIORITY_ORDER.get(item["priority"], 99),
            item["_sort_date"] or date.max,
            CATEGORY_ORDER.get(item["category"], 99),
            item["_source_id"],
        ),
    )
    for item in ordered:
        item.pop("_sort_date", None)
        item.pop("_source_id", None)
    return {
        "as_of": today.isoformat(),
        "business_id": business.pk,
        "pathway_version": pathway_version.version_number if pathway_version else None,
        "recommendations": ordered,
    }
