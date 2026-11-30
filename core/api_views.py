"""Session-authenticated API endpoints used by the React application."""

import json
import logging
import re
import secrets
from datetime import date
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_http_methods

from core.models import (
    Business,
    BusinessProfile,
    Pathway,
    PathwayStep,
    PhoneVerificationChallenge,
    ServiceDependency,
    UserContact,
    UserCalendarEvent,
)
from core.Services.questionnaire_api import (
    save_questionnaire_answers,
    serialize_questionnaire,
)
from core.Services.license_service import create_license_record
from core.Services.license_service import (
    serialize_license_record_data,
    update_license_record,
)
from core.Services.pathway_persistence import (
    get_pathway_summary,
    save_business_pathway,
    update_pathway_step_status,
)
from core.Services.otp_delivery import (
    OtpDeliveryError,
    otp_delivery_available,
    send_phone_otp,
)
from core.Services.otp_rate_limit import consume_otp_ip_limit

logger = logging.getLogger(__name__)


def _body(request):
    try:
        payload = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse({"detail": "Expected a JSON request body."}, status=400)
    if not isinstance(payload, dict):
        return None, JsonResponse({"detail": "The request body must be a JSON object."}, status=400)
    return payload, None


def _user_data(user):
    return {
        "id": user.pk,
        "email": user.email,
        "fullName": user.get_full_name() or user.email,
    }


@ensure_csrf_cookie
@require_GET
def api_csrf(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_GET
def api_session(request):
    if not request.user.is_authenticated:
        return JsonResponse({"authenticated": False}, status=401)
    return JsonResponse({"authenticated": True, "user": _user_data(request.user)})


@require_http_methods(["POST"])
def api_login(request):
    payload, error = _body(request)
    if error:
        return error
    email = payload.get("email")
    password = payload.get("password")
    if not isinstance(email, str) or not isinstance(password, str):
        return JsonResponse({"detail": "Email and password are required."}, status=400)

    User = get_user_model()
    user = User.objects.filter(email__iexact=email.strip()).first()
    if user is None:
        return JsonResponse({"detail": "Email or password is incorrect."}, status=400)
    credentials = {User.USERNAME_FIELD: getattr(user, User.USERNAME_FIELD), "password": password}
    authenticated_user = authenticate(request, **credentials)
    if authenticated_user is None:
        return JsonResponse({"detail": "Email or password is incorrect."}, status=400)
    login(request, authenticated_user)
    request.session.set_expiry(14 * 24 * 60 * 60 if payload.get("remember") else 0)
    return JsonResponse({"authenticated": True, "user": _user_data(authenticated_user)})


@require_http_methods(["POST"])
def api_logout(request):
    logout(request)
    return JsonResponse({"authenticated": False})


def _normalize_saudi_phone(value):
    if not isinstance(value, str):
        return None
    digits = re.sub(r"\D", "", value)
    if digits.startswith("966"):
        digits = digits[3:]
    if len(digits) == 10 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 9 or not digits.startswith("5"):
        return None
    return f"+966{digits}"


def _dev_otp_code():
    return f"{secrets.randbelow(1_000_000):06d}"


def _otp_available():
    return otp_delivery_available()


def _deliver_otp(phone, code):
    try:
        return send_phone_otp(phone=phone, code=code)
    except OtpDeliveryError:
        logger.exception("Configured phone OTP provider failed to accept a message.")
        return None


def _otp_rate_limit_response(request, action):
    allowed, retry_after = consume_otp_ip_limit(request, action)
    if allowed:
        return None
    label = "registration attempts" if action == "register" else "code requests"
    return JsonResponse(
        {"detail": f"Too many {label} from this network. Try again later."},
        status=429,
        headers={"Retry-After": str(retry_after)},
    )


@require_http_methods(["POST"])
@transaction.atomic
def api_register(request):
    if not _otp_available():
        return JsonResponse({"detail": "Phone verification delivery is not configured."}, status=503)
    payload, error = _body(request)
    if error:
        return error
    full_name = payload.get("fullName")
    email = payload.get("email")
    phone = _normalize_saudi_phone(payload.get("phone"))
    password = payload.get("password")
    if not isinstance(full_name, str) or not full_name.strip() or len(full_name.strip()) > 150:
        return JsonResponse({"errors": {"fullName": ["Enter a name of 1 to 150 characters."]}}, status=400)
    if not isinstance(email, str):
        return JsonResponse({"errors": {"email": ["Enter a valid email address."]}}, status=400)
    try:
        validate_email(email.strip())
    except ValidationError:
        return JsonResponse({"errors": {"email": ["Enter a valid email address."]}}, status=400)
    if phone is None:
        return JsonResponse({"errors": {"phone": ["Enter a valid Saudi mobile number."]}}, status=400)
    if not isinstance(password, str) or payload.get("acceptedTerms") is not True:
        return JsonResponse({"errors": {"password": ["Password and terms acceptance are required."]}}, status=400)
    User = get_user_model()
    if User.objects.filter(email__iexact=email.strip()).exists():
        return JsonResponse({"errors": {"email": ["An account with this email already exists."]}}, status=400)
    if UserContact.objects.filter(phone=phone).exists() or PhoneVerificationChallenge.objects.filter(phone=phone, user__is_active=False).exists():
        return JsonResponse({"errors": {"phone": ["This phone number is already in use or awaiting verification."]}}, status=400)
    try:
        validate_password(password)
    except ValidationError as exc:
        return JsonResponse({"errors": {"password": exc.messages}}, status=400)

    rate_limit_response = _otp_rate_limit_response(request, "register")
    if rate_limit_response:
        return rate_limit_response

    terms_accepted_at = timezone.now()
    code = _dev_otp_code()
    username_field = User.USERNAME_FIELD
    user = User(**{username_field: email.strip()})
    if any(field.name == "email" for field in User._meta.fields):
        user.email = email.strip()
    if any(field.name == "first_name" for field in User._meta.fields):
        names = full_name.strip().split(maxsplit=1)
        user.first_name = names[0]
        if len(names) > 1 and any(field.name == "last_name" for field in User._meta.fields):
            user.last_name = names[1]
    if hasattr(user, "is_active"):
        user.is_active = False
    user.set_password(password)
    user.save()
    PhoneVerificationChallenge.objects.create(
        user=user,
        phone=phone,
        code_hash=make_password(code),
        expires_at=timezone.now() + timedelta(seconds=getattr(settings, "PHONE_OTP_TTL_SECONDS", 600)),
        last_sent_at=timezone.now(),
        terms_accepted_at=terms_accepted_at,
    )
    delivery_mode = _deliver_otp(phone, code)
    if delivery_mode is None:
        transaction.set_rollback(True)
        return JsonResponse({"detail": "The verification message could not be sent. Try again later."}, status=503)
    return JsonResponse({"verification_required": True, "delivery_mode": delivery_mode}, status=201)


@require_http_methods(["POST"])
@transaction.atomic
def api_phone_otp_resend(request):
    if not _otp_available():
        return JsonResponse({"detail": "Phone verification delivery is not configured."}, status=503)
    payload, error = _body(request)
    if error:
        return error
    phone = _normalize_saudi_phone(payload.get("phone"))
    if phone is None:
        return JsonResponse({"detail": "Enter a valid Saudi mobile number."}, status=400)
    challenge = PhoneVerificationChallenge.objects.select_for_update().filter(
        phone=phone,
        user__is_active=False,
        verified_at__isnull=True,
    ).first()
    if challenge is None:
        return JsonResponse({"detail": "No pending verification exists for this number."}, status=404)
    now = timezone.now()
    wait_seconds = getattr(settings, "PHONE_OTP_RESEND_SECONDS", 45)
    if now < challenge.last_sent_at + timedelta(seconds=wait_seconds):
        return JsonResponse({"detail": "Please wait before requesting another code."}, status=429)
    if challenge.resends >= 5:
        return JsonResponse({"detail": "The resend limit has been reached."}, status=429)
    rate_limit_response = _otp_rate_limit_response(request, "resend")
    if rate_limit_response:
        return rate_limit_response
    code = _dev_otp_code()
    delivery_mode = _deliver_otp(phone, code)
    if delivery_mode is None:
        return JsonResponse({"detail": "The verification message could not be sent. Try again later."}, status=503)
    challenge.code_hash = make_password(code)
    challenge.expires_at = now + timedelta(seconds=getattr(settings, "PHONE_OTP_TTL_SECONDS", 600))
    challenge.last_sent_at = now
    challenge.attempts = 0
    challenge.resends += 1
    challenge.save(update_fields=["code_hash", "expires_at", "last_sent_at", "attempts", "resends", "updated_at"])
    return JsonResponse({"verification_required": True, "delivery_mode": delivery_mode})


@require_http_methods(["POST"])
def api_phone_otp_verify(request):
    if not _otp_available():
        return JsonResponse({"detail": "Phone verification is not configured."}, status=503)
    payload, error = _body(request)
    if error:
        return error
    phone = _normalize_saudi_phone(payload.get("phone"))
    code = payload.get("code")
    if phone is None or not isinstance(code, str) or not re.fullmatch(r"\d{6}", code):
        return JsonResponse({"detail": "Enter the six-digit code and a valid phone number."}, status=400)
    challenge = PhoneVerificationChallenge.objects.select_related("user").filter(
        phone=phone,
        user__is_active=False,
        verified_at__isnull=True,
    ).first()
    if challenge is None:
        return JsonResponse({"detail": "No pending verification exists for this number."}, status=400)
    if challenge.expires_at <= timezone.now():
        return JsonResponse({"detail": "The verification code has expired."}, status=400)
    if challenge.attempts >= 5:
        return JsonResponse({"detail": "The verification attempt limit has been reached."}, status=429)
    if not check_password(code, challenge.code_hash):
        challenge.attempts += 1
        challenge.save(update_fields=["attempts", "updated_at"])
        return JsonResponse({"detail": "The verification code is incorrect."}, status=400)
    user = challenge.user
    with transaction.atomic():
        UserContact.objects.create(
            user=user,
            phone=phone,
            phone_verified=True,
            terms_accepted_at=challenge.terms_accepted_at,
        )
        challenge.verified_at = timezone.now()
        challenge.save(update_fields=["verified_at", "updated_at"])
        user.is_active = True
        user.save(update_fields=["is_active"])
        login(request, user)
    return JsonResponse({"verified": True, "user": _user_data(user)})


def _serialize_business(business):
    profile = getattr(business, "profile", None)
    activity = getattr(profile, "activity", None) if profile else None
    location = getattr(profile, "location", None) if profile else None
    status = {
        "DRAFT": "draft",
        "IN_PROGRESS": "in_progress",
        "ESTABLISHED": "established",
    }.get(business.status, "draft")
    progress = None
    pathway = Pathway.objects.filter(business_profile=profile).select_related("current_version").first() if profile else None
    if pathway and pathway.current_version_id:
        status = "established" if pathway.status == Pathway.Status.COMPLETED else "in_progress"
        progress_data = get_pathway_summary(pathway)
        progress = {"done": progress_data["required_done"], "total": progress_data["required_total"]}
    return {
        "id": business.pk,
        "name": business.business_name,
        "activity": ({"ar": activity.name_ar, "en": activity.name_en} if activity else {"ar": "", "en": ""}),
        "city": ({"ar": location.city_name_ar, "en": location.city_name_en} if location else {"ar": "", "en": ""}),
        "status": status,
        "progress": progress,
        "lastActivity": {"kind": "edited", "daysAgo": 0},
    }


@require_http_methods(["GET", "POST"])
def api_businesses(request):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    if request.method == "GET":
        businesses = Business.objects.filter(user=request.user).select_related(
            "profile__activity", "profile__location"
        ).order_by("-updated_at", "id")
        return JsonResponse({"businesses": [_serialize_business(item) for item in businesses]})

    payload, error = _body(request)
    if error:
        return error
    name = payload.get("business_name", payload.get("name", ""))
    if not isinstance(name, str) or not name.strip():
        return JsonResponse({"errors": {"business_name": ["This field is required."]}}, status=400)
    if len(name.strip()) > 200:
        return JsonResponse({"errors": {"business_name": ["Ensure this field has no more than 200 characters."]}}, status=400)
    with transaction.atomic():
        business = Business.objects.create(
            user=request.user,
            business_name=name.strip(),
            status="DRAFT",
        )
        BusinessProfile.objects.create(
            business=business,
            applicant_type="",
            business_structure="",
            operating_model="",
        )
    return JsonResponse({"business": _serialize_business(business)}, status=201)


@require_GET
def api_business_detail(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    business = Business.objects.filter(user=request.user).select_related(
        "profile__activity", "profile__location"
    ).filter(pk=business_id).first()
    if business is None:
        return JsonResponse({"detail": "Business not found."}, status=404)
    return JsonResponse({"business": _serialize_business(business)})


@require_http_methods(["GET", "PUT"])
def api_business_questionnaire(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    business = Business.objects.filter(
        pk=business_id,
        user=request.user,
    ).first()
    if business is None:
        return JsonResponse({"detail": "Business not found."}, status=404)
    profile = BusinessProfile.objects.filter(business=business).select_related(
        "activity", "activity__industry"
    ).first()
    if profile is None:
        return JsonResponse(
            {"detail": "A business profile is required before answering questions."},
            status=409,
        )
    if request.method == "GET":
        return JsonResponse(serialize_questionnaire(profile))

    payload, error = _body(request)
    if error:
        return error
    if set(payload) != {"answers"}:
        return JsonResponse(
            {"detail": "Provide only the answers field."},
            status=400,
        )
    try:
        data = save_questionnaire_answers(profile, payload["answers"])
    except ValidationError as exc:
        details = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return JsonResponse({"errors": details}, status=400)
    return JsonResponse(data)


@require_http_methods(["PATCH"])
def api_license_detail(request, license_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    payload, error = _body(request)
    if error:
        return error
    allowed = {"license_type", "issuing_authority", "identifier", "issue_date", "expiry_date", "reminder_enabled"}
    if set(payload) - allowed:
        return JsonResponse({"detail": "Unknown fields in request."}, status=400)
    for field in ("license_type", "issuing_authority", "identifier"):
        if field in payload and not isinstance(payload[field], str):
            return JsonResponse({"errors": {field: ["Enter a text value."]}}, status=400)
    values = {}
    for field in ("issue_date", "expiry_date"):
        if field not in payload:
            continue
        value = payload[field]
        if value is None:
            values[field] = None
        elif isinstance(value, str):
            try:
                parsed = date.fromisoformat(value)
            except ValueError:
                parsed = None
            if parsed is None or parsed.isoformat() != value:
                return JsonResponse({"errors": {field: ["Use a date in YYYY-MM-DD format."]}}, status=400)
            values[field] = parsed
        else:
            return JsonResponse({"errors": {field: ["Use a date in YYYY-MM-DD format."]}}, status=400)
    if "reminder_enabled" in payload:
        if type(payload["reminder_enabled"]) is not bool:
            return JsonResponse({"errors": {"reminder_enabled": ["Enter true or false."]}}, status=400)
        values["reminder_enabled"] = payload["reminder_enabled"]
    values.update({key: payload[key] for key in ("license_type", "issuing_authority", "identifier") if key in payload})
    if not values:
        return JsonResponse({"detail": "Provide at least one field to update."}, status=400)
    try:
        record = update_license_record(actor=request.user, license_record_id=license_id, **values)
    except PermissionDenied:
        return JsonResponse({"detail": "License not found."}, status=404)
    except ValidationError as exc:
        errors = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return JsonResponse({"errors": errors}, status=400)
    return JsonResponse({"license": serialize_license_record_data(record)})


def _calendar_event_payload(event):
    return {
        "id": event.pk,
        "title": event.title,
        "date": event.event_date.isoformat(),
        "note": event.note,
        "kind": "user",
    }


@require_http_methods(["GET", "POST"])
def api_calendar_events(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    business = Business.objects.filter(pk=business_id, user=request.user).first()
    if business is None:
        return JsonResponse({"detail": "Business not found."}, status=404)
    if request.method == "GET":
        events = UserCalendarEvent.objects.filter(business=business)
        return JsonResponse({"events": [_calendar_event_payload(item) for item in events]})
    payload, error = _body(request)
    if error:
        return error
    parsed, validation_error = _validate_calendar_fields(payload)
    if validation_error:
        return validation_error
    event = UserCalendarEvent.objects.create(business=business, created_by=request.user, **parsed)
    return JsonResponse({"event": _calendar_event_payload(event)}, status=201)


@require_http_methods(["PATCH", "DELETE"])
def api_calendar_event_detail(request, business_id, event_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    event = UserCalendarEvent.objects.filter(
        pk=event_id, business_id=business_id, business__user=request.user,
    ).first()
    if event is None:
        return JsonResponse({"detail": "Calendar event not found."}, status=404)
    if request.method == "DELETE":
        event.delete()
        return JsonResponse({}, status=200)
    payload, error = _body(request)
    if error:
        return error
    parsed, validation_error = _validate_calendar_fields(payload, partial=True)
    if validation_error:
        return validation_error
    for field, value in parsed.items():
        setattr(event, field, value)
    event.full_clean()
    event.save()
    return JsonResponse({"event": _calendar_event_payload(event)})


def _validate_calendar_fields(payload, *, partial=False):
    allowed = {"title", "date", "note"}
    if set(payload) - allowed:
        return None, JsonResponse({"detail": "Unknown fields in request."}, status=400)
    if not partial and not {"title", "date"}.issubset(payload):
        return None, JsonResponse({"errors": {"title": ["Title and date are required."]}}, status=400)
    parsed = {}
    if "title" in payload:
        title = payload["title"]
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 60:
            return None, JsonResponse({"errors": {"title": ["Enter a title of 1 to 60 characters."]}}, status=400)
        parsed["title"] = title.strip()
    if "date" in payload:
        value = payload["date"]
        try:
            event_date = date.fromisoformat(value) if isinstance(value, str) else None
        except ValueError:
            event_date = None
        if event_date is None or event_date.isoformat() != value:
            return None, JsonResponse({"errors": {"date": ["Use a date in YYYY-MM-DD format."]}}, status=400)
        parsed["event_date"] = event_date
    if "note" in payload:
        note = payload["note"]
        if not isinstance(note, str) or len(note) > 140:
            return None, JsonResponse({"errors": {"note": ["Enter a note of at most 140 characters."]}}, status=400)
        parsed["note"] = note
    if partial and not parsed:
        return None, JsonResponse({"detail": "Provide at least one field to update."}, status=400)
    return parsed, None


def _serialize_pathway(pathway):
    version = pathway.current_version
    profile = pathway.business_profile
    activity = profile.activity
    location = profile.location
    steps = list(
        version.steps.select_related("service__authority").order_by("order", "id")
    )
    step_by_service = {step.service_id: step for step in steps}
    dependencies = ServiceDependency.objects.filter(
        service_id__in=step_by_service,
    ).select_related("prerequisite")
    prereqs_by_service = {}
    for dependency in dependencies:
        prereqs_by_service.setdefault(dependency.service_id, []).append(dependency.prerequisite_id)

    serialized_steps = []
    for step in steps:
        service = step.service
        authority = service.authority
        prerequisites = [
            step_by_service[service_id].pk
            for service_id in prereqs_by_service.get(service.pk, [])
            if service_id in step_by_service
        ]
        missing_prerequisites = [
            dependency.prerequisite.code
            for dependency in dependencies
            if dependency.service_id == service.pk and dependency.prerequisite_id not in step_by_service
        ]
        requirement = {
            "REQUIRED": "mandatory",
            "OPTIONAL": "optional",
            "CONDITIONAL": "conditional",
            "UNDECIDED": "unknown",
        }.get(step.mandatory_status, "unknown")
        progress_state = {
            PathwayStep.Status.IN_PROGRESS: "in_progress",
            PathwayStep.Status.COMPLETED: "completed",
        }.get(step.status, "not_started")
        warnings = list(step.warnings or [])
        warnings.extend(f"Unresolved prerequisite: {code}" for code in missing_prerequisites)
        service_url = step.official_url_snapshot or service.official_url
        serialized_steps.append({
            "id": step.pk,
            "order": step.order,
            "service_code": step.service_code_snapshot,
            "service": {
                "code": service.code,
                "name": {"ar": step.service_name_ar_snapshot, "en": step.service_name_en_snapshot},
                "shortName": {"ar": step.service_name_ar_snapshot, "en": step.service_name_en_snapshot},
                "description": {"ar": service.description_ar, "en": service.description_en},
                "documents": [],
                "instructions": [],
                "tips": [],
                "processingTime": None,
                "fee": None,
                "completion": {
                    "tracksExpiry": service.expiry_tracking_available,
                    "question": None,
                    "help": None,
                },
                "source": {"isSample": False, "url": service_url},
            },
            "authority": {
                "code": authority.code.lower(),
                "name": {"ar": authority.name_ar, "en": authority.name_en},
                "shortName": {"ar": authority.name_ar, "en": authority.name_en},
                "logoUrl": None,
                "platform": {"name": {"ar": authority.name_ar, "en": authority.name_en}, "url": None},
            },
            "requirement": requirement,
            "mandatory_status": step.mandatory_status,
            "step_type": step.step_type,
            "prerequisites": prerequisites,
            "unresolvedPrerequisites": missing_prerequisites,
            "warnings": warnings,
            "notes": step.notes,
            "progress": {
                "state": progress_state,
                "completedAt": step.completed_at.isoformat() if step.completed_at else None,
            },
        })
    summary = get_pathway_summary(pathway)
    return {
        "id": pathway.pk,
        "businessId": profile.business_id,
        "version": version.version_number,
        "isSample": False,
        "status": pathway.status,
        "business": {
            "id": profile.business_id,
            "name": profile.business.business_name,
            "activity": ({"ar": activity.name_ar, "en": activity.name_en} if activity else {"ar": "", "en": ""}),
            "city": ({"ar": location.city_name_ar, "en": location.city_name_en} if location else {"ar": "", "en": ""}),
        },
        "summary": summary,
        "unknownServices": version.generation_snapshot.get("unknown_services", []),
        "missingDependencies": version.generation_snapshot.get("missing_dependencies", []),
        "steps": serialized_steps,
    }


@require_http_methods(["GET", "POST"])
def api_business_pathway(request, business_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    business = Business.objects.filter(pk=business_id, user=request.user).first()
    if business is None:
        return JsonResponse({"detail": "Business not found."}, status=404)
    profile = BusinessProfile.objects.filter(business=business).select_related(
        "activity", "location", "business"
    ).first()
    if profile is None:
        return JsonResponse({"detail": "Complete the business profile before generating a pathway."}, status=409)
    if request.method == "POST":
        questionnaire = serialize_questionnaire(profile)
        question_by_code = {
            question["code"]: question
            for question in questionnaire["schema"]["questions"]
        }
        incomplete_codes = {
            item["question"] for item in questionnaire["incomplete_catalog"]
        }
        incomplete_required = sorted(
            code for code in incomplete_codes
            if question_by_code.get(code, {}).get("required")
        )
        answers = questionnaire["draft"]["answers"] if questionnaire["draft"] else {}
        missing_required = sorted(
            question["code"]
            for question in question_by_code.values()
            if question["required"]
            and (
                question["code"] not in answers
                or answers[question["code"]] in (None, "", [])
            )
        )
        if incomplete_required or missing_required:
            return JsonResponse(
                {
                    "detail": "Complete all currently visible required questions before generating a pathway.",
                    "missing_required_questions": missing_required,
                    "incomplete_catalog_questions": incomplete_required,
                },
                status=409,
            )
        try:
            version = save_business_pathway(profile, actor=request.user)
        except (PermissionDenied, ValidationError) as exc:
            detail = exc.messages if hasattr(exc, "messages") else str(exc)
            return JsonResponse({"detail": detail}, status=409)
        pathway = Pathway.objects.select_related("business_profile__business", "business_profile__activity", "business_profile__location", "current_version").get(business_profile=profile)
        if pathway.current_version_id != version.pk:
            pathway.current_version = version
        return JsonResponse({"pathway": _serialize_pathway(pathway)}, status=200)
    pathway = Pathway.objects.filter(business_profile=profile).select_related(
        "business_profile__business", "business_profile__activity", "business_profile__location", "current_version"
    ).first()
    if pathway is None or pathway.current_version_id is None:
        return JsonResponse({"detail": "No saved pathway exists for this business."}, status=404)
    return JsonResponse({"pathway": _serialize_pathway(pathway)})


@require_http_methods(["PATCH"])
def api_pathway_step_update(request, business_id, step_id):
    if not request.user.is_authenticated:
        return JsonResponse({"detail": "Authentication required."}, status=401)
    payload, error = _body(request)
    if error:
        return error
    allowed = {"status", "confirmed", "reference_number", "expiry_date"}
    if set(payload) - allowed:
        return JsonResponse({"detail": "Unknown fields in request."}, status=400)
    step = PathwayStep.objects.select_related(
        "service", "version__pathway__business_profile__business", "version__pathway__current_version"
    ).filter(
        pk=step_id,
        version__pathway__business_profile__business_id=business_id,
        version__pathway__business_profile__business__user=request.user,
    ).first()
    if step is None:
        return JsonResponse({"detail": "Pathway step not found."}, status=404)
    new_status = payload.get("status")
    if new_status not in {PathwayStep.Status.IN_PROGRESS, PathwayStep.Status.COMPLETED}:
        return JsonResponse({"errors": {"status": ["Use IN_PROGRESS or COMPLETED."]}}, status=400)
    if new_status == PathwayStep.Status.COMPLETED:
        if payload.get("confirmed") is not True:
            return JsonResponse({"errors": {"confirmed": ["Confirm that you completed the step on the official platform."]}}, status=400)
        reference = payload.get("reference_number")
        if reference is not None and (not isinstance(reference, str) or len(reference) > 120):
            return JsonResponse({"errors": {"reference_number": ["Enter a reference of at most 120 characters."]}}, status=400)
        expiry_value = payload.get("expiry_date")
        expiry = None
        if expiry_value is not None:
            try:
                expiry = date.fromisoformat(expiry_value) if isinstance(expiry_value, str) else None
            except ValueError:
                expiry = None
            if expiry is None or expiry.isoformat() != expiry_value:
                return JsonResponse({"errors": {"expiry_date": ["Use a date in YYYY-MM-DD format."]}}, status=400)
        if step.service.expiry_tracking_available and (expiry is None or expiry <= timezone.localdate()):
            return JsonResponse({"errors": {"expiry_date": ["A future expiry date is required for this service."]}}, status=400)
        dependencies = ServiceDependency.objects.filter(service=step.service).select_related("prerequisite")
        current_steps = {item.service_id: item for item in step.version.steps.all()}
        missing = [
            dependency.prerequisite.code
            for dependency in dependencies
            if dependency.prerequisite_id not in current_steps
            or current_steps[dependency.prerequisite_id].status != PathwayStep.Status.COMPLETED
        ]
        if missing:
            return JsonResponse({"detail": "Complete the listed prerequisites first.", "missing_prerequisites": missing}, status=409)
        try:
            with transaction.atomic():
                updated = update_pathway_step_status(step.pk, new_status, actor=request.user)
                if step.service.expiry_tracking_available:
                    existing_record = step.license_records.select_for_update().first()
                    if existing_record:
                        update_license_record(
                            actor=request.user,
                            license_record_id=existing_record.pk,
                            identifier=reference or "",
                            expiry_date=expiry,
                        )
                    else:
                        create_license_record(
                            actor=request.user,
                            business_id=business_id,
                            license_type=step.service_name_en_snapshot,
                            identifier=reference or "",
                            expiry_date=expiry,
                            government_service_id=step.service_id,
                            pathway_step_id=step.pk,
                        )
        except (PermissionDenied, ValidationError) as exc:
            errors = exc.message_dict if hasattr(exc, "message_dict") else (exc.messages if hasattr(exc, "messages") else [str(exc)])
            return JsonResponse({"errors": errors}, status=400)
        return JsonResponse({"step_id": updated.pk, "status": updated.status})

    dependencies = ServiceDependency.objects.filter(service=step.service).select_related("prerequisite")
    current_steps = {item.service_id: item for item in step.version.steps.all()}
    missing = [
        dependency.prerequisite.code
        for dependency in dependencies
        if dependency.prerequisite_id not in current_steps
        or current_steps[dependency.prerequisite_id].status != PathwayStep.Status.COMPLETED
    ]
    if missing:
        return JsonResponse({"detail": "Complete the listed prerequisites first.", "missing_prerequisites": missing}, status=409)
    try:
        updated = update_pathway_step_status(step.pk, new_status, actor=request.user)
    except (PermissionDenied, ValidationError) as exc:
        errors = exc.messages if hasattr(exc, "messages") else [str(exc)]
        return JsonResponse({"errors": errors}, status=400)
    return JsonResponse({"step_id": updated.pk, "status": updated.status})
