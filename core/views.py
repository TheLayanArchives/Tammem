import json
from datetime import date
from pathlib import Path

from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from core.models import (
    Business,
    BusinessDocument,
    Reminder,
    UserEmailVerification,
)
from core.Services.email_verification_service import (
    confirm_email_verification,
    request_email_verification,
)
from core.Services.compliance_service import get_business_compliance_calendar
from core.Services.monitoring_summary import get_business_monitoring_summary
from core.Services.license_service import (
    create_license_record,
    list_license_record_data,
    serialize_license_record_data,
)
from core.Services.reminder_service import set_email_reminder_preference
from core.Services.document_vault_service import (
    create_document,
    delete_document,
    get_document,
    list_documents,
    serialize_document,
    update_document,
)
from core.Services.regulatory_radar import get_business_regulatory_radar
from core.Services.next_best_action import get_business_next_best_actions
from core.Services.missing_information import get_business_missing_information
from core.Services.business_timeline import (
    InvalidTimelineCursor,
    list_business_timeline,
)


@require_GET
def dashboard_due_reminders(request):
    """Return due in-app reminders for the authenticated user's businesses."""
    if not request.user.is_authenticated:
        return JsonResponse(
            {"detail": "Authentication required."},
            status=401,
        )

    reminders = (
        Reminder.objects
        .filter(
            business__user=request.user,
            channel=Reminder.Channel.IN_APP,
            scheduled_for__lte=timezone.localdate(),
            compliance_event__status="OPEN",
        )
        .filter(Q(delivery_status=Reminder.DeliveryStatus.PENDING) |
                Q(delivery_status=Reminder.DeliveryStatus.AVAILABLE))
        .select_related(
            "business",
            "compliance_event",
            "compliance_event__license_record",
            "compliance_event__license_record__government_service",
        )
        .order_by("scheduled_for", "id")
    )

    results = []
    for reminder in reminders:
        license_record = reminder.compliance_event.license_record
        service = (
            license_record.government_service
            if license_record is not None
            else None
        )
        results.append({
            "id": reminder.pk,
            "business_id": reminder.business_id,
            "business_name": reminder.business.business_name,
            "event_type": reminder.compliance_event.event_type,
            "due_date": reminder.compliance_event.due_date.isoformat(),
            "scheduled_for": reminder.scheduled_for.isoformat(),
            "lead_days": reminder.lead_days,
            "license_type": (
                license_record.license_type
                if license_record is not None
                else None
            ),
            "service_code": service.code if service is not None else None,
            "service_name_en": service.name_en if service is not None else None,
        })

    return JsonResponse({"reminders": results})


@require_GET
def business_monitoring_summary(request, business_id):
    """Return an overview for one business owned by the signed-in user."""
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)

    try:
        summary = get_business_monitoring_summary(
            actor=request.user,
            business_id=business_id,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)

    return JsonResponse(summary)


@require_GET
def business_compliance_calendar(request, business_id):
    """Return renewal calendar events for one owned business."""
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)

    try:
        calendar = get_business_compliance_calendar(
            actor=request.user,
            business_id=business_id,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)

    return JsonResponse(calendar)


@require_http_methods(["GET", "POST"])
def business_licenses(request, business_id):
    """Return license metadata for one business owned by the user."""
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)

    if request.method == "GET":
        try:
            data = list_license_record_data(
                actor=request.user,
                business_id=business_id,
            )
        except PermissionDenied:
            return JsonResponse({"detail": "Business not found."}, status=404)
        return JsonResponse(data)

    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Expected a JSON request body."}, status=400)

    allowed_fields = {
        "license_type",
        "issuing_authority",
        "identifier",
        "issue_date",
        "expiry_date",
        "government_service_id",
        "pathway_step_id",
        "reminder_enabled",
    }
    if not isinstance(payload, dict):
        return JsonResponse({"detail": "The request body must be a JSON object."}, status=400)
    unknown_fields = set(payload) - allowed_fields
    if unknown_fields:
        return JsonResponse({
            "detail": "Unknown fields in request.",
            "fields": sorted(str(field) for field in unknown_fields),
        }, status=400)

    license_type = payload.get("license_type")
    if not isinstance(license_type, str) or not license_type.strip():
        return JsonResponse({
            "errors": {"license_type": ["This field is required."]}
        }, status=400)

    parsed_values = {}
    reminder_enabled = payload.get("reminder_enabled", True)
    if type(reminder_enabled) is not bool:
        return JsonResponse({
            "errors": {"reminder_enabled": ["Enter true or false."]}
        }, status=400)
    parsed_values["reminder_enabled"] = reminder_enabled
    for field in ("issuing_authority", "identifier"):
        value = payload.get(field, "")
        if not isinstance(value, str):
            return JsonResponse({
                "errors": {field: ["Enter a text value."]}
            }, status=400)
        parsed_values[field] = value

    for field in ("issue_date", "expiry_date"):
        value = payload.get(field)
        if value is None:
            parsed_values[field] = None
            continue
        if not isinstance(value, str):
            return JsonResponse({
                "errors": {field: ["Use a date in YYYY-MM-DD format."]}
            }, status=400)
        try:
            parsed_date = date.fromisoformat(value)
        except ValueError:
            parsed_date = None
        if parsed_date is None or parsed_date.isoformat() != value:
            return JsonResponse({
                "errors": {field: ["Use a date in YYYY-MM-DD format."]}
            }, status=400)
        parsed_values[field] = parsed_date

    for field in ("government_service_id", "pathway_step_id"):
        value = payload.get(field)
        if value is None:
            parsed_values[field] = None
        elif type(value) is not int or value < 1:
            return JsonResponse({
                "errors": {field: ["Use a positive integer ID or null."]}
            }, status=400)
        else:
            parsed_values[field] = value

    try:
        record = create_license_record(
            actor=request.user,
            business_id=business_id,
            license_type=license_type,
            **parsed_values,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business or pathway step not found."}, status=404)
    except ValidationError as error:
        errors = (
            error.message_dict
            if hasattr(error, "message_dict")
            else error.messages
        )
        return JsonResponse({"errors": errors}, status=400)

    return JsonResponse({
        "as_of": timezone.localdate().isoformat(),
        "license": serialize_license_record_data(record),
    }, status=201)


@require_http_methods(["GET", "PATCH"])
def business_email_reminder_preference(request, business_id):
    """Read or update the authenticated owner's email reminder opt-in."""
    if not request.user.is_authenticated:
        return JsonResponse(
            {"detail": "Authentication required."},
            status=401,
        )

    if request.method == "GET":
        business = Business.objects.filter(
            pk=business_id,
            user=request.user,
        ).first()
        if business is None:
            return JsonResponse({"detail": "Business not found."}, status=404)
        return JsonResponse({
            "business_id": business.pk,
            "email_reminders_enabled": business.email_reminders_enabled,
            "email_verified": UserEmailVerification.objects.filter(
                user=request.user,
                email=request.user.email.strip(),
                verified_at__isnull=False,
            ).exists(),
        })

    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Expected a JSON request body."}, status=400)

    if (
        not isinstance(payload, dict)
        or set(payload) != {"email_reminders_enabled"}
        or not isinstance(payload["email_reminders_enabled"], bool)
    ):
        return JsonResponse({
            "detail": "Provide email_reminders_enabled as true or false."
        }, status=400)

    try:
        business = set_email_reminder_preference(
            actor=request.user,
            business_id=business_id,
            enabled=payload["email_reminders_enabled"],
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    except ValidationError as error:
        return JsonResponse({"errors": error.messages}, status=400)

    return JsonResponse({
        "business_id": business.pk,
        "email_reminders_enabled": business.email_reminders_enabled,
        "email_verified": UserEmailVerification.objects.filter(
            user=request.user,
            email=request.user.email.strip(),
            verified_at__isnull=False,
        ).exists(),
    })


def _document_date(value, field):
    if value in (None, ""):
        return None
    if not isinstance(value, str):
        raise ValidationError({field: "Use a date in YYYY-MM-DD format."})
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        parsed = None
    if parsed is None or parsed.isoformat() != value:
        raise ValidationError({field: "Use a date in YYYY-MM-DD format."})
    return parsed


def _document_license_id(value):
    if value in (None, ""):
        return None
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = 0
    if type(value) is bool or parsed < 1 or str(parsed) != str(value):
        raise ValidationError({
            "license_record_id": "Use a positive integer ID or null."
        })
    return parsed


@require_http_methods(["GET", "POST"])
def business_documents(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)

    if request.method == "GET":
        try:
            return JsonResponse({
                "documents": list_documents(
                    actor=request.user, business_id=business_id,
                )
            })
        except PermissionDenied:
            return JsonResponse({"detail": "Business not found."}, status=404)

    allowed = {
        "file", "category", "title", "license_record_id",
        "issue_date", "expiry_date",
    }
    if set(request.POST) - (allowed - {"file"}) or set(request.FILES) - {"file"}:
        return JsonResponse({"detail": "Unknown fields in request."}, status=400)
    if getattr(request, "_private_document_too_large", False):
        return JsonResponse({"errors": {"file": ["The file must be no larger than 10 MB."]}}, status=413)
    uploaded_files = request.FILES.getlist("file")
    if len(uploaded_files) > 1:
        return JsonResponse({"errors": {"file": ["Upload one file at a time."]}}, status=400)
    upload = uploaded_files[0] if uploaded_files else None
    if upload is None:
        return JsonResponse({"errors": {"file": ["This field is required."]}}, status=400)
    category = request.POST.get("category", "")
    title = request.POST.get("title", "")
    if category not in BusinessDocument.Category.values:
        return JsonResponse({"errors": {"category": ["Select a valid category."]}}, status=400)
    if not title.strip() or len(title.strip()) > 200:
        return JsonResponse({"errors": {"title": ["Enter a title up to 200 characters."]}}, status=400)
    try:
        document = create_document(
            actor=request.user,
            business_id=business_id,
            upload=upload,
            category=category,
            title=title,
            license_record_id=_document_license_id(request.POST.get("license_record_id")),
            issue_date=_document_date(request.POST.get("issue_date"), "issue_date"),
            expiry_date=_document_date(request.POST.get("expiry_date"), "expiry_date"),
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    except ValidationError as error:
        errors = error.message_dict if hasattr(error, "message_dict") else error.messages
        return JsonResponse({"errors": errors}, status=400)
    return JsonResponse({"document": serialize_document(document)}, status=201)


@require_http_methods(["GET", "PATCH", "DELETE"])
def business_document_detail(request, document_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    try:
        if request.method == "GET":
            document = get_document(actor=request.user, document_id=document_id)
            return JsonResponse({"document": serialize_document(document)})
        if request.method == "DELETE":
            delete_document(actor=request.user, document_id=document_id)
            return HttpResponse(status=204)

        try:
            payload = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse({"detail": "Expected a JSON request body."}, status=400)
        allowed = {"category", "title", "license_record_id", "issue_date", "expiry_date"}
        if not isinstance(payload, dict) or not payload:
            return JsonResponse({"detail": "Provide a non-empty JSON object."}, status=400)
        unknown = set(payload) - allowed
        if unknown:
            return JsonResponse({"detail": "Unknown fields in request.", "fields": sorted(unknown)}, status=400)
        changes = dict(payload)
        if "category" in changes and changes["category"] not in BusinessDocument.Category.values:
            return JsonResponse({"errors": {"category": ["Select a valid category."]}}, status=400)
        if "title" in changes and (not isinstance(changes["title"], str) or not changes["title"].strip() or len(changes["title"].strip()) > 200):
            return JsonResponse({"errors": {"title": ["Enter a title up to 200 characters."]}}, status=400)
        if "license_record_id" in changes:
            changes["license_record_id"] = _document_license_id(changes["license_record_id"])
        for field in ("issue_date", "expiry_date"):
            if field in changes:
                changes[field] = _document_date(changes[field], field)
        document = update_document(
            actor=request.user,
            document_id=document_id,
            changes=changes,
        )
        return JsonResponse({"document": serialize_document(document)})
    except PermissionDenied:
        return JsonResponse({"detail": "Document not found."}, status=404)
    except ValidationError as error:
        errors = error.message_dict if hasattr(error, "message_dict") else error.messages
        return JsonResponse({"errors": errors}, status=400)


@require_GET
def business_document_download(request, document_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    try:
        document = get_document(actor=request.user, document_id=document_id)
    except PermissionDenied:
        return JsonResponse({"detail": "Document not found."}, status=404)
    extension = Path(document.original_filename).suffix.lower()
    safe_title = "".join(
        character for character in document.title
        if character.isalnum() or character in " ._-"
    ).strip(" .") or "document"
    response = FileResponse(
        document.file.open("rb"),
        as_attachment=True,
        filename=f"{safe_title}{extension}",
        content_type=document.content_type,
    )
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, no-store"
    response["Content-Security-Policy"] = "sandbox"
    return response


@require_GET
def business_regulatory_radar(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    language = request.GET.get("language", "en")
    if language not in {"en", "ar"}:
        return JsonResponse({"detail": "language must be 'en' or 'ar'."}, status=400)
    try:
        result = get_business_regulatory_radar(
            actor=request.user,
            business_id=business_id,
            language=language,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    return JsonResponse(result)


@require_GET
def business_next_best_action(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    language = request.GET.get("language", "en")
    if language not in {"en", "ar"}:
        return JsonResponse({"detail": "language must be 'en' or 'ar'."}, status=400)
    try:
        result = get_business_next_best_actions(
            actor=request.user,
            business_id=business_id,
            language=language,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    return JsonResponse(result)


@require_GET
def business_missing_information(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    language = request.GET.get("language", "en")
    if language not in {"en", "ar"}:
        return JsonResponse({"detail": "language must be 'en' or 'ar'."}, status=400)
    try:
        result = get_business_missing_information(
            actor=request.user,
            business_id=business_id,
            language=language,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    return JsonResponse(result)


@require_GET
def business_timeline(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    language = request.GET.get("language", "en")
    try:
        page_size = int(request.GET.get("page_size", "25"))
    except (TypeError, ValueError):
        return JsonResponse({"detail": "page_size must be a positive integer."}, status=400)
    try:
        result = list_business_timeline(
            actor=request.user,
            business_id=business_id,
            language=language,
            category=request.GET.get("category"),
            cursor=request.GET.get("cursor"),
            page_size=page_size,
        )
    except PermissionDenied:
        return JsonResponse({"detail": "Business not found."}, status=404)
    except InvalidTimelineCursor:
        return JsonResponse({"detail": "Invalid timeline cursor."}, status=400)
    except ValidationError as error:
        errors = error.message_dict if hasattr(error, "message_dict") else error.messages
        return JsonResponse({"errors": errors}, status=400)
    return JsonResponse(result)


@require_http_methods(["POST"])
def request_account_email_verification(request):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)

    confirmation_url = request.build_absolute_uri(
        reverse("confirm-email-verification")
    )
    try:
        sent = request_email_verification(
            user=request.user,
            confirmation_url=confirmation_url,
        )
    except ValidationError as error:
        return JsonResponse({"errors": error.messages}, status=400)

    return JsonResponse({
        "detail": "Verification message processed by the configured email backend.",
        "sent": sent,
    })


@require_http_methods(["GET", "POST"])
def confirm_account_email_verification(request):
    if request.method == "GET":
        return render(
            request,
            "core/confirm_email_verification.html",
            {"token": request.GET.get("token", "")},
        )

    if request.content_type == "application/json":
        try:
            payload = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse({"detail": "Expected a JSON request body."}, status=400)
        token = payload.get("token") if isinstance(payload, dict) else None
    else:
        token = request.POST.get("token")

    try:
        verification = confirm_email_verification(token=token)
    except ValidationError as error:
        return JsonResponse({"errors": error.messages}, status=400)

    return JsonResponse({
        "verified": True,
        "email": verification.email,
    })
