"""Idempotently project reliable existing business history into the timeline."""

from collections import Counter

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from core.models import (
    Business,
    BusinessDocument,
    ComplianceEvent,
    LicenseRecord,
    PathwayChangeLog,
)
from core.Services.business_timeline import (
    record_business_timeline_event,
    record_pathway_change,
    timeline_timestamp_key,
)


class Command(BaseCommand):
    help = "Backfill historically reliable events into Business Timeline."

    def handle(self, *args, **options):
        counts = Counter(created=0, skipped=0, failed=0)

        def process(label, callback):
            try:
                with transaction.atomic():
                    _, created = callback()
            except Exception as error:
                counts["failed"] += 1
                self.stderr.write(
                    f"FAILED {label}: {type(error).__name__}"
                )
                return
            counts["created" if created else "skipped"] += 1

        for business in Business.objects.order_by("pk").iterator():
            process(
                f"business:{business.pk}",
                lambda business=business: record_business_timeline_event(
                    business_id=business.pk,
                    event_type="BUSINESS_CREATED",
                    source_type="BUSINESS",
                    source_identifier=str(business.pk),
                    origin="SYSTEM",
                    is_historical=True,
                    occurred_at=business.created_at,
                    destination={"type": "BUSINESS", "business_id": business.pk},
                ),
            )

        pathway_logs = (
            PathwayChangeLog.objects
            .select_related(
                "pathway__business_profile",
                "pathway__business_profile__business",
                "version",
                "changed_by",
            )
            .order_by("pk")
        )
        for change_log in pathway_logs.iterator():
            is_candidate = (
                change_log.action == PathwayChangeLog.Action.VERSION_CREATED
                or change_log.action == PathwayChangeLog.Action.STEP_STATUS_CHANGED
            )
            if not is_candidate:
                counts["skipped"] += 1
                continue
            process(
                f"pathway-change:{change_log.pk}",
                lambda change_log=change_log: record_pathway_change(
                    change_log,
                    business_id=change_log.pathway.business_profile.business_id,
                    business=change_log.pathway.business_profile.business,
                    is_historical=True,
                ),
            )

        for license_record in (
            LicenseRecord.objects.select_related("created_by", "business")
            .order_by("pk")
            .iterator()
        ):
            process(
                f"license:{license_record.pk}",
                lambda license_record=license_record: record_business_timeline_event(
                    business_id=license_record.business_id,
                    business=license_record.business,
                    event_type="LICENSE_ADDED",
                    source_type="LICENSE_RECORD",
                    source_identifier=str(license_record.pk),
                    actor=license_record.created_by,
                    origin=(
                        "SYSTEM" if license_record.created_by is None
                        else "ADMIN_ACTION" if license_record.created_by.is_staff
                        else "USER_ACTION"
                    ),
                    is_historical=True,
                    occurred_at=license_record.created_at,
                    metadata={"verification_status": license_record.verification_status},
                    destination={
                        "type": "LICENSES",
                        "license_record_id": license_record.pk,
                    },
                ),
            )

        for document in (
            BusinessDocument.objects.select_related("created_by", "business")
            .order_by("pk")
            .iterator()
        ):
            process(
                f"document:{document.pk}",
                lambda document=document: record_business_timeline_event(
                    business_id=document.business_id,
                    business=document.business,
                    event_type="DOCUMENT_UPLOADED",
                    source_type="BUSINESS_DOCUMENT",
                    source_identifier=str(document.pk),
                    actor=document.created_by,
                    origin=(
                        "SYSTEM" if document.created_by is None
                        else "ADMIN_ACTION" if document.created_by.is_staff
                        else "USER_ACTION"
                    ),
                    is_historical=True,
                    occurred_at=document.created_at,
                    destination={"type": "DOCUMENT_VAULT", "document_id": str(document.pk)},
                ),
            )

        compliance_events = (
            ComplianceEvent.objects.select_related("completed_by", "business")
            .order_by("pk")
        )
        for event in compliance_events.iterator():
            process(
                f"compliance-created:{event.pk}",
                lambda event=event: record_business_timeline_event(
                    business_id=event.business_id,
                    business=event.business,
                    event_type="COMPLIANCE_EVENT_CREATED",
                    source_type="COMPLIANCE_EVENT",
                    source_identifier=str(event.pk),
                    origin="SYSTEM",
                    is_historical=True,
                    occurred_at=event.created_at,
                    metadata={"due_date": event.due_date.isoformat()},
                    destination={
                        "type": "COMPLIANCE_CALENDAR",
                        "compliance_event_id": event.pk,
                    },
                ),
            )
            if (
                event.status != ComplianceEvent.Status.COMPLETED
                or event.completed_at is None
            ):
                continue
            process(
                f"compliance-completed:{event.pk}",
                lambda event=event: record_business_timeline_event(
                    business_id=event.business_id,
                    business=event.business,
                    event_type="COMPLIANCE_EVENT_RESOLVED",
                    source_type="COMPLIANCE_EVENT",
                    source_identifier=str(event.pk),
                    actor=event.completed_by,
                    origin=(
                        "SYSTEM" if event.completed_by is None
                        else "ADMIN_ACTION" if event.completed_by.is_staff
                        else "USER_ACTION"
                    ),
                    is_historical=True,
                    occurred_at=event.completed_at,
                    metadata={"due_date": event.due_date.isoformat()},
                    destination={
                        "type": "COMPLIANCE_CALENDAR",
                        "compliance_event_id": event.pk,
                    },
                    event_sequence=timeline_timestamp_key(event.completed_at),
                ),
            )

        self.stdout.write(
            "Business Timeline backfill complete: "
            f"created={counts['created']} skipped={counts['skipped']} "
            f"failed={counts['failed']}"
        )
        if counts["failed"]:
            raise CommandError("One or more timeline events failed; see the reported source labels.")
