import tempfile
from datetime import date
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied, SuspiciousFileOperation, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase, override_settings

from core.models import (
    Business,
    BusinessDocument,
    BusinessDocumentDeletionAudit,
    ComplianceEvent,
    LicenseRecord,
    Reminder,
)
from core.Services.document_vault_service import (
    create_document,
    delete_document,
    get_document,
    list_documents,
    process_pending_document_deletions,
    update_document,
    validate_document_upload,
)
from core.views import business_document_download


class DocumentVaultTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(username="document_owner")
        self.other_user = User.objects.create_user(username="document_other")
        self.business = Business.objects.create(
            user=self.owner, business_name="Document test café",
        )
        self.other_business = Business.objects.create(
            user=self.other_user, business_name="Other café",
        )
        self.temp_storage = tempfile.TemporaryDirectory()
        self.storage = BusinessDocument._meta.get_field("file").storage
        self.storage._location = self.temp_storage.name
        # FileSystemStorage caches these properties on its shared instance.
        self.storage.__dict__.pop("location", None)
        self.storage.__dict__.pop("base_location", None)

    def tearDown(self):
        self.temp_storage.cleanup()
        self.storage.__dict__.pop("location", None)
        self.storage.__dict__.pop("base_location", None)

    def pdf_upload(self, name="permit.pdf", content=b"%PDF-1.7 test"):
        return SimpleUploadedFile(name, content, content_type="text/plain")

    def create(self, **kwargs):
        return create_document(
            actor=self.owner,
            business_id=self.business.pk,
            upload=kwargs.pop("upload", self.pdf_upload()),
            category=kwargs.pop("category", BusinessDocument.Category.PERMIT),
            title=kwargs.pop("title", "Permit scan"),
            **kwargs,
        )

    def test_signature_not_browser_mime_controls_validation(self):
        upload = self.pdf_upload(content=b"%PDF-1.7 actual pdf")
        _, content_type = validate_document_upload(upload)
        self.assertEqual(content_type, "application/pdf")

    def test_vault_file_is_encrypted_on_disk_and_decrypted_for_owner(self):
        plaintext = b"%PDF-1.7 sensitive permit contents"
        document = self.create(upload=self.pdf_upload(content=plaintext))
        encrypted_bytes = Path(self.storage.path(document.file.name)).read_bytes()

        self.assertTrue(encrypted_bytes.startswith(self.storage.ENCRYPTED_HEADER))
        self.assertNotIn(b"sensitive permit contents", encrypted_bytes)
        with self.storage.open(document.file.name, "rb") as stored_file:
            self.assertEqual(stored_file.read(), plaintext)

    def test_encrypted_vault_file_rejects_ciphertext_tampering(self):
        document = self.create()
        file_path = Path(self.storage.path(document.file.name))
        payload = bytearray(file_path.read_bytes())
        payload[-1] ^= 1
        file_path.write_bytes(payload)

        with self.assertRaises(SuspiciousFileOperation):
            self.storage.open(document.file.name, "rb")

    def test_encrypted_vault_file_cannot_be_moved_to_another_document_key(self):
        original = self.create(title="Original permit")
        other = self.create(title="Other permit")
        original_bytes = Path(self.storage.path(original.file.name)).read_bytes()
        Path(self.storage.path(other.file.name)).write_bytes(original_bytes)

        with self.assertRaises(SuspiciousFileOperation):
            self.storage.open(other.file.name, "rb")

    def test_legacy_vault_file_can_be_encrypted_in_place(self):
        plaintext = b"%PDF-1.7 legacy permit contents"
        document = self.create(upload=self.pdf_upload(content=plaintext))
        file_path = Path(self.storage.path(document.file.name))
        file_path.write_bytes(plaintext)

        self.assertTrue(self.storage.encrypt_legacy_file(document.file.name))
        self.assertFalse(self.storage.encrypt_legacy_file(document.file.name))
        self.assertTrue(file_path.read_bytes().startswith(self.storage.ENCRYPTED_HEADER))
        with self.storage.open(document.file.name, "rb") as stored_file:
            self.assertEqual(stored_file.read(), plaintext)

        with self.assertRaises(ValidationError):
            validate_document_upload(self.pdf_upload(content=b"not a pdf"))
        with self.assertRaises(ValidationError):
            validate_document_upload(self.pdf_upload(name="permit.exe"))

    def test_upload_is_unverified_and_does_not_create_compliance_records(self):
        document = self.create()
        self.assertEqual(
            document.verification_status,
            BusinessDocument.VerificationStatus.USER_PROVIDED_UNVERIFIED,
        )
        self.assertEqual(ComplianceEvent.objects.count(), 0)
        self.assertEqual(Reminder.objects.count(), 0)
        self.assertTrue(self.storage.exists(document.file.name))

    def test_license_link_must_belong_to_the_same_business(self):
        foreign_license = LicenseRecord.objects.create(
            business=self.other_business,
            license_type="Other business license",
        )
        with self.assertRaises(ValidationError):
            self.create(license_record_id=foreign_license.pk)

    def test_invalid_metadata_and_database_save_failure_clean_up_upload(self):
        with self.assertRaises(ValidationError):
            self.create(category="INVALID")
        self.assertFalse(self.storage.listdir("documents")[1])

        with patch.object(BusinessDocument, "save", side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                self.create()
        self.assertFalse(self.storage.listdir("documents")[1])

    def test_failed_upload_cleanup_is_recorded_and_retryable(self):
        with patch.object(BusinessDocument, "save", side_effect=RuntimeError):
            with patch.object(
                self.storage,
                "delete",
                side_effect=[OSError, OSError, None],
            ):
                with self.captureOnCommitCallbacks(execute=True):
                    with self.assertRaises(RuntimeError):
                        self.create()
                audit = BusinessDocumentDeletionAudit.objects.get()
                self.assertFalse(audit.file_deleted)
                self.assertEqual(process_pending_document_deletions(), 1)
                audit.refresh_from_db()
                self.assertTrue(audit.file_deleted)

    def test_service_operations_are_owner_scoped(self):
        document = self.create()
        self.assertEqual(len(list_documents(
            actor=self.owner, business_id=self.business.pk,
        )), 1)
        with self.assertRaises(PermissionDenied):
            list_documents(actor=self.other_user, business_id=self.business.pk)
        with self.assertRaises(PermissionDenied):
            get_document(actor=self.other_user, document_id=document.pk)
        with self.assertRaises(PermissionDenied):
            update_document(
                actor=self.other_user,
                document_id=document.pk,
                changes={"title": "Changed"},
            )
        with self.assertRaises(ValidationError):
            update_document(
                actor=self.owner,
                document_id=document.pk,
                changes={"business": self.other_business},
            )

    def test_patch_rejects_license_from_another_business(self):
        document = self.create()
        foreign_license = LicenseRecord.objects.create(
            business=self.other_business,
            license_type="Other business license",
        )
        self.client.force_login(self.owner)
        response = self.client.patch(
            f"/api/documents/{document.pk}/",
            data='{"license_record_id": %s}' % foreign_license.pk,
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        document.refresh_from_db()
        self.assertIsNone(document.license_record_id)

    def test_metadata_update_and_permanent_delete(self):
        document = self.create()
        document_id = document.pk
        stored_name = document.file.name
        updated = update_document(
            actor=self.owner,
            document_id=document.pk,
            changes={"issue_date": date(2026, 1, 1), "title": "Updated"},
        )
        self.assertEqual(updated.title, "Updated")
        with self.captureOnCommitCallbacks(execute=True):
            delete_document(actor=self.owner, document_id=document.pk)
        self.assertFalse(self.storage.exists(stored_name))
        self.assertFalse(BusinessDocument.objects.filter(pk=document_id).exists())
        audit = BusinessDocumentDeletionAudit.objects.get(document_id=document_id)
        self.assertTrue(audit.file_deleted)

    def test_failed_file_cleanup_can_be_retried_without_a_path_audit(self):
        document = self.create()
        with patch.object(self.storage, "delete", side_effect=[OSError, None]):
            with self.captureOnCommitCallbacks(execute=True):
                delete_document(actor=self.owner, document_id=document.pk)
            audit = BusinessDocumentDeletionAudit.objects.get(
                document_id=document.pk,
            )
            self.assertFalse(audit.file_deleted)
            self.assertEqual(process_pending_document_deletions(), 1)
        audit.refresh_from_db()
        self.assertTrue(audit.file_deleted)

    def test_business_cascade_also_cleans_private_files(self):
        document = self.create()
        document_id = document.pk
        stored_name = document.file.name
        with self.captureOnCommitCallbacks(execute=True):
            self.business.delete()
        self.assertFalse(self.storage.exists(stored_name))
        audit = BusinessDocumentDeletionAudit.objects.get(document_id=document_id)
        self.assertTrue(audit.file_deleted)

    def test_api_requires_owner_and_download_is_attachment(self):
        document = self.create()
        download_url = f"/api/documents/{document.pk}/download/"
        response = self.client.get(download_url)
        self.assertEqual(response.status_code, 401)

        self.client.force_login(self.other_user)
        response = self.client.get(download_url)
        self.assertEqual(response.status_code, 404)

        request = RequestFactory().get(download_url)
        request.user = self.owner
        response = business_document_download(request, document.pk)
        try:
            self.assertEqual(response.status_code, 200)
            self.assertIn("attachment", response["Content-Disposition"])
            self.assertEqual(response["X-Content-Type-Options"], "nosniff")
            self.assertEqual(response["Cache-Control"], "private, no-store")
            self.assertNotIn("url", response.headers)
        finally:
            response.file_to_stream.close()

    def test_detail_and_mutation_endpoints_hide_other_owners_documents(self):
        document = self.create()
        self.client.force_login(self.other_user)
        detail_url = f"/api/documents/{document.pk}/"
        self.assertEqual(self.client.get(detail_url).status_code, 404)
        self.assertEqual(
            self.client.patch(
                detail_url,
                data='{"title":"Stolen update"}',
                content_type="application/json",
            ).status_code,
            404,
        )
        self.assertEqual(self.client.delete(detail_url).status_code, 404)
        self.assertTrue(BusinessDocument.objects.filter(pk=document.pk).exists())

    def test_upload_api_lists_document_for_owner(self):
        self.client.force_login(self.owner)
        response = self.client.post(
            f"/api/businesses/{self.business.pk}/documents/",
            {
                "file": self.pdf_upload(),
                "category": "PERMIT",
                "title": "Permit scan",
            },
        )
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("file_url", response.json()["document"])
        response = self.client.get(
            f"/api/businesses/{self.business.pk}/documents/"
        )
        self.assertEqual(len(response.json()["documents"]), 1)

    def test_detail_patch_and_delete_api_for_owner(self):
        document = self.create()
        stored_name = document.file.name
        self.client.force_login(self.owner)
        detail_url = f"/api/documents/{document.pk}/"
        self.assertEqual(self.client.get(detail_url).status_code, 200)

        response = self.client.patch(
            detail_url,
            data='{"title":"Updated title"}',
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["document"]["title"], "Updated title")

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.delete(detail_url)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(BusinessDocument.objects.filter(pk=document.pk).exists())
        self.assertFalse(self.storage.exists(stored_name))

    @override_settings(PRIVATE_DOCUMENT_MAX_SIZE=8)
    def test_upload_api_stops_oversized_file_during_request_parsing(self):
        self.client.force_login(self.owner)
        response = self.client.post(
            f"/api/businesses/{self.business.pk}/documents/",
            {
                "file": self.pdf_upload(content=b"%PDF-1.7 too large"),
                "category": "PERMIT",
                "title": "Permit scan",
            },
        )
        self.assertEqual(response.status_code, 413)
        self.assertEqual(BusinessDocument.objects.count(), 0)
