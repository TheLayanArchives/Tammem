from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied
from django.test import TestCase, override_settings

from core.models import (
    Activity,
    Business,
    BusinessAnswer,
    BusinessProfile,
    Industry,
    Pathway,
    PathwayVersion,
    Question,
    QuestionOption,
    QuestionRule,
    RuleCondition,
)
from core.Services.missing_information import get_business_missing_information
from core.Services.questionnaire import (
    HIDDEN,
    UNKNOWN,
    VISIBLE,
    evaluate_condition,
    evaluate_rule,
    get_question_visibility_results,
    get_visible_questions,
)


class MissingInformationTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(username="missing_owner")
        self.other = User.objects.create_user(username="missing_other")
        self.business = Business.objects.create(user=self.owner, business_name="Test business")
        self.industry_a = Industry.objects.create(
            code="INDUSTRY_A",
            name_en="Industry A",
            name_ar="القطاع أ",
        )
        self.industry_b = Industry.objects.create(
            code="INDUSTRY_B",
            name_en="Industry B",
            name_ar="القطاع ب",
        )
        self.activity_a = Activity.objects.create(
            industry=self.industry_a,
            code="ACTIVITY_A",
            name_en="Activity A",
            name_ar="النشاط أ",
        )
        self.activity_b = Activity.objects.create(
            industry=self.industry_b,
            code="ACTIVITY_B",
            name_en="Activity B",
            name_ar="النشاط ب",
        )
        self.profile = self.make_profile(self.business, activity=self.activity_a)
        self.client.force_login(self.owner)

    def make_profile(self, business, *, activity=None, **overrides):
        values = {
            "applicant_type": "INDIVIDUAL",
            "business_structure": "SOLE_ESTABLISHMENT",
            "operating_model": "PHYSICAL",
            "activity": activity,
        }
        values.update(overrides)
        return BusinessProfile.objects.create(business=business, **values)

    def question(
        self,
        code,
        *,
        question_type="SINGLE",
        required_mode="NO",
        is_required=False,
        scope="GENERAL",
    ):
        return Question.objects.create(
            code=code,
            text_en=f"Question {code}",
            text_ar=f"السؤال {code}",
            question_type=question_type,
            required_mode=required_mode,
            is_required=is_required,
            is_active=True,
            scope=scope,
        )

    def rule(self, target, logic="ALL", *, active=True):
        return QuestionRule.objects.create(target_question=target, logic=logic, is_active=active)

    def answer_condition(self, rule, question, expected, operator="EQUALS"):
        return RuleCondition.objects.create(
            rule=rule,
            source="ANSWER",
            depends_on_question=question,
            operator=operator,
            expected_value=expected,
        )

    def visibility(self, question):
        return next(
            item for item in get_question_visibility_results(self.profile)
            if item.question.pk == question.pk
        )

    def radar_empty(self, business=None):
        return {"as_of": "2026-11-08", "business_id": (business or self.business).pk, "updates": []}

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_only_explicitly_required_visible_empty_questions_are_missing(self, radar):
        radar.return_value = self.radar_empty()
        required = self.question("Q_REQUIRED", required_mode="YES", is_required=True)
        self.question("Q_OPTIONAL", required_mode="NO", is_required=False)
        conditional = self.question("Q_CONDITIONAL", required_mode="CONDITIONAL")
        derived = self.question("Q_DERIVED", required_mode="DERIVED_CONDITIONAL")
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        missing = [item for item in result["findings"] if item["status"] == "MISSING"]
        not_evaluable = [item for item in result["findings"] if item["status"] == "NOT_EVALUABLE"]
        self.assertEqual([item["field"]["code"] for item in missing], [required.code])
        requiredness_group = next(
            item for item in not_evaluable
            if item["id"] == "questionnaire:requiredness:conditional"
        )
        derived_group = next(
            item for item in not_evaluable
            if item["id"] == "questionnaire:requiredness:derived"
        )
        self.assertEqual(requiredness_group["affected_questions"][0]["code"], conditional.code)
        self.assertEqual(derived_group["affected_questions"][0]["code"], derived.code)
        self.assertNotIn("Q_OPTIONAL", {item["field"].get("code") for item in missing})

    def test_requiredness_flag_without_mode_and_conflicting_metadata(self):
        with patch("core.Services.missing_information.get_business_regulatory_radar", return_value=self.radar_empty()):
            required = self.question("Q_LEGACY_REQUIRED", required_mode=None, is_required=True)
            conflict = self.question("Q_CONFLICT", required_mode="YES", is_required=False)
            result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        missing_codes = {
            item["field"].get("code") for item in result["findings"]
            if item["status"] == "MISSING"
        }
        self.assertIn(required.code, missing_codes)
        self.assertNotIn(conflict.code, missing_codes)
        self.assertTrue(any(
            item["id"] == "questionnaire:requiredness:metadata"
            and conflict.code in {question["code"] for question in item["affected_questions"]}
            for item in result["findings"]
        ))

    def test_tristate_visibility_and_legacy_boolean_behavior_are_compatible(self):
        parent = self.question("Q_PARENT", required_mode="NO")
        child = self.question("Q_CHILD", required_mode="YES", is_required=True)
        rule = self.rule(child)
        self.answer_condition(rule, parent, "YES")
        result = self.visibility(child)
        self.assertEqual(result.state, UNKNOWN)
        self.assertEqual(result.controlling_question_ids, (parent.pk,))
        # Existing public behavior continues to omit a conditionally hidden question.
        self.assertNotIn(child, get_visible_questions(self.profile))
        condition = rule.conditions.first()
        self.assertFalse(evaluate_condition(condition, {}, self.profile))

        option = QuestionOption.objects.create(
            question=parent,
            code="YES",
            value="YES",
            label_en="Yes",
            label_ar="نعم",
        )
        BusinessAnswer.objects.create(
            business_profile=self.profile,
            question=parent,
            selected_option=option,
        )
        self.assertEqual(self.visibility(child).state, VISIBLE)
        self.assertIn(child, get_visible_questions(self.profile))

    def test_legacy_questionnaire_functions_keep_list_boolean_and_order(self):
        later = self.question("Q_LATER")
        later.display_order = 20
        later.save(update_fields=["display_order"])
        earlier = self.question("Q_EARLIER")
        earlier.display_order = 10
        earlier.save(update_fields=["display_order"])
        rule = self.rule(later)
        parent = self.question("Q_RULE_PARENT")
        condition = self.answer_condition(rule, parent, "YES")

        visible_questions = get_visible_questions(self.profile)
        self.assertIs(type(visible_questions), list)
        self.assertEqual(visible_questions, [parent, earlier])
        self.assertIs(evaluate_condition(condition, {}, self.profile), False)
        self.assertIs(evaluate_rule(rule, {}, self.profile), False)

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_malformed_controller_answer_keeps_visibility_unknown(self, radar):
        radar.return_value = self.radar_empty()
        parent = self.question("Q_TEXT_PARENT", question_type="TEXT")
        child = self.question("Q_DEPENDENT", required_mode="YES", is_required=True)
        rule = self.rule(child)
        self.answer_condition(rule, parent, "yes")
        option = QuestionOption.objects.create(
            question=parent, code="YES", value="yes", label_en="Yes", label_ar="نعم",
        )
        BusinessAnswer.objects.create(
            business_profile=self.profile,
            question=parent,
            selected_option=option,
        )

        visibility = self.visibility(child)
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        self.assertEqual(visibility.state, UNKNOWN)
        self.assertTrue(any(
            item["field"].get("code") == parent.code and item["status"] == "INVALID"
            for item in result["findings"]
        ))
        self.assertFalse(any(
            item["field"].get("code") == child.code and item["status"] == "MISSING"
            for item in result["findings"]
        ))

    def test_all_any_and_or_visibility_semantics(self):
        parent_a = self.question("Q_PARENT_A")
        parent_b = self.question("Q_PARENT_B")
        target = self.question("Q_TARGET")
        all_rule = self.rule(target, "ALL")
        self.answer_condition(all_rule, parent_a, "YES")
        self.answer_condition(all_rule, parent_b, "YES")
        self.assertEqual(self.visibility(target).state, UNKNOWN)

        answer_a = QuestionOption.objects.create(
            question=parent_a, code="NO", value="NO", label_en="No", label_ar="لا",
        )
        BusinessAnswer.objects.create(
            business_profile=self.profile,
            question=parent_a,
            selected_option=answer_a,
        )
        self.assertEqual(self.visibility(target).state, HIDDEN)

        any_rule = self.rule(target, "ANY")
        self.answer_condition(any_rule, parent_b, "YES")
        self.assertEqual(self.visibility(target).state, UNKNOWN)
        answer_b = QuestionOption.objects.create(
            question=parent_b, code="YES", value="YES", label_en="Yes", label_ar="نعم",
        )
        BusinessAnswer.objects.create(
            business_profile=self.profile,
            question=parent_b,
            selected_option=answer_b,
        )
        self.assertEqual(self.visibility(target).state, VISIBLE)

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_missing_required_controlling_question_is_reported_without_child_duplicates(self, radar):
        radar.return_value = self.radar_empty()
        parent = self.question("Q_REQUIRED_PARENT", required_mode="YES", is_required=True)
        children = [self.question(f"Q_CHILD_{index}", required_mode="YES", is_required=True) for index in range(3)]
        for child in children:
            self.answer_condition(self.rule(child), parent, "YES")
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        missing = [item for item in result["findings"] if item["status"] == "MISSING"]
        self.assertEqual(len(missing), 1)
        self.assertEqual(missing[0]["field"]["code"], parent.code)
        self.assertFalse(any(
            item.get("affected_questions")
            and {q["code"] for q in item["affected_questions"]}.intersection(child.code for child in children)
            for item in result["findings"]
        ))

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_unknown_visibility_is_grouped_by_controlling_input(self, radar):
        radar.return_value = self.radar_empty()
        parent = self.question("Q_OPTIONAL_PARENT", required_mode="NO")
        children = [self.question(f"Q_UNKNOWN_CHILD_{i}", required_mode="YES", is_required=True) for i in range(2)]
        for child in children:
            self.answer_condition(self.rule(child), parent, "YES")
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        grouped = [item for item in result["findings"] if item["id"] == f"questionnaire:visibility:question:{parent.pk}"]
        self.assertEqual(len(grouped), 1)
        self.assertEqual(grouped[0]["status"], "NOT_EVALUABLE")
        self.assertEqual(
            {q["code"] for q in grouped[0]["affected_questions"]},
            {child.code for child in children},
        )
        self.assertFalse(any(item["status"] == "MISSING" for item in result["findings"]))

    @override_settings(MISSING_INFO_UNKNOWN_ANSWER_MARKERS=("UNKNOWN", "NOT_SURE"))
    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_missing_empty_uncertain_and_invalid_answers(self, radar):
        radar.return_value = self.radar_empty()
        missing_q = self.question("Q_MISSING", required_mode="YES", is_required=True)
        empty_q = self.question("Q_EMPTY", question_type="TEXT", required_mode="YES", is_required=True)
        unsure_q = self.question("Q_UNSURE", required_mode="YES", is_required=True)
        invalid_q = self.question("Q_INVALID", required_mode="YES", is_required=True)
        foreign_q = self.question("Q_OPTION_OWNER")
        unsure = QuestionOption.objects.create(
            question=unsure_q, code="NOT_SURE", value="NOT_SURE", label_en="Not sure", label_ar="غير متأكد",
        )
        wrong_question_option = QuestionOption.objects.create(
            question=foreign_q, code="FOREIGN", value="FOREIGN", label_en="Foreign", label_ar="خارجي",
        )
        BusinessAnswer.objects.create(business_profile=self.profile, question=empty_q)
        BusinessAnswer.objects.create(business_profile=self.profile, question=unsure_q, selected_option=unsure)
        BusinessAnswer.objects.create(business_profile=self.profile, question=invalid_q, selected_option=wrong_question_option)

        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        statuses = {item["field"].get("code"): item["status"] for item in result["findings"] if item["field"].get("type") == "QUESTION"}
        self.assertEqual(statuses[missing_q.code], "MISSING")
        self.assertEqual(statuses[empty_q.code], "MISSING")
        self.assertEqual(statuses[unsure_q.code], "UNCERTAIN")
        self.assertEqual(statuses[invalid_q.code], "INVALID")
        self.assertNotIn("FOREIGN", str(result))

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_activity_scope_is_industry_agnostic_and_unknown_when_activity_missing(self, radar):
        radar.return_value = self.radar_empty()
        activity_question = self.question("Q_ACTIVITY", scope="ACTIVITY")
        activity_question.activities.add(self.activity_a)
        unconfigured_question = self.question("Q_ACTIVITY_UNCONFIGURED", scope="ACTIVITY")
        self.assertEqual(self.visibility(activity_question).state, VISIBLE)

        other_business = Business.objects.create(user=self.other, business_name="Other business")
        other_profile = self.make_profile(other_business, activity=self.activity_b)
        other_visibility = next(
            item for item in get_question_visibility_results(other_profile)
            if item.question.pk == activity_question.pk
        )
        self.assertEqual(other_visibility.state, HIDDEN)

        self.profile.activity = None
        self.profile.save(update_fields=["activity"])
        self.assertEqual(self.visibility(activity_question).state, UNKNOWN)
        self.assertEqual(self.visibility(unconfigured_question).state, HIDDEN)
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        self.assertFalse(any(
            unconfigured_question.code in {
                item.get("code") for item in finding.get("affected_questions", [])
            }
            for finding in result["findings"]
        ))

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_only_nonnullable_required_profile_text_fields_are_missing(self, radar):
        radar.return_value = self.radar_empty()
        self.profile.applicant_type = ""
        self.profile.business_structure = ""
        self.profile.company_form = None
        self.profile.save(update_fields=["applicant_type", "business_structure", "company_form"])
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        profile_findings = [item for item in result["findings"] if item["category"] == "BUSINESS_PROFILE"]
        field_ids = {item["field"].get("id") for item in profile_findings}
        self.assertEqual(field_ids, {"applicant_type", "business_structure"})

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_radar_and_current_pathway_uncertainty_are_reused_without_inference(self, radar):
        radar.return_value = {
            "as_of": "2026-11-08",
            "business_id": self.business.pk,
            "updates": [{
                "id": 44,
                "reference_code": "RADAR-44",
                "revision": 2,
                "title": "Official update",
                "applicability_status": "NEEDS_CLARIFICATION",
                "uncertainty_label": "UNCERTAIN",
                "explanations": ["Business information needs clarification."],
            }],
        }
        pathway = Pathway.objects.create(business_profile=self.profile)
        current = PathwayVersion.objects.create(
            pathway=pathway,
            version_number=2,
            profile_version=self.profile.profile_version,
            reason=PathwayVersion.Reason.PROFILE_CHANGED,
            generation_snapshot={"unknown_services": ["SERVICE_A"], "missing_dependencies": []},
            generation_hash="a" * 64,
        )
        PathwayVersion.objects.create(
            pathway=pathway,
            version_number=1,
            profile_version=self.profile.profile_version,
            reason=PathwayVersion.Reason.INITIAL,
            generation_snapshot={"unknown_services": ["HISTORICAL_SERVICE"]},
            generation_hash="b" * 64,
        )
        pathway.current_version = current
        pathway.save(update_fields=["current_version", "updated_at"])

        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        by_category = {item["category"]: item for item in result["findings"] if item["category"] in {"REGULATORY_PERSONALIZATION", "PATHWAY_CONFIDENCE"}}
        self.assertEqual(by_category["REGULATORY_PERSONALIZATION"]["status"], "UNCERTAIN")
        self.assertEqual(by_category["PATHWAY_CONFIDENCE"]["field"]["version"], 2)
        self.assertNotIn("HISTORICAL_SERVICE", str(by_category["PATHWAY_CONFIDENCE"]))
        self.assertNotIn("SERVICE_A", by_category["PATHWAY_CONFIDENCE"]["explanation"])
        self.assertNotIn("answer", str(result).lower())

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_cross_pathway_current_version_pointer_is_ignored(self, radar):
        radar.return_value = self.radar_empty()
        other_business = Business.objects.create(user=self.other, business_name="Other business")
        other_profile = self.make_profile(other_business, activity=self.activity_b)
        foreign_pathway = Pathway.objects.create(business_profile=other_profile)
        foreign_version = PathwayVersion.objects.create(
            pathway=foreign_pathway,
            version_number=1,
            profile_version=other_profile.profile_version,
            reason=PathwayVersion.Reason.INITIAL,
            generation_snapshot={"unknown_services": ["FOREIGN_SERVICE"]},
            generation_hash="c" * 64,
        )

        pathway = Pathway.objects.create(business_profile=self.profile)
        pathway.current_version = foreign_version
        pathway.save(update_fields=["current_version", "updated_at"])
        result = get_business_missing_information(actor=self.owner, business_id=self.business.pk)

        self.assertFalse(any(
            finding["category"] == "PATHWAY_CONFIDENCE"
            for finding in result["findings"]
        ))
        self.assertNotIn("FOREIGN_SERVICE", str(result))

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_api_auth_ownership_language_privacy_and_empty_state(self, radar):
        radar.return_value = self.radar_empty()
        response = self.client.get(f"/api/businesses/{self.business.pk}/missing-information/?language=en")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["findings"], [])
        self.client.logout()
        self.assertEqual(self.client.get(f"/api/businesses/{self.business.pk}/missing-information/").status_code, 401)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(f"/api/businesses/{self.business.pk}/missing-information/").status_code, 404)
        self.client.force_login(self.owner)
        self.assertEqual(self.client.get(f"/api/businesses/{self.business.pk}/missing-information/?language=fr").status_code, 400)

        required = self.question("Q_PRIVACY", required_mode="YES", is_required=True)
        response = self.client.get(f"/api/businesses/{self.business.pk}/missing-information/?language=ar")
        self.assertEqual(response.status_code, 200)
        finding = next(item for item in response.json()["findings"] if item["field"].get("code") == required.code)
        self.assertEqual(finding["title"], required.text_ar)
        self.assertNotIn("raw_answer", response.content.decode("utf-8"))

    @patch("core.Services.missing_information.get_business_regulatory_radar")
    def test_detector_is_read_only(self, radar):
        radar.return_value = self.radar_empty()
        question = self.question("Q_READ_ONLY", required_mode="YES", is_required=True)
        before = {
            "answers": BusinessAnswer.objects.count(),
            "pathways": Pathway.objects.count(),
            "versions": PathwayVersion.objects.count(),
        }
        get_business_missing_information(actor=self.owner, business_id=self.business.pk)
        after = {
            "answers": BusinessAnswer.objects.count(),
            "pathways": Pathway.objects.count(),
            "versions": PathwayVersion.objects.count(),
        }
        self.assertEqual(before, after)
        self.assertTrue(question.is_required)

    def test_owner_authorization_is_enforced_by_service(self):
        with self.assertRaises(PermissionDenied):
            get_business_missing_information(actor=self.other, business_id=self.business.pk)
