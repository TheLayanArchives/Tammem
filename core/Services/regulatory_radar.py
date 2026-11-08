"""Industry-neutral regulatory applicability and owner-facing Radar feed."""

import unicodedata

from django.core.exceptions import PermissionDenied
from django.db.models import F
from django.utils import timezone

from core.models import (
    Business,
    BusinessProfile,
    RegulatoryApplicabilityCondition,
    RegulatoryApplicabilityRule,
    RegulatorySourceCheck,
    RegulatoryUpdate,
    RegulatoryUpdateRevision,
)


MATCH = "MATCH"
NO_MATCH = "NO_MATCH"
UNKNOWN = "UNKNOWN"


def normalize_value(value):
    """Normalize configured codes and free-text location labels consistently."""
    if value is None:
        return ""
    normalized = unicodedata.normalize("NFKC", str(value))
    return " ".join(normalized.split()).casefold()


def _profile_for_business(business):
    return (
        BusinessProfile.objects
        .select_related("activity__industry", "location")
        .prefetch_related(
            "answers__selected_option",
            "answers__selected_options",
        )
        .filter(business=business)
        .first()
    )


def _answer_values(answer):
    values = set()
    if answer.selected_option_id:
        values.update((answer.selected_option.code, answer.selected_option.value))
    for option in answer.selected_options.all():
        values.update((option.code, option.value))
    for field in ("text_value", "boolean_value", "integer_value", "decimal_value", "date_value"):
        value = getattr(answer, field)
        if value is not None and value != "":
            values.add(value.isoformat() if hasattr(value, "isoformat") else str(value))
    return {normalize_value(value) for value in values if normalize_value(value)}


def _condition_values(condition, profile):
    if profile is None:
        return None
    dimension = condition.dimension
    if dimension == RegulatoryApplicabilityCondition.Dimension.INDUSTRY:
        if not profile.activity_id or not profile.activity.industry_id:
            return None
        return {normalize_value(profile.activity.industry.code)}
    if dimension == RegulatoryApplicabilityCondition.Dimension.ACTIVITY:
        if not profile.activity_id:
            return None
        return {normalize_value(profile.activity.code)}
    if dimension == RegulatoryApplicabilityCondition.Dimension.BUSINESS_STRUCTURE:
        value = profile.business_structure
    elif dimension == RegulatoryApplicabilityCondition.Dimension.COMPANY_FORM:
        value = profile.company_form
    elif dimension == RegulatoryApplicabilityCondition.Dimension.REGION:
        if not profile.location_id:
            return None
        return {
            normalize_value(profile.location.region_name_en),
            normalize_value(profile.location.region_name_ar),
        } - {""}
    elif dimension == RegulatoryApplicabilityCondition.Dimension.CITY:
        if not profile.location_id:
            return None
        return {str(profile.location_id)}
    elif dimension == RegulatoryApplicabilityCondition.Dimension.MUNICIPALITY:
        if not profile.location_id:
            return None
        value = profile.location.municipality_code
    elif dimension == RegulatoryApplicabilityCondition.Dimension.QUESTION_ANSWER:
        answer = next(
            (item for item in profile.answers.all() if item.question_id == condition.question_id),
            None,
        )
        return _answer_values(answer) if answer is not None else None
    else:
        return None
    normalized = normalize_value(value)
    return {normalized} if normalized else None


def evaluate_condition(condition, profile):
    """Return three-valued state and a reason key for one configured condition."""
    observed = _condition_values(condition, profile)
    if not observed:
        return UNKNOWN, "MISSING_INFORMATION"
    unknown_values = {
        normalize_value(value) for value in condition.unknown_values
    }
    if observed & unknown_values:
        return UNKNOWN, "UNCERTAIN_INFORMATION"

    if condition.dimension == RegulatoryApplicabilityCondition.Dimension.INDUSTRY:
        expected = normalize_value(condition.industry.code)
    elif condition.dimension == RegulatoryApplicabilityCondition.Dimension.ACTIVITY:
        expected = normalize_value(condition.activity.code)
    elif condition.dimension == RegulatoryApplicabilityCondition.Dimension.CITY:
        expected = str(condition.location_id)
    elif condition.dimension == RegulatoryApplicabilityCondition.Dimension.QUESTION_ANSWER:
        expected = normalize_value(condition.expected_value)
    else:
        expected = normalize_value(condition.expected_value)

    matches = expected in observed
    if condition.operator == RegulatoryApplicabilityCondition.Operator.NOT_EQUALS:
        matches = not matches
    return (MATCH if matches else NO_MATCH), "MATCHED" if matches else "NOT_MATCHED"


def _condition_explanation(condition, state, reason, language):
    if state == MATCH and (condition.explanation_en or condition.explanation_ar):
        localized = condition.explanation_ar if language == "ar" else condition.explanation_en
        if localized:
            return localized

    labels = {
        "INDUSTRY": ("industry", "القطاع"),
        "ACTIVITY": ("business activity", "النشاط التجاري"),
        "BUSINESS_STRUCTURE": ("business structure", "الكيان القانوني"),
        "COMPANY_FORM": ("company form", "الشكل النظامي للشركة"),
        "REGION": ("region", "المنطقة"),
        "CITY": ("city", "المدينة"),
        "MUNICIPALITY": ("municipality", "البلدية"),
        "QUESTION_ANSWER": ("questionnaire answer", "إجابة الاستبيان"),
    }
    english, arabic = labels[condition.dimension]
    if condition.dimension == "INDUSTRY" and condition.industry_id:
        english, arabic = condition.industry.name_en, condition.industry.name_ar
    elif condition.dimension == "ACTIVITY" and condition.activity_id:
        english, arabic = condition.activity.name_en, condition.activity.name_ar
    elif condition.dimension == "CITY" and condition.location_id:
        english, arabic = condition.location.city_name_en, condition.location.city_name_ar
    elif condition.dimension == "QUESTION_ANSWER" and condition.question_id:
        english, arabic = condition.question.text_en, condition.question.text_ar

    if reason == "MISSING_INFORMATION":
        return (
            f"We need your {english} information to determine whether this update applies."
            if language == "en"
            else f"نحتاج إلى معلومات {arabic} لتحديد مدى انطباق هذا التحديث."
        )
    if reason == "UNCERTAIN_INFORMATION":
        return (
            f"Your {english} information is marked unknown or uncertain."
            if language == "en"
            else f"معلومات {arabic} لديك محددة على أنها غير معروفة أو غير مؤكدة."
        )
    if state == MATCH:
        return (
            f"This update matches your {english} information."
            if language == "en"
            else f"ينطبق هذا التحديث بناءً على معلومات {arabic} لديك."
        )
    return (
        f"Your {english} information does not match this condition."
        if language == "en"
        else f"معلومات {arabic} لديك لا تطابق هذا الشرط."
    )


def _evaluate_rule(rule, profile, language):
    conditions = list(rule.conditions.all())
    results = [
        (condition, *evaluate_condition(condition, profile))
        for condition in conditions
    ]
    states = [state for _, state, _ in results]
    if rule.logic == RegulatoryApplicabilityRule.Logic.ALL:
        if NO_MATCH in states:
            state = NO_MATCH
            relevant = [(c, s, r) for c, s, r in results if s == NO_MATCH]
        elif UNKNOWN in states:
            state = UNKNOWN
            relevant = [(c, s, r) for c, s, r in results if s == UNKNOWN]
        else:
            state = MATCH
            relevant = results
    else:
        if MATCH in states:
            state = MATCH
            relevant = [(c, s, r) for c, s, r in results if s == MATCH]
        elif UNKNOWN in states:
            state = UNKNOWN
            relevant = [(c, s, r) for c, s, r in results if s == UNKNOWN]
        else:
            state = NO_MATCH
            relevant = results
    explanations = [
        {
            "state": condition_state,
            "reason": reason,
            "text": _condition_explanation(condition, condition_state, reason, language),
        }
        for condition, condition_state, reason in relevant
    ]
    return state, explanations


def evaluate_revision_applicability(revision, profile, language="en"):
    if revision.scope == RegulatoryUpdate.Scope.ALL_BUSINESSES:
        return "APPLIES", [
            "This update is configured to apply to all businesses."
            if language == "en"
            else "تم إعداد هذا التحديث لينطبق على جميع المنشآت."
        ]

    rules = list(
        revision.applicability_rules
        .prefetch_related(
            "conditions__industry",
            "conditions__activity",
            "conditions__location",
            "conditions__question",
        )
        .all()
    )
    evaluated = [_evaluate_rule(rule, profile, language) for rule in rules]
    if any(state == MATCH for state, _ in evaluated):
        state = "APPLIES"
        explanations = [
            text
            for rule_state, rule_explanations in evaluated
            if rule_state == MATCH
            for text in [item["text"] for item in rule_explanations]
        ]
    elif any(state == UNKNOWN for state, _ in evaluated):
        state = "NEEDS_CLARIFICATION"
        explanations = [
            item["text"]
            for rule_state, rule_explanations in evaluated
            if rule_state == UNKNOWN
            for item in rule_explanations
        ]
    else:
        state = "NOT_APPLICABLE"
        explanations = [
            item["text"]
            for _, rule_explanations in evaluated
            for item in rule_explanations
        ]
    return state, explanations


def _current_review_status(revision, today, latest_check=None):
    if latest_check is None:
        latest_check = revision.source_checks.first()
    if latest_check is None:
        return "NOT_REVIEWED"
    if (
        revision.review_due_on
        and revision.review_due_on < today
        and latest_check.checked_at.date() <= revision.review_due_on
    ):
        return "REVIEW_DUE"
    return latest_check.result


def get_business_regulatory_radar(*, actor, business_id, today=None, language="en"):
    business = Business.objects.filter(pk=business_id, user=actor).first()
    if business is None:
        raise PermissionDenied("You cannot access this business.")
    today = today or timezone.localdate()
    profile = _profile_for_business(business)
    revisions = (
        RegulatoryUpdateRevision.objects
        .filter(
            update__publication_status=RegulatoryUpdate.PublicationStatus.PUBLISHED,
            status=RegulatoryUpdateRevision.Status.PUBLISHED,
            update__current_published_revision_id=F("pk"),
        )
        .select_related("update", "authority")
        .prefetch_related("source_checks", "applicability_rules__conditions")
        .order_by("effective_from", "update__reference_code")
    )
    results = []
    for revision in revisions:
        if revision.effective_until and revision.effective_until < today:
            continue
        effective_status = "UPCOMING" if revision.effective_from > today else "ACTIVE"
        applicability_status, explanations = evaluate_revision_applicability(
            revision,
            profile,
            language,
        )
        if applicability_status == "NOT_APPLICABLE":
            continue
        source_checks = list(revision.source_checks.all())
        latest_check = source_checks[0] if source_checks else None
        latest_verified_check = next(
            (
                check for check in source_checks
                if check.result == RegulatorySourceCheck.Result.VERIFIED
            ),
            None,
        )
        review_status = _current_review_status(revision, today, latest_check)
        results.append({
            "id": revision.update_id,
            "reference_code": revision.update.reference_code,
            "revision": revision.revision_number,
            "publication_status": revision.update.publication_status,
            "effective_status": effective_status,
            "applicability_status": applicability_status,
            "scope": revision.scope,
            "jurisdiction": revision.jurisdiction,
            "title": revision.title_ar if language == "ar" else revision.title_en,
            "summary": revision.summary_ar if language == "ar" else revision.summary_en,
            "authority": {
                "name": revision.authority.name_ar if language == "ar" else revision.authority.name_en,
            },
            "source": {
                "url": revision.source_url,
                "reference": revision.source_reference,
                "review_status": review_status,
                "last_checked_at": latest_check.checked_at.isoformat() if latest_check else None,
                "last_verified_at": (
                    latest_verified_check.checked_at.isoformat()
                    if latest_verified_check
                    else None
                ),
            },
            "publication_date": revision.publication_date.isoformat() if revision.publication_date else None,
            "published_at": revision.published_at.isoformat() if revision.published_at else None,
            "effective_from": revision.effective_from.isoformat(),
            "effective_until": revision.effective_until.isoformat() if revision.effective_until else None,
            "review_due_on": revision.review_due_on.isoformat() if revision.review_due_on else None,
            "uncertainty_label": (
                RegulatoryUpdateRevision.UncertaintyLabel.UNCERTAIN
                if review_status != RegulatorySourceCheck.Result.VERIFIED
                else revision.uncertainty_label
            ),
            "explanations": explanations,
        })
    return {"as_of": today.isoformat(), "business_id": business.pk, "updates": results}
