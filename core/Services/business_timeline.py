"""Append-only recording and serialization for business timeline events."""

import re
import uuid
from datetime import timezone as datetime_timezone
from datetime import date

from django.core import signing
from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from core.models import Business, BusinessTimelineEvent, PathwayChangeLog


_EVENT_CATALOG = {
    "BUSINESS_CREATED": (
        "BUSINESS", "Business created", "تم إنشاء المنشأة",
        "A business workspace was created in TAMMEM.",
        "تم إنشاء ملف المنشأة في TAMMEM.",
    ),
    "PATHWAY_GENERATED": (
        "PATHWAY", "Saved pathway generated", "تم إنشاء المسار المحفوظ",
        "TAMMEM saved a guidance pathway based on the information available at that time.",
        "حفظ TAMMEM مسارًا إرشاديًا بناءً على المعلومات المتاحة في ذلك الوقت.",
    ),
    "PATHWAY_UPDATED": (
        "PATHWAY", "Saved pathway updated", "تم تحديث المسار المحفوظ",
        "TAMMEM saved a new version of the guidance pathway.",
        "حفظ TAMMEM إصدارًا جديدًا من المسار الإرشادي.",
    ),
    "PATHWAY_STEP_COMPLETED": (
        "PATHWAY", "Pathway step marked complete", "تم تحديد خطوة في المسار كمكتملة",
        "You reported completing a pathway step. This is not government verification.",
        "أفدت بإكمال خطوة في المسار. ولا يُعد ذلك تحققًا حكوميًا.",
    ),
    "PATHWAY_STEP_REOPENED": (
        "PATHWAY", "Pathway step reopened", "أُعيد فتح خطوة في المسار",
        "A previously completed pathway step was reopened in TAMMEM.",
        "أُعيد فتح خطوة سبق تحديدها كمكتملة في TAMMEM.",
    ),
    "LICENSE_ADDED": (
        "LICENSE", "License record added", "أُضيف سجل ترخيص",
        "A user-provided license record was added. TAMMEM has not verified it.",
        "أُضيف سجل ترخيص مقدم من المستخدم. لم يتحقق TAMMEM من صحته.",
    ),
    "LICENSE_UPDATED": (
        "LICENSE", "License record updated", "تم تحديث سجل ترخيص",
        "User-provided license record details were updated. The record remains unverified.",
        "تم تحديث تفاصيل سجل الترخيص المقدم من المستخدم. وما زال السجل غير متحقق منه.",
    ),
    "DOCUMENT_UPLOADED": (
        "DOCUMENT", "Document uploaded", "تم رفع مستند",
        "A document was uploaded to the private TAMMEM vault.",
        "تم رفع مستند إلى الخزنة الخاصة في TAMMEM.",
    ),
    "DOCUMENT_UPDATED": (
        "DOCUMENT", "Document details updated", "تم تحديث تفاصيل مستند",
        "Metadata for a document in the private TAMMEM vault was updated.",
        "تم تحديث بيانات وصفية لمستند في الخزنة الخاصة في TAMMEM.",
    ),
    "DOCUMENT_DELETED": (
        "DOCUMENT", "Document record removed", "تمت إزالة سجل مستند",
        "The document record was removed from TAMMEM. File cleanup may still be pending.",
        "تمت إزالة سجل المستند من TAMMEM. وقد يظل تنظيف الملف قيد الانتظار.",
    ),
    "COMPLIANCE_EVENT_CREATED": (
        "COMPLIANCE", "Compliance tracking event added", "أُضيف حدث للمتابعة",
        "TAMMEM added a compliance tracking event. A reminder is not a separate timeline event.",
        "أضاف TAMMEM حدثًا لمتابعة الالتزام. ولا يُسجل التذكير كحدث مستقل في الخط الزمني.",
    ),
    "COMPLIANCE_EVENT_RESOLVED": (
        "COMPLIANCE", "Renewal task marked complete", "تم تحديد مهمة التجديد كمكتملة",
        "You marked a renewal tracking task complete. TAMMEM has not verified a renewal with a government authority.",
        "حددت مهمة متابعة التجديد كمكتملة. لم يتحقق TAMMEM من التجديد لدى جهة حكومية.",
    ),
}

_SOURCE_TYPES = set(BusinessTimelineEvent.SourceType.values)
_ORIGINS = set(BusinessTimelineEvent.Origin.values)
_EVENT_TYPES = set(BusinessTimelineEvent.EventType.values)
_SAFE_TOKEN = re.compile(r"^[A-Za-z0-9_.:-]{1,180}$")
_METADATA_KEYS = {
    "BUSINESS_CREATED": set(),
    "PATHWAY_GENERATED": {"pathway_version"},
    "PATHWAY_UPDATED": {"pathway_version"},
    "PATHWAY_STEP_COMPLETED": {"pathway_version", "service_code"},
    "PATHWAY_STEP_REOPENED": {"pathway_version", "service_code"},
    "LICENSE_ADDED": {"verification_status"},
    "LICENSE_UPDATED": {"verification_status", "changed_fields"},
    "DOCUMENT_UPLOADED": set(),
    "DOCUMENT_UPDATED": {"changed_fields"},
    "DOCUMENT_DELETED": set(),
    "COMPLIANCE_EVENT_CREATED": {"due_date"},
    "COMPLIANCE_EVENT_RESOLVED": {"due_date"},
}
_CHANGEABLE_FIELDS = {
    "license_type", "issuing_authority", "identifier", "issue_date", "expiry_date",
    "reminder_enabled",
    "category", "title", "license_record_id",
}


class InvalidTimelineCursor(ValueError):
    """Raised when the signed timeline cursor is invalid."""


def timeline_timestamp_key(value):
    """Return a stable, URL-safe UTC timestamp component for event keys."""
    if timezone.is_aware(value):
        value = value.astimezone(datetime_timezone.utc)
    return value.isoformat(timespec="microseconds").replace("+00:00", "Z")


def _validate_metadata(event_type, metadata):
    if not isinstance(metadata, dict):
        raise ValidationError({"metadata": "Metadata must be an object."})
    if set(metadata) - _METADATA_KEYS[event_type]:
        raise ValidationError({"metadata": "Metadata contains unsupported fields."})
    if "pathway_version" in metadata and (
        type(metadata["pathway_version"]) is not int or metadata["pathway_version"] < 1
    ):
        raise ValidationError({"metadata": "pathway_version must be a positive integer."})
    if "service_code" in metadata and not _SAFE_TOKEN.fullmatch(metadata["service_code"]):
        raise ValidationError({"metadata": "service_code is invalid."})
    if "verification_status" in metadata and metadata["verification_status"] != "USER_PROVIDED_UNVERIFIED":
        raise ValidationError({"metadata": "Only the user-provided, unverified status is supported."})
    if "changed_fields" in metadata:
        values = metadata["changed_fields"]
        if (
            not isinstance(values, list)
            or not values
            or any(not isinstance(item, str) or item not in _CHANGEABLE_FIELDS for item in values)
        ):
            raise ValidationError({"metadata": "changed_fields contains unsupported fields."})
    if "due_date" in metadata:
        value = metadata["due_date"]
        try:
            valid_date = isinstance(value, str) and date.fromisoformat(value).isoformat() == value
        except ValueError:
            valid_date = False
        if not valid_date:
            raise ValidationError({"metadata": "due_date must use YYYY-MM-DD format."})


def _validate_destination(destination):
    if not isinstance(destination, dict):
        raise ValidationError({"destination": "Destination must be an object."})
    allowed = {
        "type", "business_id", "pathway_version", "service_code",
        "license_record_id", "document_id", "compliance_event_id",
    }
    if set(destination) - allowed:
        raise ValidationError({"destination": "Destination contains unsupported fields."})
    if "type" in destination and destination["type"] not in {
        "BUSINESS", "PATHWAY", "LICENSES", "DOCUMENT_VAULT", "COMPLIANCE_CALENDAR",
    }:
        raise ValidationError({"destination": "Destination type is unsupported."})
    for key, value in destination.items():
        if key == "type":
            continue
        if key == "pathway_version":
            if type(value) is not int or value < 1:
                raise ValidationError({"destination": "pathway_version must be positive."})
        elif key == "service_code":
            if not isinstance(value, str) or not _SAFE_TOKEN.fullmatch(value):
                raise ValidationError({"destination": "service_code is invalid."})
        elif type(value) is not int and not (
            isinstance(value, str) and _SAFE_TOKEN.fullmatch(value)
        ):
            raise ValidationError({"destination": f"{key} must be a safe identifier."})


def record_business_timeline_event(
    *,
    business_id=None,
    business=None,
    event_type,
    source_type,
    source_identifier,
    actor=None,
    origin,
    occurred_at=None,
    is_historical=False,
    metadata=None,
    destination=None,
    event_sequence=None,
    using="default",
):
    """Create or retrieve one immutable event under its deterministic key."""
    if event_type not in _EVENT_TYPES:
        raise ValidationError({"event_type": "Unsupported timeline event type."})
    if source_type not in _SOURCE_TYPES:
        raise ValidationError({"source_type": "Unsupported timeline source type."})
    if origin not in _ORIGINS:
        raise ValidationError({"origin": "Unsupported timeline event origin."})
    if type(is_historical) is not bool:
        raise ValidationError({"is_historical": "is_historical must be true or false."})
    if not isinstance(source_identifier, str) or not _SAFE_TOKEN.fullmatch(source_identifier):
        raise ValidationError({"source_identifier": "Source identifier is invalid."})
    try:
        if source_type == "BUSINESS_DOCUMENT":
            uuid.UUID(source_identifier)
        elif type(source_identifier) is not str or not source_identifier.isdecimal() or int(source_identifier) < 1:
            raise ValueError
    except (ValueError, AttributeError):
        raise ValidationError({"source_identifier": "Source identifier must be an opaque record ID."})
    if event_sequence is not None and (
        not isinstance(event_sequence, str) or not _SAFE_TOKEN.fullmatch(event_sequence)
    ):
        raise ValidationError({"event_sequence": "Event sequence is invalid."})

    metadata = {} if metadata is None else metadata
    destination = {} if destination is None else destination
    _validate_metadata(event_type, metadata)
    _validate_destination(destination)
    if business is not None:
        business_id = business.pk
    if type(business_id) is not int or business_id < 1:
        raise ValidationError({"business_id": "Timeline events require a saved business ID."})
    if actor is not None and (not getattr(actor, "is_authenticated", False) or actor.pk is None):
        raise ValidationError({"actor": "Actor must be a saved authenticated user or null."})

    category, title_en, title_ar, description_en, description_ar = _EVENT_CATALOG[event_type]
    key_parts = [source_type, event_type, source_identifier]
    if event_sequence:
        key_parts.append(event_sequence)
    source_event_key = ":".join(key_parts)
    if len(source_event_key) > 255:
        raise ValidationError({"source_event_key": "Generated source event key is too long."})
    return BusinessTimelineEvent.objects.using(using).get_or_create(
        business_id=business_id,
        source_event_key=source_event_key,
        defaults={
            "event_type": event_type,
            "category": category,
            "occurred_at": occurred_at or timezone.now(),
            "actor": actor,
            "origin": origin,
            "is_historical": is_historical,
            "source_type": source_type,
            "source_identifier": source_identifier,
            "title_en": title_en,
            "title_ar": title_ar,
            "description_en": description_en,
            "description_ar": description_ar,
            "metadata": metadata,
            "destination": destination,
        },
    )


def record_pathway_change(
    change_log,
    *,
    business_id=None,
    business=None,
    is_historical=False,
):
    """Project the supported PathwayChangeLog records into the timeline."""
    if business_id is None and business is not None:
        business_id = business.pk
    details = change_log.details if isinstance(change_log.details, dict) else {}
    event_type = None
    metadata = {"pathway_version": change_log.version.version_number}
    destination = {
        "type": "PATHWAY",
        "business_id": business_id,
        "pathway_version": change_log.version.version_number,
    }
    if change_log.action == PathwayChangeLog.Action.VERSION_CREATED:
        event_type = (
            "PATHWAY_GENERATED"
            if details.get("reason") == "INITIAL"
            else "PATHWAY_UPDATED"
        )
    elif change_log.action == PathwayChangeLog.Action.STEP_STATUS_CHANGED:
        before = details.get("from")
        after = details.get("to")
        if before != after and after == "COMPLETED":
            event_type = "PATHWAY_STEP_COMPLETED"
        elif before == "COMPLETED" and after != "COMPLETED":
            event_type = "PATHWAY_STEP_REOPENED"
        if event_type:
            if change_log.service_code:
                metadata["service_code"] = change_log.service_code
                destination["service_code"] = change_log.service_code
    if event_type is None:
        return None, False
    return record_business_timeline_event(
        business_id=business_id,
        business=business,
        event_type=event_type,
        source_type="PATHWAY_CHANGE_LOG",
        source_identifier=str(change_log.pk),
        actor=change_log.changed_by,
        origin=(
            "SYSTEM" if not change_log.changed_by_id
            else "ADMIN_ACTION" if getattr(change_log.changed_by, "is_staff", False)
            else "USER_ACTION"
        ),
        occurred_at=change_log.created_at,
        is_historical=is_historical,
        metadata=metadata,
        destination=destination,
        using=change_log._state.db or "default",
    )


def list_business_timeline(*, actor, business_id, language="en", category=None,
                           cursor=None, page_size=25):
    """Return a secure, cursor-paginated timeline for an owned business."""
    if language not in {"en", "ar"}:
        raise ValidationError({"language": "language must be 'en' or 'ar'."})
    if not actor or not getattr(actor, "is_authenticated", False):
        raise PermissionDenied("Authentication is required.")
    business = Business.objects.filter(pk=business_id, user=actor).first()
    if business is None:
        raise PermissionDenied("You cannot access this business.")
    if category is not None and category not in BusinessTimelineEvent.Category.values:
        raise ValidationError({"category": "Unsupported timeline category."})
    if type(page_size) is not int or page_size < 1:
        raise ValidationError({"page_size": "page_size must be a positive integer."})
    page_size = min(page_size, 100)

    events = BusinessTimelineEvent.objects.filter(business=business).select_related("actor")
    if category:
        events = events.filter(category=category)
    if cursor:
        try:
            payload = signing.loads(cursor, salt="business-timeline-cursor")
            if payload.get("business_id") != business.pk or payload.get("category") != category:
                raise ValueError
            occurred_at = parse_datetime(payload["occurred_at"])
            event_id = uuid.UUID(payload["id"])
            if occurred_at is None:
                raise ValueError
        except (signing.BadSignature, AttributeError, KeyError, TypeError, ValueError):
            raise InvalidTimelineCursor("Invalid timeline cursor.")
        events = events.filter(
            Q(occurred_at__lt=occurred_at)
            | Q(occurred_at=occurred_at, id__lt=event_id)
        )
    rows = list(events.order_by("-occurred_at", "-id")[:page_size + 1])
    has_more = len(rows) > page_size
    rows = rows[:page_size]
    serialized = [_serialize_event(event, business, language) for event in rows]
    next_cursor = None
    if has_more and rows:
        last = rows[-1]
        next_cursor = signing.dumps(
            {
                "business_id": business.pk,
                "category": category,
                "occurred_at": last.occurred_at.isoformat(),
                "id": str(last.pk),
            },
            salt="business-timeline-cursor",
        )
    return {
        "business_id": business.pk,
        "language": language,
        "events": serialized,
        "next_cursor": next_cursor,
    }


def _serialize_event(event, business, language):
    actor = None
    if event.actor_id:
        actor = {
            "type": "BUSINESS_OWNER" if event.actor_id == business.user_id else "AUTHORIZED_ACTOR",
        }
    elif event.origin == BusinessTimelineEvent.Origin.SYSTEM:
        actor = {"type": "SYSTEM"}
    else:
        actor = {"type": "UNKNOWN"}
    return {
        "id": str(event.pk),
        "type": event.event_type,
        "category": event.category,
        "occurred_at": event.occurred_at.isoformat(),
        "origin": event.origin,
        "is_historical": event.is_historical,
        "actor": actor,
        "title": event.title_ar if language == "ar" else event.title_en,
        "description": event.description_ar if language == "ar" else event.description_en,
        "source": {"type": event.source_type, "id": event.source_identifier},
        "destination": event.destination,
        "metadata": event.metadata,
    }
