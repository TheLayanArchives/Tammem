import io
import tempfile
from datetime import date, timedelta
from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.core import management
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import RequestFactory, TestCase
from django.utils import timezone

from core.admin import BusinessTimelineEventAdmin
from core.models import (
    Authority,
    Business,
    BusinessDocument,
    BusinessDocumentDeletionAudit,
    BusinessProfile,
    BusinessTimelineEvent,
    ComplianceEvent,
    GovernmentService,
    LicenseRecord,
    Pathway,
    PathwayChangeLog,
    PathwayStep,
    PathwayVersion,
    Reminder,
)
from core.Services.business_timeline import (
    InvalidTimelineCursor,
    list_business_timeline,
    record_business_timeline_event,
    record_pathway_change,
)
from core.Services.compliance_service import (
    complete_compliance_event,
    sync_license_renewal_event,
)
from core.Services.document_vault_service import (
    create_document,
    delete_document,
    process_pending_document_deletions,
    update_document,
)
from core.Services.license_service import (
    create_license_record,
    update_license_record,
)
from core.Services.pathway_persistence import (
    save_business_pathway,
    update_pathway_step_status,
)


class BusinessTimelineTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(username="timeline_owner")
        self.other = User.objects.create_user(username="timeline_other")
        self.business = Business.objects.create(user=self.owner, business_name="Timeline business")
        self.other_business = Business.objects.create(user=self.other, business_name="Other business")
        self.authority = Authority.objects.create(
            code="TIMELINE_TEST", name_en="Test authority", name_ar="جهة اختبار",
        )
        self.service = GovernmentService.objects.create(
            code="TIMELINE_SERVICE",
            name_en="Test service",
            name_ar="خدمة اختبار",
            authority=self.authority,
            expiry_tracking_available=True,
        )

    @staticmethod
    def _reset_storage(storage, temporary_storage, original_location):
        temporary_storage.cleanup()
        storage._location = original_location
        storage.__dict__.pop("location", None)
        storage.__dict__.pop("base_location", None)

    def _record(self, **overrides):
        values = {
            "business_id": self.business.pk,
            "event_type": "LICENSE_ADDED",
            "source_type": "LICENSE_RECORD",
            "source_identifier": "42",
            "actor": self.owner,
            "origin": "USER_ACTION",
            "metadata": {"verification_status": "USER_PROVIDED_UNVERIFIED"},
            "destination": {"type": "LICENSES", "license_record_id": 42},
        }
        values.update(overrides)
        return record_business_timeline_event(**values)

    def _profile(self):
        return BusinessProfile.objects.create(
            business=self.business,
            applicant_type="INDIVIDUAL",
            business_structure="SOLE_ESTABLISHMENT",
            operating_model="PHYSICAL",
        )

    def _pathway_step(self):
        profile = self._profile()
        pathway = Pathway.objects.create(business_profile=profile)
        version = PathwayVersion.objects.create(
            pathway=pathway,
            version_number=1,
            profile_version=profile.profile_version,
            reason=PathwayVersion.Reason.INITIAL,
            generation_snapshot={},
            generation_hash="a" * 64,
        )
        step = PathwayStep.objects.create(
            version=version,
            service=self.service,
            order=1,
            status=PathwayStep.Status.NOT_STARTED,
            mandatory_status="REQUIRED",
            service_code_snapshot=self.service.code,
            service_name_en_snapshot=self.service.name_en,
            service_name_ar_snapshot=self.service.name_ar,
        )
        pathway.current_version = version
        pathway.save(update_fields=["current_version", "updated_at"])
        return step

    def test_event_catalog_and_source_key_deduplication(self):
        self.assertTrue(BusinessTimelineEvent.objects.filter(
            business=self.business,
            event_type="BUSINESS_CREATED",
        ).exists())
        event, created = self._record()
        duplicate, duplicate_created = self._record()
        self.assertTrue(created)
        self.assertFalse(duplicate_created)
        self.assertEqual(event.pk, duplicate.pk)
        self.assertEqual(event.source_event_key, "LICENSE_RECORD:LICENSE_ADDED:42")
        self.assertEqual(event.category, BusinessTimelineEvent.Category.LICENSE)

        for event_type, source_type, source_id, origin, metadata, destination in [
            ("PATHWAY_GENERATED", "PATHWAY_CHANGE_LOG", "11", "SYSTEM", {"pathway_version": 1}, {"type": "PATHWAY", "pathway_version": 1}),
            ("PATHWAY_UPDATED", "PATHWAY_CHANGE_LOG", "12", "SYSTEM", {"pathway_version": 2}, {"type": "PATHWAY", "pathway_version": 2}),
            ("PATHWAY_STEP_COMPLETED", "PATHWAY_CHANGE_LOG", "13", "USER_ACTION", {"pathway_version": 1, "service_code": "SERVICE_1"}, {"type": "PATHWAY", "pathway_version": 1}),
            ("PATHWAY_STEP_REOPENED", "PATHWAY_CHANGE_LOG", "14", "USER_ACTION", {"pathway_version": 1, "service_code": "SERVICE_1"}, {"type": "PATHWAY", "pathway_version": 1}),
            ("LICENSE_UPDATED", "LICENSE_RECORD", "43", "USER_ACTION", {"verification_status": "USER_PROVIDED_UNVERIFIED", "changed_fields": ["license_type"]}, {"type": "LICENSES", "license_record_id": 43}),
            ("DOCUMENT_UPLOADED", "BUSINESS_DOCUMENT", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "USER_ACTION", {}, {"type": "DOCUMENT_VAULT", "document_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}),
            ("DOCUMENT_UPDATED", "BUSINESS_DOCUMENT", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "USER_ACTION", {"changed_fields": ["category"]}, {"type": "DOCUMENT_VAULT", "document_id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"}),
            ("DOCUMENT_DELETED", "BUSINESS_DOCUMENT", "cccccccc-cccc-4ccc-8ccc-cccccccccccc", "USER_ACTION", {}, {"type": "DOCUMENT_VAULT", "document_id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc"}),
            ("COMPLIANCE_EVENT_CREATED", "COMPLIANCE_EVENT", "51", "SYSTEM", {"due_date": "2027-01-01"}, {"type": "COMPLIANCE_CALENDAR", "compliance_event_id": 51}),
            ("COMPLIANCE_EVENT_RESOLVED", "COMPLIANCE_EVENT", "52", "USER_ACTION", {"due_date": "2027-01-01"}, {"type": "COMPLIANCE_CALENDAR", "compliance_event_id": 52}),
        ]:
            result, was_created = record_business_timeline_event(
                business_id=self.business.pk,
                event_type=event_type,
                source_type=source_type,
                source_identifier=source_id,
                actor=self.owner if origin == "USER_ACTION" else None,
                origin=origin,
                metadata=metadata,
                destination=destination,
                event_sequence="2026-11-08T12:00:00.000000Z" if event_type.endswith("RESOLVED") else None,
            )
            self.assertTrue(was_created, event_type)
            self.assertEqual(result.event_type, event_type)

    def test_event_recording_rolls_back_with_source_transaction(self):
        with self.assertRaises(RuntimeError):
            with transaction.atomic():
                self._record(source_identifier="999")
                raise RuntimeError("rollback")
        self.assertFalse(BusinessTimelineEvent.objects.filter(source_identifier="999").exists())

    def test_business_creation_and_timeline_event_share_a_transaction(self):
        with patch(
            "core.Services.business_timeline.record_business_timeline_event",
            side_effect=RuntimeError("timeline unavailable"),
        ):
            with self.assertRaises(RuntimeError):
                Business.objects.create(user=self.owner, business_name="Rollback business")
        self.assertFalse(Business.objects.filter(business_name="Rollback business").exists())

    def test_raw_fixture_save_does_not_emit_live_event_and_backfill_recovers_it(self):
        fixture_business = Business(
            user=self.owner,
            business_name="Fixture business",
            created_at=timezone.now(),
            updated_at=timezone.now(),
        )
        fixture_business.save_base(raw=True)

        self.assertFalse(
            BusinessTimelineEvent.objects.filter(
                business_id=fixture_business.pk,
                event_type=BusinessTimelineEvent.EventType.BUSINESS_CREATED,
            ).exists()
        )

        management.call_command("backfill_business_timeline", stdout=io.StringIO())
        event = BusinessTimelineEvent.objects.get(
            business_id=fixture_business.pk,
            event_type=BusinessTimelineEvent.EventType.BUSINESS_CREATED,
        )
        self.assertTrue(event.is_historical)
        self.assertEqual(event.occurred_at, fixture_business.created_at)

    def test_live_pathway_projection_records_only_completion_and_reopening(self):
        step = self._pathway_step()
        update_pathway_step_status(step.pk, PathwayStep.Status.COMPLETED, actor=self.owner)
        update_pathway_step_status(step.pk, PathwayStep.Status.IN_PROGRESS, actor=self.owner)
        update_pathway_step_status(step.pk, PathwayStep.Status.IN_PROGRESS, actor=self.owner, notes="changed note")
        pathway_events = list(
            BusinessTimelineEvent.objects.filter(business=self.business, category="PATHWAY")
            .order_by("occurred_at", "id")
        )
        self.assertEqual(
            [item.event_type for item in pathway_events],
            ["PATHWAY_STEP_COMPLETED", "PATHWAY_STEP_REOPENED"],
        )
        self.assertIn("not government verification", pathway_events[0].description_en)

    def test_pathway_version_creation_is_projected_from_existing_log(self):
        profile = self._profile()
        generated = {
            "steps": [{
                "order": 1,
                "service_code": self.service.code,
                "service_name_en": self.service.name_en,
                "service_name_ar": self.service.name_ar,
                "mandatory_status": "REQUIRED",
                "official_url": None,
                "step_type": "SERVICE",
                "warnings": [],
            }],
            "unknown_services": [],
            "not_applicable_services": [],
            "missing_dependencies": [],
            "has_unresolved_dependencies": False,
        }
        with patch("core.Services.pathway_persistence.generate_business_pathway", return_value=generated):
            version = save_business_pathway(profile, actor=self.owner)
        event = BusinessTimelineEvent.objects.get(
            business=self.business, event_type="PATHWAY_GENERATED",
        )
        self.assertEqual(event.source_identifier, str(
            PathwayChangeLog.objects.get(
                action=PathwayChangeLog.Action.VERSION_CREATED,
                version=version,
            ).pk
        ))
        management.call_command("backfill_business_timeline", stdout=io.StringIO())
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(
                business=self.business,
                event_type="PATHWAY_GENERATED",
            ).count(),
            1,
        )

    def test_license_events_and_noop_update_suppression_are_private(self):
        record = create_license_record(
            actor=self.owner,
            business_id=self.business.pk,
            license_type="Business license",
            identifier="sensitive-license-number",
        )
        create_events = BusinessTimelineEvent.objects.filter(
            business=self.business, event_type="LICENSE_ADDED",
        )
        self.assertEqual(create_events.count(), 1)
        update_license_record(
            actor=self.owner,
            license_record_id=record.pk,
            license_type=record.license_type,
        )
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(
                business=self.business, event_type="LICENSE_UPDATED",
            ).count(),
            0,
        )
        update_license_record(
            actor=self.owner,
            license_record_id=record.pk,
            issuing_authority="Updated authority",
        )
        event = BusinessTimelineEvent.objects.get(
            business=self.business, event_type="LICENSE_UPDATED",
        )
        self.assertEqual(event.metadata["changed_fields"], ["issuing_authority"])
        self.assertNotIn("sensitive-license-number", str(event.metadata))
        self.assertIn("unverified", event.description_en)

    def test_license_source_write_rolls_back_if_timeline_write_fails(self):
        with patch(
            "core.Services.license_service.record_business_timeline_event",
            side_effect=RuntimeError("timeline unavailable"),
        ):
            with self.assertRaises(RuntimeError):
                create_license_record(
                    actor=self.owner,
                    business_id=self.business.pk,
                    license_type="Business license",
                )
        self.assertFalse(LicenseRecord.objects.filter(business=self.business).exists())

    def test_compliance_creation_resolution_and_reminders_are_distinct(self):
        license_record = create_license_record(
            actor=self.owner,
            business_id=self.business.pk,
            license_type="Business license",
            expiry_date=date.today() + timedelta(days=45),
            government_service_id=self.service.pk,
        )
        compliance = ComplianceEvent.objects.get(license_record=license_record)
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(
                source_type="COMPLIANCE_EVENT",
                event_type="COMPLIANCE_EVENT_CREATED",
            ).count(),
            1,
        )
        sync_license_renewal_event(license_record)
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(
                source_type="COMPLIANCE_EVENT",
                event_type="COMPLIANCE_EVENT_CREATED",
            ).count(),
            1,
        )
        complete_compliance_event(actor=self.owner, event_id=compliance.pk)
        complete_compliance_event(actor=self.owner, event_id=compliance.pk)
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(
                source_type="COMPLIANCE_EVENT",
                event_type="COMPLIANCE_EVENT_RESOLVED",
            ).count(),
            1,
        )
        self.assertTrue(Reminder.objects.filter(compliance_event=compliance).exists())
        self.assertEqual(
            BusinessTimelineEvent.objects.filter(category="COMPLIANCE").count(),
            2,
        )
        resolved = BusinessTimelineEvent.objects.get(event_type="COMPLIANCE_EVENT_RESOLVED")
        self.assertIn("not verified", resolved.description_en)

    def test_document_events_avoid_sensitive_metadata_and_preserve_deletion_audit(self):
        storage = BusinessDocument._meta.get_field("file").storage
        temporary_storage = tempfile.TemporaryDirectory()
        original_location = storage._location
        storage._location = temporary_storage.name
        storage.__dict__.pop("location", None)
        storage.__dict__.pop("base_location", None)
        self.addCleanup(self._reset_storage, storage, temporary_storage, original_location)
        upload = SimpleUploadedFile("private-name.pdf", b"%PDF-1.7 test", content_type="application/pdf")
        document = create_document(
            actor=self.owner,
            business_id=self.business.pk,
            upload=upload,
            category=BusinessDocument.Category.TAX_DOCUMENT,
            title="Sensitive document title",
        )
        update_document(
            actor=self.owner,
            document_id=document.pk,
            changes={"title": "Sensitive document title"},
        )
        self.assertFalse(BusinessTimelineEvent.objects.filter(event_type="DOCUMENT_UPDATED").exists())
        update_document(
            actor=self.owner,
            document_id=document.pk,
            changes={"category": BusinessDocument.Category.OTHER},
        )
        delete_document(actor=self.owner, document_id=document.pk)
        events = list(BusinessTimelineEvent.objects.filter(category="DOCUMENT"))
        self.assertEqual(
            {event.event_type for event in events},
            {"DOCUMENT_UPLOADED", "DOCUMENT_UPDATED", "DOCUMENT_DELETED"},
        )
        self.assertNotIn("private-name.pdf", str(events))
        self.assertNotIn("Sensitive document title", str(events))
        audit = BusinessDocumentDeletionAudit.objects.get(document_id=document.pk)
        self.assertFalse(audit.file_deleted)
        self.assertEqual(process_pending_document_deletions(), 1)
        audit.refresh_from_db()
        self.assertTrue(audit.file_deleted)
        deleted = next(event for event in events if event.event_type == "DOCUMENT_DELETED")
        self.assertIn("File cleanup may still be pending", deleted.description_en)

    def test_failed_document_deletion_event_keeps_document_and_storage(self):
        storage = BusinessDocument._meta.get_field("file").storage
        temporary_storage = tempfile.TemporaryDirectory()
        original_location = storage._location
        storage._location = temporary_storage.name
        storage.__dict__.pop("location", None)
        storage.__dict__.pop("base_location", None)
        self.addCleanup(self._reset_storage, storage, temporary_storage, original_location)
        document = create_document(
            actor=self.owner,
            business_id=self.business.pk,
            upload=SimpleUploadedFile("safe.pdf", b"%PDF-1.7 content"),
            category=BusinessDocument.Category.PERMIT,
            title="Permit",
        )
        with patch(
            "core.Services.document_vault_service.record_business_timeline_event",
            side_effect=RuntimeError("timeline unavailable"),
        ):
            with self.assertRaises(RuntimeError):
                delete_document(actor=self.owner, document_id=document.pk)
        self.assertTrue(BusinessDocument.objects.filter(pk=document.pk).exists())
        self.assertTrue(storage.exists(document.file.name))
        self.assertFalse(BusinessDocumentDeletionAudit.objects.filter(document_id=document.pk).exists())

    def test_backfill_is_idempotent_and_maps_currently_recorded_history(self):
        record = LicenseRecord.objects.create(
            business=self.business,
            license_type="Existing license",
            created_by=self.owner,
        )
        event = ComplianceEvent.objects.create(
            business=self.business,
            due_date=date.today() + timedelta(days=10),
            status=ComplianceEvent.Status.COMPLETED,
            completed_at=timezone.now(),
            completed_by=self.owner,
        )
        first_output = io.StringIO()
        management.call_command("backfill_business_timeline", stdout=first_output)
        first_count = BusinessTimelineEvent.objects.filter(business=self.business).count()
        second_output = io.StringIO()
        management.call_command("backfill_business_timeline", stdout=second_output)
        self.assertEqual(BusinessTimelineEvent.objects.filter(business=self.business).count(), first_count)
        self.assertIn("created=", first_output.getvalue())
        self.assertIn("skipped=", second_output.getvalue())
        historical_license = BusinessTimelineEvent.objects.get(
            source_identifier=str(record.pk), event_type="LICENSE_ADDED",
        )
        self.assertTrue(historical_license.is_historical)
        self.assertEqual(historical_license.origin, "USER_ACTION")
        self.assertTrue(BusinessTimelineEvent.objects.filter(
            source_identifier=str(event.pk), event_type="COMPLIANCE_EVENT_RESOLVED",
        ).exists())

    def test_owner_authorization_localization_filter_and_cursor(self):
        for index in range(3):
            self._record(source_identifier=str(100 + index), event_sequence=f"{index}")
        result = list_business_timeline(
            actor=self.owner,
            business_id=self.business.pk,
            language="ar",
            category=BusinessTimelineEvent.Category.LICENSE,
            page_size=2,
        )
        self.assertEqual(len(result["events"]), 2)
        self.assertIsNotNone(result["next_cursor"])
        self.assertEqual(result["events"][0]["title"], "أُضيف سجل ترخيص")
        self.assertNotIn("email", str(result))
        next_page = list_business_timeline(
            actor=self.owner,
            business_id=self.business.pk,
            category=BusinessTimelineEvent.Category.LICENSE,
            cursor=result["next_cursor"],
            page_size=2,
        )
        self.assertEqual(len(next_page["events"]), 1)
        self.assertIsNone(next_page["next_cursor"])
        with self.assertRaises(PermissionDenied):
            list_business_timeline(actor=self.other, business_id=self.business.pk)
        with self.assertRaises(InvalidTimelineCursor):
            list_business_timeline(actor=self.owner, business_id=self.business.pk, cursor="bad")
        with patch("core.Services.business_timeline.signing.loads", return_value=[]):
            with self.assertRaises(InvalidTimelineCursor):
                list_business_timeline(
                    actor=self.owner,
                    business_id=self.business.pk,
                    cursor="signed-but-malformed",
                )

        path = f"/api/businesses/{self.business.pk}/timeline/"
        self.assertEqual(self.client.get(path).status_code, 401)
        self.client.force_login(self.owner)
        self.assertEqual(self.client.get(path + "?language=fr").status_code, 400)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)

    def test_append_only_and_business_deletion_cascade(self):
        event, _ = self._record()
        event.title_en = "Changed"
        with self.assertRaises(ValidationError):
            event.save()
        with self.assertRaises(ValidationError):
            event.delete()
        with self.assertRaises(ValidationError):
            BusinessTimelineEvent.objects.filter(pk=event.pk).update(title_en="Changed")
        with self.assertRaises(ValidationError):
            BusinessTimelineEvent.objects.filter(pk=event.pk).delete()
        business_id = self.business.pk
        self.business.delete()
        self.assertFalse(BusinessTimelineEvent.objects.filter(business_id=business_id).exists())

    def test_timeline_admin_is_view_only(self):
        event, _ = self._record()
        staff = get_user_model().objects.create_superuser(
            username="timeline_admin",
            email="timeline-admin@example.test",
            password="test-password",
        )
        model_admin = BusinessTimelineEventAdmin(BusinessTimelineEvent, admin.site)
        factory = RequestFactory()
        get_request = factory.get("/admin/core/businesstimelineevent/")
        get_request.user = staff
        post_request = factory.post("/admin/core/businesstimelineevent/")
        post_request.user = staff

        self.assertFalse(model_admin.has_add_permission(get_request))
        self.assertTrue(model_admin.has_change_permission(get_request, event))
        self.assertFalse(model_admin.has_change_permission(post_request, event))
        self.assertFalse(model_admin.has_delete_permission(get_request, event))

    def test_empty_state_and_no_radar_or_reminder_events(self):
        result = list_business_timeline(
            actor=self.owner,
            business_id=self.business.pk,
            category=BusinessTimelineEvent.Category.DOCUMENT,
        )
        self.assertEqual(result["events"], [])
        self.assertIsNone(result["next_cursor"])
        self.assertFalse(BusinessTimelineEvent.objects.filter(
            event_type__icontains="RADAR",
        ).exists())
