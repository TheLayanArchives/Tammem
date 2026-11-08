"""Business owner-scoped document vault operations."""

from pathlib import Path

from django.conf import settings
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone
from core.models import (
    Business,
    BusinessDocument,
    BusinessDocumentDeletionAudit,
    LicenseRecord,
)
from core.Services.business_timeline import (
    record_business_timeline_event,
    timeline_timestamp_key,
)


_ALLOWED_SIGNATURES = {
    ".pdf": (b"%PDF-", "application/pdf"),
    ".jpg": (b"\xff\xd8\xff", "image/jpeg"),
    ".jpeg": (b"\xff\xd8\xff", "image/jpeg"),
    ".png": (b"\x89PNG\r\n\x1a\n", "image/png"),
}


def _owned_business(actor, business_id):
    business = Business.objects.filter(pk=business_id, user=actor).first()
    if business is None:
        raise PermissionDenied("You cannot access this business.")
    return business


def _owned_document(actor, document_id):
    document = (
        BusinessDocument.objects
        .select_related("business", "license_record")
        .filter(pk=document_id, business__user=actor)
        .first()
    )
    if document is None:
        raise PermissionDenied("You cannot access this document.")
    return document


def validate_document_upload(upload):
    """Check size, allowlisted suffix, and the file's actual leading signature."""
    suffix = Path(upload.name).suffix.lower()
    signature = _ALLOWED_SIGNATURES.get(suffix)
    if signature is None:
        raise ValidationError({"file": "Use a PDF, JPG, JPEG, or PNG file."})

    maximum = getattr(settings, "PRIVATE_DOCUMENT_MAX_SIZE", 10 * 1024 * 1024)
    if upload.size > maximum:
        raise ValidationError({"file": "The file must be no larger than 10 MB."})

    expected_signature, detected_type = signature
    position = upload.tell() if hasattr(upload, "tell") else 0
    header = upload.read(max(len(expected_signature), 8))
    if hasattr(upload, "seek"):
        upload.seek(position)
    if not header.startswith(expected_signature):
        raise ValidationError({"file": "The file content does not match its extension."})

    return Path(upload.name).name[:255], detected_type


def serialize_document(document):
    return {
        "id": str(document.pk),
        "business_id": document.business_id,
        "license_record_id": document.license_record_id,
        "category": document.category,
        "title": document.title,
        "original_filename": document.original_filename,
        "content_type": document.content_type,
        "size_bytes": document.size_bytes,
        "issue_date": document.issue_date.isoformat() if document.issue_date else None,
        "expiry_date": document.expiry_date.isoformat() if document.expiry_date else None,
        "verification_status": document.verification_status,
        "created_at": document.created_at.isoformat(),
        "updated_at": document.updated_at.isoformat(),
    }


def list_documents(*, actor, business_id):
    business = _owned_business(actor, business_id)
    documents = (
        BusinessDocument.objects
        .filter(business=business)
        .select_related("license_record")
        .order_by("-created_at", "id")
    )
    return [serialize_document(document) for document in documents]


def create_document(
    *, actor, business_id, upload, category, title,
    license_record_id=None, issue_date=None, expiry_date=None,
):
    business = _owned_business(actor, business_id)
    original_filename, content_type = validate_document_upload(upload)
    license_record = None
    if license_record_id is not None:
        license_record = LicenseRecord.objects.filter(
            pk=license_record_id, business=business,
        ).first()
        if license_record is None:
            raise ValidationError({
                "license_record_id": "Select a license belonging to this business."
            })

    document = BusinessDocument(
        business=business,
        license_record=license_record,
        category=category,
        title=title.strip(),
        original_filename=original_filename,
        content_type=content_type,
        size_bytes=upload.size,
        issue_date=issue_date,
        expiry_date=expiry_date,
        created_by=actor,
    )
    stored_name = None
    intended_name = document.file.field.generate_filename(
        document,
        original_filename,
    )
    try:
        with transaction.atomic():
            document.file.save(original_filename, upload, save=False)
            stored_name = document.file.name
            document.full_clean()
            document.save()
            record_business_timeline_event(
                business_id=business.pk,
                business=business,
                event_type="DOCUMENT_UPLOADED",
                source_type="BUSINESS_DOCUMENT",
                source_identifier=str(document.pk),
                actor=actor,
                origin="USER_ACTION",
                occurred_at=document.created_at,
                destination={"type": "DOCUMENT_VAULT", "document_id": str(document.pk)},
                using=document._state.db or "default",
            )
    except Exception:
        try:
            document.file.storage.delete(stored_name or intended_name)
        except OSError:
            # The row transaction has rolled back, so persist a minimal retry
            # record outside it. The opaque UUID reconstructs the storage key.
            try:
                audit = BusinessDocumentDeletionAudit.objects.create(
                    document_id=document.pk,
                )
            except Exception:
                pass
            else:
                transaction.on_commit(
                    lambda: _delete_document_file(
                        audit.pk,
                        audit.document_id,
                    )
                )
        raise
    return document


@transaction.atomic
def update_document(*, actor, document_id, changes):
    allowed_fields = {
        "category",
        "title",
        "license_record_id",
        "issue_date",
        "expiry_date",
    }
    if not isinstance(changes, dict) or not changes:
        raise ValidationError("Provide at least one supported metadata field.")
    unknown_fields = set(changes) - allowed_fields
    if unknown_fields:
        raise ValidationError({
            "fields": "Unsupported document metadata field(s)."
        })

    changes = dict(changes)
    document = _owned_document(actor, document_id)
    original = {
        "category": document.category,
        "title": document.title,
        "license_record_id": document.license_record_id,
        "issue_date": document.issue_date,
        "expiry_date": document.expiry_date,
    }
    if "license_record_id" in changes:
        license_record_id = changes.pop("license_record_id")
        if license_record_id is None:
            document.license_record = None
        else:
            license_record = LicenseRecord.objects.filter(
                pk=license_record_id, business=document.business,
            ).first()
            if license_record is None:
                raise ValidationError({
                    "license_record_id": "Select a license belonging to this business."
                })
            document.license_record = license_record
    for field, value in changes.items():
        if field == "title":
            value = value.strip()
        setattr(document, field, value)
    changed_fields = sorted(
        field for field, previous_value in original.items()
        if getattr(document, field) != previous_value
    )
    document.full_clean()
    document.save()
    if changed_fields:
        record_business_timeline_event(
            business_id=document.business_id,
            business=document.business,
            event_type="DOCUMENT_UPDATED",
            source_type="BUSINESS_DOCUMENT",
            source_identifier=str(document.pk),
            actor=actor,
            origin="USER_ACTION",
            occurred_at=document.updated_at,
            metadata={"changed_fields": changed_fields},
            destination={"type": "DOCUMENT_VAULT", "document_id": str(document.pk)},
            event_sequence=timeline_timestamp_key(document.updated_at),
            using=document._state.db or "default",
        )
    return document


@transaction.atomic
def delete_document(*, actor, document_id):
    document = _owned_document(actor, document_id)
    record_business_timeline_event(
        business_id=document.business_id,
        business=document.business,
        event_type="DOCUMENT_DELETED",
        source_type="BUSINESS_DOCUMENT",
        source_identifier=str(document.pk),
        actor=actor,
        origin="USER_ACTION",
        occurred_at=timezone.now(),
        destination={"type": "DOCUMENT_VAULT", "document_id": str(document.pk)},
        using=document._state.db or "default",
    )
    document.delete()


def _delete_document_file(audit_id, document_id, *, using="default"):
    from core.storage import private_document_storage

    try:
        private_document_storage.delete(f"documents/{document_id.hex}")
    except OSError:
        return False
    return BusinessDocumentDeletionAudit.objects.using(using).filter(
        pk=audit_id,
        file_deleted=False,
    ).update(file_deleted=True) == 1


def process_pending_document_deletions():
    """Retry private file cleanup for deletions interrupted by filesystem errors."""
    cleaned = 0
    for audit in BusinessDocumentDeletionAudit.objects.filter(file_deleted=False):
        if _delete_document_file(
            audit.pk,
            audit.document_id,
            using=audit._state.db or "default",
        ):
            cleaned += 1
    return cleaned


def get_document(*, actor, document_id):
    return _owned_document(actor, document_id)
