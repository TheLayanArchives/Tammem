"""API serialization and persistence helpers for the live questionnaire."""

from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from core.models import Activity, BusinessAnswer, Location, Question, QuestionOption
from core.Services.questionnaire import get_question_visibility_results


SCOPE_SECTIONS = {
    "GENERAL": {
        "id": "general",
        "title": {"en": "About you", "ar": "\u0639\u0646 \u0645\u0642\u062f\u0645 \u0627\u0644\u0637\u0644\u0628"},
        "subtitle": {"en": "Applicant details", "ar": "\u0628\u064a\u0627\u0646\u0627\u062a \u0645\u0642\u062f\u0645 \u0627\u0644\u0637\u0644\u0628"},
        "description": {"en": "Tell us about the applicant.", "ar": "\u0623\u062e\u0628\u0631\u0646\u0627 \u0639\u0646 \u0645\u0642\u062f\u0645 \u0627\u0644\u0637\u0644\u0628."},
        "icon": "user",
    },
    "PROFILE": {
        "id": "profile",
        "title": {"en": "Your business", "ar": "\u0639\u0646 \u0627\u0644\u0645\u0646\u0634\u0623\u0629"},
        "subtitle": {"en": "Business details", "ar": "\u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u0645\u0646\u0634\u0623\u0629"},
        "description": {"en": "Tell us about the business you plan to establish.", "ar": "\u0623\u062e\u0628\u0631\u0646\u0627 \u0639\u0646 \u0627\u0644\u0645\u0646\u0634\u0623\u0629 \u0627\u0644\u062a\u064a \u062a\u062e\u0637\u0637 \u0644\u062a\u0623\u0633\u064a\u0633\u0647\u0627."},
        "icon": "briefcase",
    },
    "ACTIVITY": {
        "id": "activity",
        "title": {"en": "Your activity", "ar": "\u0639\u0646 \u0627\u0644\u0646\u0634\u0627\u0637"},
        "subtitle": {"en": "Activity details", "ar": "\u062a\u0641\u0627\u0635\u064a\u0644 \u0627\u0644\u0646\u0634\u0627\u0637"},
        "description": {"en": "Questions for your selected activity.", "ar": "\u0623\u0633\u0626\u0644\u0629 \u0645\u062a\u0639\u0644\u0642\u0629 \u0628\u0627\u0644\u0646\u0634\u0627\u0637 \u0627\u0644\u0645\u062d\u062f\u062f."},
        "icon": "store",
    },
}

TYPE_MAP = {
    "BOOLEAN": "boolean",
    "SINGLE": "single",
    "MULTIPLE": "multiple",
    "TEXT": "text",
    "NUMBER": "number",
    "DECIMAL": "number",
    "DATE": "date",
}


def _answer_value(answer):
    if answer.question.question_type == "BOOLEAN":
        if answer.boolean_value is None:
            return None
        return "YES" if answer.boolean_value else "NO"
    if answer.question.question_type == "SINGLE":
        return answer.selected_option.code if answer.selected_option_id else None
    if answer.question.question_type == "MULTIPLE":
        return list(answer.selected_options.values_list("code", flat=True))
    if answer.question.question_type == "NUMBER":
        return answer.integer_value
    if answer.question.question_type == "DECIMAL":
        return str(answer.decimal_value) if answer.decimal_value is not None else None
    if answer.question.question_type == "DATE":
        return answer.date_value.isoformat() if answer.date_value else None
    return answer.text_value


def _serialize_question(question, visibility):
    options = list(
        question.options.filter(is_active=True).values(
            "code", "label_en", "label_ar"
        )
    )
    incomplete = (
        question.question_type in {"SINGLE", "MULTIPLE", "BOOLEAN"}
        and not options
    )
    return {
        "id": question.code,
        "code": question.code,
        "type": TYPE_MAP.get(question.question_type, "text"),
        "label": {"en": question.text_en, "ar": question.text_ar or question.text_en},
        "help": (
            {
                "en": "Answer choices are not configured yet. This question cannot be completed.",
                "ar": "\u0644\u0645 \u062a\u064f\u0639\u062f \u062e\u064a\u0627\u0631\u0627\u062a \u0627\u0644\u0625\u062c\u0627\u0628\u0629 \u0645\u062a\u0627\u062d\u0629 \u0628\u0639\u062f. \u0644\u0627 \u064a\u0645\u0643\u0646 \u0625\u0643\u0645\u0627\u0644 \u0647\u0630\u0627 \u0627\u0644\u0633\u0624\u0627\u0644.",
            }
            if incomplete and question.is_required else (
                {"en": question.help_text_en, "ar": question.help_text_ar or question.help_text_en}
                if question.help_text_en or question.help_text_ar else None
            )
        ),
        "required": question.is_required,
        "inputType": question.input_type,
        "display": "dropdown" if question.question_type == "SINGLE" else None,
        "icon": "info",
        "section": SCOPE_SECTIONS[question.scope]["id"],
        "visibility": visibility,
        "catalogIncomplete": incomplete,
        "options": [
            {
                "value": option["code"],
                "label": {"en": option["label_en"], "ar": option["label_ar"] or option["label_en"]},
            }
            for option in options
        ],
    }


def _questionnaire_state(profile):
    results = get_question_visibility_results(profile)
    visible = [item for item in results if item.state == "VISIBLE"]
    visible_ids = {item.question.pk for item in visible}
    questions = [
        _serialize_question(item.question, item.state)
        for item in visible
    ]
    incomplete = [
        {
            "question": question["code"],
            "reason": "No active answer options are configured.",
        }
        for question in questions
        if question["catalogIncomplete"]
    ]
    unresolved = [
        {
            "question": item.question.code,
            "controlling_questions": [
                Question.objects.get(pk=pk).code
                for pk in item.controlling_question_ids
            ],
            "controlling_profile_fields": list(item.controlling_profile_fields),
            "unresolved_rule_ids": list(item.unresolved_rule_ids),
        }
        for item in results
        if item.state == "UNKNOWN"
    ]
    answers = {
        answer.question.code: _answer_value(answer)
        for answer in (
            BusinessAnswer.objects.filter(
                business_profile=profile, question_id__in=visible_ids
            )
            .select_related("question", "selected_option")
            .prefetch_related("selected_options")
        )
    }
    sections = []
    for scope in ("GENERAL", "PROFILE", "ACTIVITY"):
        section = SCOPE_SECTIONS[scope]
        if any(question["section"] == section["id"] for question in questions):
            sections.append(section)
    schema = {"sections": sections, "questions": questions}
    draft = (
        {
            "answers": answers,
            "sectionId": sections[0]["id"] if sections else None,
        }
        if answers else None
    )
    return {
        "schema": schema,
        "draft": draft,
        "incomplete_catalog": incomplete,
        "unresolved_questions": unresolved,
    }


def serialize_questionnaire(profile):
    return _questionnaire_state(profile)


def _clear_answer_values(answer):
    answer.selected_option = None
    answer.text_value = None
    answer.boolean_value = None
    answer.integer_value = None
    answer.decimal_value = None
    answer.date_value = None


def _parse_value(question, value):
    """Validate a JSON answer and return fields plus selected option IDs."""
    question_type = question.question_type
    fields = {
        "selected_option": None,
        "selected_options": [],
        "text_value": None,
        "boolean_value": None,
        "integer_value": None,
        "decimal_value": None,
        "date_value": None,
    }
    if value is None:
        return fields
    if question_type == "BOOLEAN":
        if isinstance(value, str) and value in {"YES", "yes", "true"}:
            value = True
        elif isinstance(value, str) and value in {"NO", "no", "false"}:
            value = False
        if type(value) is not bool:
            raise ValueError("Enter true or false.")
        fields["boolean_value"] = value
    elif question_type == "SINGLE":
        if not isinstance(value, str):
            raise ValueError("Select one option code.")
        option = QuestionOption.objects.filter(
            question=question, code=value, is_active=True
        ).first()
        if option is None:
            raise ValueError("This question has no matching active option.")
        fields["selected_option"] = option
    elif question_type == "MULTIPLE":
        if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
            raise ValueError("Provide a list of option codes.")
        options = list(QuestionOption.objects.filter(
            question=question, code__in=value, is_active=True
        ))
        if len(options) != len(set(value)):
            raise ValueError("One or more selected options are invalid.")
        fields["selected_options"] = options
    elif question_type == "TEXT":
        if not isinstance(value, str):
            raise ValueError("Enter text.")
        fields["text_value"] = value
    elif question_type == "NUMBER":
        if isinstance(value, bool):
            raise ValueError("Enter a whole number.")
        try:
            parsed = int(value)
        except (TypeError, ValueError):
            raise ValueError("Enter a whole number.") from None
        if str(parsed) != str(value).strip():
            raise ValueError("Enter a whole number.")
        fields["integer_value"] = parsed
    elif question_type == "DECIMAL":
        if isinstance(value, bool):
            raise ValueError("Enter a number.")
        try:
            fields["decimal_value"] = Decimal(str(value))
        except (InvalidOperation, ValueError):
            raise ValueError("Enter a valid number.") from None
    elif question_type == "DATE":
        try:
            parsed = date.fromisoformat(value) if isinstance(value, str) else None
        except ValueError:
            parsed = None
        if parsed is None or parsed.isoformat() != value:
            raise ValueError("Use a date in YYYY-MM-DD format.")
        fields["date_value"] = parsed
    else:
        raise ValueError("This question type is not supported.")
    return fields


@transaction.atomic
def save_questionnaire_answers(profile, submitted_answers):
    if not isinstance(submitted_answers, list):
        raise ValidationError({"answers": "Provide a list of answers."})
    seen = set()
    for item in submitted_answers:
        if not isinstance(item, dict) or set(item) != {"question", "value"}:
            raise ValidationError({"answers": "Each item needs question and value."})
        code = item["question"]
        if not isinstance(code, str) or code in seen:
            raise ValidationError({"answers": "Question codes must be unique strings."})
        seen.add(code)
        question = Question.objects.filter(code=code, is_active=True).first()
        if question is None:
            raise ValidationError({"answers": f"Unknown active question: {code}."})

        visible_now = {
            result.question.pk for result in get_question_visibility_results(profile)
            if result.state == "VISIBLE"
        }
        if question.pk not in visible_now:
            stale_answer = BusinessAnswer.objects.filter(
                business_profile=profile,
                question=question,
            ).exists()
            if stale_answer:
                continue
            raise ValidationError({
                code: "This question is not currently visible for the business."
            })
        try:
            parsed = _parse_value(question, item["value"])
        except ValueError as exc:
            raise ValidationError({code: str(exc)}) from None

        answer, _ = BusinessAnswer.objects.get_or_create(
            business_profile=profile,
            question=question,
        )
        _clear_answer_values(answer)
        answer.selected_option = parsed["selected_option"]
        answer.text_value = parsed["text_value"]
        answer.boolean_value = parsed["boolean_value"]
        answer.integer_value = parsed["integer_value"]
        answer.decimal_value = parsed["decimal_value"]
        answer.date_value = parsed["date_value"]
        answer.save()
        answer.selected_options.set(parsed["selected_options"])
        if code == "Q001":
            profile.applicant_type = (
                parsed["selected_option"].code
                if parsed["selected_option"] else ""
            )
            profile.save(update_fields=["applicant_type", "updated_at"])
        elif code == "Q008":
            profile.business_structure = (
                parsed["selected_option"].code
                if parsed["selected_option"] else ""
            )
            profile.save(update_fields=["business_structure", "updated_at"])
        elif code == "Q019":
            activity = (
                Activity.objects.filter(
                    code=parsed["selected_option"].code,
                    is_active=True,
                ).first()
                if parsed["selected_option"] else None
            )
            if parsed["selected_option"] and activity is None:
                raise ValidationError({code: "The selected activity is not configured."})
            profile.activity = activity
            profile.save(update_fields=["activity", "updated_at"])
        elif code == "Q036":
            try:
                location_id = int(parsed["selected_option"].value) if parsed["selected_option"] else None
            except (TypeError, ValueError):
                raise ValidationError({code: "The selected location is not configured."}) from None
            profile.location = (
                Location.objects.filter(pk=location_id).first()
                if location_id is not None else None
            )
            if location_id is not None and profile.location is None:
                raise ValidationError({code: "The selected location is not configured."})
            profile.save(update_fields=["location", "updated_at"])
        elif code == "Q031":
            profile.has_ecommerce = parsed["boolean_value"]
            profile.save(update_fields=["has_ecommerce", "updated_at"])
        elif code == "Q048":
            count = parsed["integer_value"]
            profile.has_employees = None if count is None else count > 0
            profile.save(update_fields=["has_employees", "updated_at"])
    hidden_ids = [
        item.question.pk
        for item in get_question_visibility_results(profile)
        if item.state == "HIDDEN"
    ]
    if hidden_ids:
        BusinessAnswer.objects.filter(
            business_profile=profile,
            question_id__in=hidden_ids,
        ).delete()
    return _questionnaire_state(profile)
