"""Read-only, owner-scoped detection of supported TAMMEM information gaps."""

import re
import unicodedata

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db.models import Prefetch
from django.utils import timezone

from core.models import (
    Business,
    BusinessProfile,
    BusinessAnswer,
    Pathway,
    QuestionOption,
)
from core.Services.questionnaire import (
    HIDDEN,
    UNKNOWN,
    VISIBLE,
    get_question_visibility_results,
)
from core.Services.regulatory_radar import get_business_regulatory_radar


DEFAULT_UNKNOWN_ANSWER_MARKERS = (
    "UNKNOWN",
    "NOT_SURE",
    "UNSURE",
    "DONT_KNOW",
    "I_DONT_KNOW",
)


PROFILE_FIELD_LABELS = {
    "applicant_type": ("Applicant type", "نوع مقدم الطلب"),
    "business_structure": ("Business structure", "هيكل المنشأة"),
    "operating_model": ("Operating model", "نموذج التشغيل"),
    "activity": ("Business activity", "النشاط التجاري"),
}


def _normalized_marker(value):
    if value is None:
        return ""
    value = unicodedata.normalize("NFKC", str(value)).strip().upper()
    return re.sub(r"[\s-]+", "_", value)


def _unknown_markers():
    configured = getattr(
        settings,
        "MISSING_INFO_UNKNOWN_ANSWER_MARKERS",
        DEFAULT_UNKNOWN_ANSWER_MARKERS,
    )
    if not isinstance(configured, (list, tuple, set)):
        configured = DEFAULT_UNKNOWN_ANSWER_MARKERS
    return {_normalized_marker(value) for value in configured if _normalized_marker(value)}


def _requiredness(question):
    """Return REQUIRED, OPTIONAL, or AMBIGUOUS without inferring conditions."""
    mode = question.required_mode
    required_flag = question.is_required
    if mode == "YES":
        return "REQUIRED" if required_flag is True else "AMBIGUOUS"
    if mode == "NO":
        return "OPTIONAL" if required_flag is False else "AMBIGUOUS"
    if mode in {"CONDITIONAL", "DERIVED_CONDITIONAL", None, ""}:
        if required_flag is True and mode in {None, ""}:
            return "REQUIRED"
        if mode in {"CONDITIONAL", "DERIVED_CONDITIONAL"} or required_flag is False:
            return "AMBIGUOUS"
    return "AMBIGUOUS"


def _populated_answer_fields(answer):
    fields = []
    if answer.selected_option_id:
        fields.append("selected_option")
    selected_options = list(answer.selected_options.all())
    if selected_options:
        fields.append("selected_options")
    for field in (
        "boolean_value", "text_value", "integer_value", "decimal_value", "date_value",
    ):
        value = getattr(answer, field)
        if value is not None and (not isinstance(value, str) or value.strip()):
            fields.append(field)
    return fields, selected_options


def _invalid_answer(question, answer, selected_options):
    if (
        answer.selected_option_id
        and answer.selected_option.question_id != question.pk
    ):
        return True
    if any(option.question_id != question.pk for option in selected_options):
        return True

    populated, _ = _populated_answer_fields(answer)
    expected = {
        "BOOLEAN": {"boolean_value"},
        "SINGLE": {"selected_option"},
        "MULTIPLE": {"selected_options"},
        "TEXT": {"text_value"},
        "NUMBER": {"integer_value"},
        "DECIMAL": {"decimal_value"},
        "DATE": {"date_value"},
    }.get(question.question_type)
    if expected is None:
        return False
    return any(field not in expected for field in populated)


def _answer_is_empty(question, populated):
    expected = {
        "BOOLEAN": "boolean_value",
        "SINGLE": "selected_option",
        "MULTIPLE": "selected_options",
        "TEXT": "text_value",
        "NUMBER": "integer_value",
        "DECIMAL": "decimal_value",
        "DATE": "date_value",
    }.get(question.question_type)
    return expected is not None and expected not in populated


def _answer_contains_unknown_marker(answer, selected_options, markers):
    values = []
    if answer.selected_option_id:
        values.extend((answer.selected_option.code, answer.selected_option.value))
    for option in selected_options:
        values.extend((option.code, option.value))
    if answer.text_value:
        values.append(answer.text_value)
    return any(_normalized_marker(value) in markers for value in values)


def _finding(
    *,
    finding_id,
    category,
    status,
    severity,
    title,
    explanation,
    why_it_matters,
    affected_areas,
    field,
    destination,
    can_resolve,
    uncertainty_labels=(),
    affected_questions=(),
):
    result = {
        "id": finding_id,
        "category": category,
        "status": status,
        "severity": severity,
        "title": title,
        "explanation": explanation,
        "why_it_matters": why_it_matters,
        "affected_areas": list(affected_areas),
        "field": field,
        "destination": destination,
        "can_resolve": can_resolve,
        "uncertainty_labels": list(uncertainty_labels),
    }
    if affected_questions:
        result["affected_questions"] = [
            {"id": item.pk, "code": item.code}
            for item in sorted(affected_questions, key=lambda q: (q.display_order, q.pk))
        ]
    return result


def _questionnaire_findings(profile, business, language):
    visibility_results = get_question_visibility_results(profile)
    visible = [item for item in visibility_results if item.state == VISIBLE]
    answers = {
        answer.question_id: answer
        for answer in (
            BusinessAnswer.objects
            .filter(business_profile=profile)
            .select_related("question", "selected_option")
            .prefetch_related(
                Prefetch(
                    "selected_options",
                    queryset=QuestionOption.objects.only(
                        "id", "question_id", "code", "value", "is_active",
                    ),
                )
            )
        )
    }
    markers = _unknown_markers()
    findings = []
    missing_question_ids = set()
    ambiguous_requiredness = {}
    uncertain_or_invalid_question_ids = set()

    for result in visible:
        question = result.question
        answer = answers.get(question.pk)
        requiredness = _requiredness(question)
        if answer is None:
            populated = []
            selected_options = []
        else:
            populated, selected_options = _populated_answer_fields(answer)
            if _invalid_answer(question, answer, selected_options):
                uncertain_or_invalid_question_ids.add(question.pk)
                findings.append(_finding(
                    finding_id=f"question:{question.code}:INVALID",
                    category="QUESTIONNAIRE",
                    status="INVALID",
                    severity="MEDIUM",
                    title=(question.text_ar or question.code) if language == "ar" else (question.text_en or question.code),
                    explanation=(
                        "تركيب الإجابة المحفوظة لا يتوافق مع نوع السؤال أو خياراته."
                        if language == "ar"
                        else "The saved answer structure does not match this question's type or options."
                    ),
                    why_it_matters=(
                        "يلزم تصحيح الإجابة حتى يتمكن TAMMEM من استخدامها في التخصيص."
                        if language == "ar"
                        else "The answer must be corrected before TAMMEM can use it for personalization."
                    ),
                    affected_areas=("QUESTIONNAIRE", "PERSONALIZATION"),
                    field={"type": "QUESTION", "id": question.pk, "code": question.code},
                    destination={
                        "type": "QUESTIONNAIRE",
                        "business_id": business.pk,
                        "question_id": question.pk,
                        "question_code": question.code,
                    },
                    can_resolve=True,
                ))
                continue
            if _answer_contains_unknown_marker(answer, selected_options, markers):
                uncertain_or_invalid_question_ids.add(question.pk)
                findings.append(_finding(
                    finding_id=f"question:{question.code}:UNCERTAIN",
                    category="QUESTIONNAIRE",
                    status="UNCERTAIN",
                    severity="MEDIUM",
                    title=(question.text_ar or question.code) if language == "ar" else (question.text_en or question.code),
                    explanation=(
                        "الإجابة محددة بقيمة تعني أن المعلومة غير معروفة أو غير مؤكدة."
                        if language == "ar"
                        else "The answer uses a configured value that marks the information as unknown or uncertain."
                    ),
                    why_it_matters=(
                        "قد تؤثر المعلومة غير المؤكدة في تخصيص إرشادات TAMMEM."
                        if language == "ar"
                        else "This uncertain information may affect TAMMEM personalization."
                    ),
                    affected_areas=("QUESTIONNAIRE", "PERSONALIZATION"),
                    field={"type": "QUESTION", "id": question.pk, "code": question.code},
                    destination={
                        "type": "QUESTIONNAIRE",
                        "business_id": business.pk,
                        "question_id": question.pk,
                        "question_code": question.code,
                    },
                    can_resolve=True,
                    uncertainty_labels=("CANONICAL_ANSWER_MARKER",),
                ))
                continue

        if answer is not None and not _answer_is_empty(question, populated):
            continue
        if requiredness == "REQUIRED":
            missing_question_ids.add(question.pk)
            findings.append(_finding(
                finding_id=f"question:{question.code}:MISSING",
                category="QUESTIONNAIRE",
                status="MISSING",
                severity="HIGH",
                title=(question.text_ar or question.code) if language == "ar" else (question.text_en or question.code),
                explanation=(
                    "السؤال ظاهر ومحدد صراحةً على أنه مطلوب، ولا توجد له إجابة محفوظة."
                    if language == "ar"
                    else "This question is visible and explicitly required, but has no saved answer."
                ),
                why_it_matters=(
                    "تُستخدم الإجابة في تخصيص استبيان وإرشادات TAMMEM."
                    if language == "ar"
                    else "The answer supports questionnaire and TAMMEM guidance personalization."
                ),
                affected_areas=("QUESTIONNAIRE", "PERSONALIZATION"),
                field={"type": "QUESTION", "id": question.pk, "code": question.code},
                destination={
                    "type": "QUESTIONNAIRE",
                    "business_id": business.pk,
                    "question_id": question.pk,
                    "question_code": question.code,
                },
                can_resolve=True,
            ))
        elif requiredness == "AMBIGUOUS":
            group = (
                "conditional" if question.required_mode == "CONDITIONAL"
                else "derived" if question.required_mode == "DERIVED_CONDITIONAL"
                else "metadata"
            )
            ambiguous_requiredness.setdefault(group, []).append(question)

    for group, questions in sorted(ambiguous_requiredness.items()):
        labels = {
            "conditional": ("Conditional question requiredness is unclear", "تعذر تحديد ما إذا كانت الأسئلة المشروطة مطلوبة"),
            "derived": ("Derived question requiredness is not defined", "لم يتم تحديد آلية اشتقاق الأسئلة المطلوبة"),
            "metadata": ("Question requiredness metadata conflicts or is incomplete", "بيانات تحديد الأسئلة المطلوبة متعارضة أو غير مكتملة"),
        }
        title_en, title_ar = labels[group]
        findings.append(_finding(
            finding_id=f"questionnaire:requiredness:{group}",
            category="QUESTIONNAIRE_CONFIGURATION",
            status="NOT_EVALUABLE",
            severity="LOW",
            title=title_ar if language == "ar" else title_en,
            explanation=(
                f"يتعذر تحديد المطلوب من {len(questions)} سؤال ظاهر من إعدادات الاستبيان الحالية. لم يتم اعتبارها معلومات ناقصة."
                if language == "ar"
                else f"Requiredness cannot be determined for {len(questions)} visible questions from current questionnaire configuration. They were not treated as missing."
            ),
            why_it_matters=(
                "تحتاج قواعد الاستبيان إلى تعريف أو مراجعة قبل تصنيف هذه الإجابات على أنها مطلوبة."
                if language == "ar"
                else "Questionnaire rules need definition or review before these answers can be classified as required."
            ),
            affected_areas=("QUESTIONNAIRE",),
            field={"type": "QUESTION_SET", "id": group},
            destination={"type": "QUESTIONNAIRE_CONFIGURATION"},
            can_resolve=False,
            uncertainty_labels=("REQUIREDNESS_UNDEFINED",),
            affected_questions=questions,
        ))

    visibility_groups = {}
    for result in visibility_results:
        if result.state != UNKNOWN:
            continue
        question = result.question
        if _requiredness(question) == "OPTIONAL":
            continue
        if any(
            controller_id in missing_question_ids
            or controller_id in uncertain_or_invalid_question_ids
            for controller_id in result.controlling_question_ids
        ):
            continue
        controllers = []
        controllers.extend(("question", pk) for pk in result.controlling_question_ids)
        controllers.extend(("profile", field) for field in result.controlling_profile_fields)
        if not controllers:
            controllers.append(("rules", "unresolved"))
        for kind, key in controllers:
            visibility_groups.setdefault((kind, key), []).append(result.question)

    for (kind, key), questions in sorted(visibility_groups.items(), key=lambda item: (item[0][0], str(item[0][1]))):
        questions = list({question.pk: question for question in questions}.values())
        if kind == "question":
            controller = next((item.question for item in visibility_results if item.question.pk == key), None)
            field = {"type": "QUESTION", "id": key, "code": controller.code if controller else None}
            destination = {
                "type": "QUESTIONNAIRE",
                "business_id": business.pk,
                "question_id": key,
                "question_code": controller.code if controller else None,
            }
            title_en, title_ar = "Question visibility needs clarification", "يلزم توضيح ظهور بعض الأسئلة"
            explanation_en = f"Visibility cannot be evaluated for {len(questions)} dependent questions until the controlling answer is available."
            explanation_ar = f"يتعذر تحديد ظهور {len(questions)} من الأسئلة التابعة قبل توفر إجابة السؤال المتحكم."
            can_resolve = True
            group_id = f"questionnaire:visibility:question:{key}"
        elif kind == "profile":
            title_en, title_ar = "Business activity is needed to evaluate questionnaire scope", "يلزم تحديد النشاط لتقييم نطاق الاستبيان"
            explanation_en = f"Visibility cannot be determined for {len(questions)} activity-scoped or activity-dependent questions. They were not treated as missing."
            explanation_ar = f"يتعذر تحديد ظهور {len(questions)} من الأسئلة المرتبطة بالنشاط. لم يتم اعتبارها معلومات ناقصة."
            field = {"type": "BUSINESS_PROFILE_FIELD", "id": key, "name": key}
            destination = {"type": "BUSINESS_PROFILE", "business_id": business.pk, "field": key}
            can_resolve = True
            group_id = f"profile:{key}:questionnaire-visibility"
        else:
            title_en, title_ar = "Some questionnaire visibility rules cannot be evaluated", "يتعذر تقييم بعض قواعد ظهور الاستبيان"
            explanation_en = f"Visibility is unresolved for {len(questions)} potentially relevant questions because rule information is incomplete or unsupported."
            explanation_ar = f"لم يتم حسم ظهور {len(questions)} من الأسئلة المحتملة بسبب نقص أو عدم دعم بعض قواعد الاستبيان."
            field = {"type": "QUESTIONNAIRE_RULES", "id": "unresolved"}
            destination = {"type": "QUESTIONNAIRE"}
            can_resolve = False
            group_id = "questionnaire:visibility:unresolved-rules"
        findings.append(_finding(
            finding_id=group_id,
            category="QUESTIONNAIRE_VISIBILITY",
            status="NOT_EVALUABLE",
            severity="LOW",
            title=title_ar if language == "ar" else title_en,
            explanation=explanation_ar if language == "ar" else explanation_en,
            why_it_matters=(
                "يلزم توفر هذه المعلومات أو مراجعة القاعدة لتحديد الأسئلة التي تنطبق."
                if language == "ar"
                else "This information or a rule review is needed to determine which questions apply."
            ),
            affected_areas=("QUESTIONNAIRE", "PERSONALIZATION"),
            field=field,
            destination=destination,
            can_resolve=can_resolve,
            uncertainty_labels=("VISIBILITY_UNKNOWN",),
            affected_questions=questions,
        ))
    return findings


def _profile_findings(profile, business, language):
    if profile is None:
        return [_finding(
            finding_id="profile:business-profile:MISSING",
            category="BUSINESS_PROFILE",
            status="MISSING",
            severity="HIGH",
            title="أكمل ملف المنشأة" if language == "ar" else "Complete the business profile",
            explanation="لا يوجد ملف معلومات محفوظ لهذه المنشأة." if language == "ar" else "No business profile is saved for this business.",
            why_it_matters="يحتاج TAMMEM إلى ملف المنشأة لتخصيص الاستبيان والإرشادات." if language == "ar" else "TAMMEM uses the business profile to personalize the questionnaire and guidance.",
            affected_areas=("PROFILE_COMPLETENESS", "PERSONALIZATION"),
            field={"type": "BUSINESS_PROFILE", "id": None},
            destination={"type": "BUSINESS_PROFILE", "business_id": business.pk},
            can_resolve=True,
        )]

    findings = []
    for model_field in profile._meta.fields:
        if (
            model_field.get_internal_type() != "CharField"
            or model_field.null
            or model_field.blank
            or model_field.name == "business"
        ):
            continue
        value = getattr(profile, model_field.name)
        if value is not None and str(value).strip():
            continue
        label_en, label_ar = PROFILE_FIELD_LABELS.get(
            model_field.name,
            (model_field.verbose_name.title(), model_field.verbose_name.title()),
        )
        findings.append(_finding(
            finding_id=f"profile:{model_field.name}:MISSING",
            category="BUSINESS_PROFILE",
            status="MISSING",
            severity="MEDIUM",
            title=f"Provide {label_en.lower()}" if language == "en" else f"أدخل {label_ar}",
            explanation=f"The required profile field {label_en.lower()} is empty." if language == "en" else f"حقل {label_ar} المطلوب في ملف المنشأة فارغ.",
            why_it_matters="This profile field supports TAMMEM personalization." if language == "en" else "يدعم هذا الحقل تخصيص إرشادات TAMMEM.",
            affected_areas=("PROFILE_COMPLETENESS", "PERSONALIZATION"),
            field={"type": "BUSINESS_PROFILE_FIELD", "id": model_field.name, "name": model_field.name},
            destination={"type": "BUSINESS_PROFILE", "business_id": business.pk, "field": model_field.name},
            can_resolve=True,
        ))
    return findings


def _radar_findings(*, actor, business, today, language):
    radar = get_business_regulatory_radar(
        actor=actor,
        business_id=business.pk,
        today=today,
        language=language,
    )
    findings = []
    for update in radar.get("updates", []):
        if update.get("applicability_status") != "NEEDS_CLARIFICATION":
            continue
        update_id = update.get("id")
        revision = update.get("revision")
        explanations = update.get("explanations") or []
        findings.append(_finding(
            finding_id=f"radar:{update_id}:r{revision}:UNCERTAIN",
            category="REGULATORY_PERSONALIZATION",
            status="UNCERTAIN",
            severity="LOW",
            title=update.get("title") or ("توضيح انطباق التحديث التنظيمي" if language == "ar" else "Clarify regulatory update applicability"),
            explanation=" ".join(str(item) for item in explanations) or (
                "تعذر تحديد مدى انطباق هذا التحديث من المعلومات المتاحة."
                if language == "ar"
                else "Applicability of this update could not be determined from available information."
            ),
            why_it_matters="يؤثر ذلك في تخصيص عرض التحديث التنظيمي، ولا يثبت وجود مخالفة." if language == "ar" else "This affects regulatory update personalization and does not establish noncompliance.",
            affected_areas=("REGULATORY_PERSONALIZATION",),
            field={"type": "REGULATORY_UPDATE", "id": update_id, "revision": revision},
            destination={"type": "REGULATORY_RADAR", "business_id": business.pk, "regulatory_update_id": update_id, "revision": revision},
            can_resolve=False,
            uncertainty_labels=(update.get("uncertainty_label") or "APPLICABILITY_UNCERTAIN",),
        ))
    return findings


def _pathway_findings(profile, business, language):
    if profile is None:
        return []
    pathway = (
        Pathway.objects
        .select_related("current_version")
        .filter(business_profile=profile)
        .first()
    )
    version = pathway.current_version if pathway else None
    # The FK alone does not enforce that this version belongs to this pathway.
    # Ignore a malformed cross-pathway pointer instead of treating another
    # business's saved snapshot as this business's evidence.
    if version is not None and version.pathway_id != pathway.pk:
        return []
    snapshot = version.generation_snapshot if version else None
    if not isinstance(snapshot, dict):
        return []

    findings = []
    unknown_services = snapshot.get("unknown_services")
    unknown_services = sorted({str(code) for code in unknown_services if code}) if isinstance(unknown_services, list) else []
    if unknown_services:
        findings.append(_finding(
            finding_id=f"pathway:v{version.version_number}:unknown-service-eligibility",
            category="PATHWAY_CONFIDENCE",
            status="UNCERTAIN",
            severity="LOW",
            title="يلزم توضيح موثوقية المسار" if language == "ar" else "Pathway eligibility needs clarification",
            explanation=(
                "يسجل الإصدار الحالي خدمات لم يتمكن TAMMEM من تحديد انطباقها. لا يحدد ملخص المسار المعلومات التي سببت ذلك."
                if language == "ar"
                else "The current saved version lists services whose eligibility TAMMEM could not determine. The snapshot does not identify the information that caused this."
            ),
            why_it_matters="قد تكون بعض عناصر المسار غير مكتملة التخصيص." if language == "ar" else "Some pathway personalization may be incomplete.",
            affected_areas=("PATHWAY_CONFIDENCE", "PERSONALIZATION"),
            field={"type": "PATHWAY_VERSION", "id": version.pk, "version": version.version_number},
            destination={"type": "PATHWAY", "business_id": business.pk, "pathway_version": version.version_number},
            can_resolve=False,
            uncertainty_labels=("SAVED_UNKNOWN_SERVICE_ELIGIBILITY",),
        ))

    dependencies = snapshot.get("missing_dependencies")
    has_unresolved = snapshot.get("has_unresolved_dependencies")
    if has_unresolved is True or (isinstance(dependencies, list) and dependencies):
        findings.append(_finding(
            finding_id=f"pathway:v{version.version_number}:dependency-snapshot-incomplete",
            category="PATHWAY_CONFIDENCE",
            status="NOT_EVALUABLE",
            severity="LOW",
            title="تعذر تقييم اكتمال بيانات المسار" if language == "ar" else "Pathway dependency data needs review",
            explanation=(
                "يسجل الإصدار المحفوظ اعتمادًا غير محسوم. لا يحدد ذلك معلومات ناقصة من صاحب المنشأة."
                if language == "ar"
                else "The saved version records an unresolved dependency. This does not identify missing information from the business owner."
            ),
            why_it_matters="قد يؤثر ذلك في ترتيب إرشادات المسار." if language == "ar" else "This may affect pathway guidance ordering.",
            affected_areas=("PATHWAY_CONFIDENCE",),
            field={"type": "PATHWAY_VERSION", "id": version.pk, "version": version.version_number},
            destination={"type": "PATHWAY", "business_id": business.pk, "pathway_version": version.version_number},
            can_resolve=False,
            uncertainty_labels=("SAVED_DEPENDENCY_UNRESOLVED",),
        ))
    return findings


def get_business_missing_information(*, actor, business_id, today=None, language="en"):
    """Return only evidence-backed, owner-scoped information findings."""
    if language not in {"en", "ar"}:
        raise ValueError("language must be 'en' or 'ar'.")
    if not actor or not getattr(actor, "is_authenticated", False):
        raise PermissionDenied("Authentication is required.")
    business = Business.objects.filter(pk=business_id, user=actor).first()
    if business is None:
        raise PermissionDenied("You cannot access this business.")
    today = today or timezone.localdate()
    profile = (
        BusinessProfile.objects
        .select_related("activity__industry")
        .filter(business=business)
        .first()
    )

    findings = _profile_findings(profile, business, language)
    if profile is not None:
        findings.extend(_questionnaire_findings(profile, business, language))
    findings.extend(_pathway_findings(profile, business, language))
    findings.extend(_radar_findings(
        actor=actor,
        business=business,
        today=today,
        language=language,
    ))

    unique = {item["id"]: item for item in findings}
    ordered = sorted(
        unique.values(),
        key=lambda item: (
            {"HIGH": 0, "MEDIUM": 1, "LOW": 2}.get(item["severity"], 3),
            item["category"],
            item["id"],
        ),
    )
    return {
        "as_of": today.isoformat(),
        "business_id": business.pk,
        "findings": ordered,
    }
