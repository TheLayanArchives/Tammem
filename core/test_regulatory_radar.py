from datetime import timedelta

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.exceptions import PermissionDenied, ValidationError
from django.test import RequestFactory, TestCase
from django.utils import timezone

from core.admin import RegulatoryUpdateRevisionAdmin
from core.models import (
    Activity,
    Authority,
    Business,
    BusinessAnswer,
    BusinessProfile,
    Industry,
    Location,
    Question,
    QuestionOption,
    RegulatoryApplicabilityCondition,
    RegulatoryApplicabilityRule,
    RegulatoryAuditEvent,
    RegulatorySourceCheck,
    RegulatoryUpdate,
    RegulatoryUpdateRevision,
)
from core.Services.regulatory_radar import (
    MATCH,
    NO_MATCH,
    UNKNOWN,
    _evaluate_rule,
    evaluate_revision_applicability,
    get_business_regulatory_radar,
)
from core.Services.regulatory_workflow import (
    archive_update,
    create_initial_revision,
    create_revision,
    publish_revision,
    record_source_check,
    revision_fingerprint,
    submit_for_review,
    withdraw_update,
)


class RegulatoryRadarTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(username="radar_owner")
        self.other = User.objects.create_user(username="radar_other")
        self.editor = User.objects.create_user(username="radar_editor")
        self.reviewer = User.objects.create_user(username="radar_reviewer")
        self.publisher = User.objects.create_user(username="radar_publisher")
        self.grant(self.editor, "add_regulatoryupdate")
        self.grant(self.editor, "change_regulatoryupdate")
        self.grant(self.reviewer, "review_regulatoryupdate")
        self.grant(self.publisher, "publish_regulatoryupdate")
        self.grant(self.editor, "archive_regulatoryupdate")
        self.grant(self.editor, "withdraw_regulatoryupdate")
        self.grant(self.publisher, "view_regulatoryupdaterevision")
        self.grant(self.reviewer, "view_regulatoryupdaterevision")

        self.industry_a = Industry.objects.create(
            code="INDUSTRY_ALPHA", name_en="Industry Alpha", name_ar="القطاع ألفا",
        )
        self.industry_b = Industry.objects.create(
            code="INDUSTRY_BETA", name_en="Industry Beta", name_ar="القطاع بيتا",
        )
        self.activity_a = Activity.objects.create(
            industry=self.industry_a,
            code="ACTIVITY_ALPHA",
            name_en="Activity Alpha",
            name_ar="النشاط ألفا",
        )
        self.activity_b = Activity.objects.create(
            industry=self.industry_b,
            code="ACTIVITY_BETA",
            name_en="Activity Beta",
            name_ar="النشاط بيتا",
        )
        self.location = Location.objects.create(
            region_name_en="Central Region",
            region_name_ar="منطقة الوسطى",
            city_name_en="Riyadh",
            city_name_ar="الرياض",
            municipality_code="MUN-01",
        )
        self.other_location = Location.objects.create(
            region_name_en="Eastern Region",
            region_name_ar="المنطقة الشرقية",
            city_name_en="Dammam",
            city_name_ar="الدمام",
            municipality_code="MUN-02",
        )
        self.authority = Authority.objects.create(
            code="RADAR_AUTHORITY",
            name_en="Test Authority",
            name_ar="جهة اختبار",
        )
        self.business = Business.objects.create(user=self.owner, business_name="Business A")
        self.profile = BusinessProfile.objects.create(
            business=self.business,
            applicant_type="INDIVIDUAL",
            business_structure="LLC",
            company_form="CLOSED_JSC",
            operating_model="PHYSICAL",
            activity=self.activity_a,
            location=self.location,
        )
        self.other_business = Business.objects.create(user=self.other, business_name="Business B")
        BusinessProfile.objects.create(
            business=self.other_business,
            applicant_type="INDIVIDUAL",
            business_structure="LLC",
            company_form="CLOSED_JSC",
            operating_model="PHYSICAL",
            activity=self.activity_b,
            location=self.location,
        )
        self.today = timezone.localdate()

    def grant(self, user, codename):
        user.user_permissions.add(
            Permission.objects.get(content_type__app_label="core", codename=codename)
        )

    def condition(self, rule, dimension, **kwargs):
        condition = RegulatoryApplicabilityCondition(
            rule=rule,
            dimension=dimension,
            **kwargs,
        )
        condition.full_clean()
        condition.save()
        return condition

    def create_published_update(
        self,
        reference,
        *,
        scope=RegulatoryUpdate.Scope.TARGETED,
        effective_from=None,
        effective_until=None,
        rules=(),
        review_due_on=None,
    ):
        update = RegulatoryUpdate.objects.create(reference_code=reference)
        revision = create_initial_revision(
            actor=self.editor,
            update=update,
            fields={
                "title_en": f"Update {reference}",
                "title_ar": f"التحديث {reference}",
                "summary_en": "Official regulatory information.",
                "summary_ar": "معلومات تنظيمية رسمية.",
                "authority": self.authority,
                "source_url": f"https://official.gov.sa/regulations/{reference.lower()}",
                "source_reference": reference,
                "publication_date": self.today,
                "effective_from": effective_from or self.today,
                "effective_until": effective_until,
                "review_due_on": review_due_on or (self.today + timedelta(days=30)),
                "scope": scope,
                "jurisdiction": RegulatoryUpdate.Jurisdiction.NATIONAL,
            },
        )
        for rule_spec in rules:
            rule = RegulatoryApplicabilityRule.objects.create(
                revision=revision,
                logic=rule_spec["logic"],
                name_en=rule_spec.get("name_en", "Configured rule"),
                name_ar=rule_spec.get("name_ar", "قاعدة محددة"),
            )
            for condition_spec in rule_spec["conditions"]:
                self.condition(rule, condition_spec.pop("dimension"), **condition_spec)

        record_source_check(
            actor=self.reviewer,
            revision=revision,
            result=RegulatorySourceCheck.Result.VERIFIED,
            note="Official source reviewed.",
        )
        submit_for_review(actor=self.reviewer, revision=revision)
        publish_revision(actor=self.publisher, revision=revision)
        update.refresh_from_db()
        revision.refresh_from_db()
        return update, revision

    def activity_condition(self, activity):
        return {
            "dimension": RegulatoryApplicabilityCondition.Dimension.ACTIVITY,
            "activity": activity,
            "explanation_en": f"Activity {activity.name_en} is in scope.",
            "explanation_ar": f"النشاط {activity.name_ar} ضمن النطاق.",
        }

    def industry_condition(self, industry):
        return {
            "dimension": RegulatoryApplicabilityCondition.Dimension.INDUSTRY,
            "industry": industry,
        }

    def test_admin_actions_are_limited_by_review_and_publish_permissions(self):
        model_admin = RegulatoryUpdateRevisionAdmin(
            RegulatoryUpdateRevision,
            admin.site,
        )
        factory = RequestFactory()
        reviewer_request = factory.get("/admin/core/regulatoryupdaterevision/")
        reviewer_request.user = self.reviewer
        publisher_request = factory.get("/admin/core/regulatoryupdaterevision/")
        publisher_request.user = self.publisher

        reviewer_actions = model_admin.get_actions(reviewer_request)
        publisher_actions = model_admin.get_actions(publisher_request)
        self.assertIn("submit_selected_for_review", reviewer_actions)
        self.assertNotIn("publish_selected", reviewer_actions)
        self.assertIn("publish_selected", publisher_actions)
        self.assertNotIn("submit_selected_for_review", publisher_actions)

    def test_publication_requires_authorized_publisher_and_preserves_revisions(self):
        update, first = self.create_published_update(
            "RADAR-REVISION",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        second = create_revision(actor=self.editor, update=update)
        self.assertEqual(update.current_published_revision_id, first.pk)
        update.refresh_from_db()
        self.assertEqual(update.current_published_revision_id, first.pk)
        self.assertEqual(first.status, RegulatoryUpdateRevision.Status.PUBLISHED)

        second.title_en = "Revised official update"
        second.save()
        record_source_check(
            actor=self.reviewer,
            revision=second,
            result=RegulatorySourceCheck.Result.VERIFIED,
            note="Replacement source verified.",
        )
        submit_for_review(actor=self.reviewer, revision=second)
        with self.assertRaises(PermissionDenied):
            publish_revision(actor=self.reviewer, revision=second)
        publish_revision(actor=self.publisher, revision=second)

        first.refresh_from_db()
        update.refresh_from_db()
        self.assertEqual(first.status, RegulatoryUpdateRevision.Status.SUPERSEDED)
        self.assertEqual(update.current_published_revision_id, second.pk)
        self.assertEqual(first.title_en, "Update RADAR-REVISION")
        with self.assertRaises(ValidationError):
            first.title_en = "Attempted historical edit"
            first.save()

    def test_publication_state_cannot_be_changed_by_direct_model_save(self):
        update, revision = self.create_published_update(
            "RADAR-STATE-GUARD",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        revision.status = RegulatoryUpdateRevision.Status.DRAFT
        with self.assertRaises(ValidationError):
            revision.save()
        update.publication_status = RegulatoryUpdate.PublicationStatus.WITHDRAWN
        with self.assertRaises(ValidationError):
            update.save()

    def test_review_fingerprint_requires_recheck_after_revision_changes(self):
        update = RegulatoryUpdate.objects.create(reference_code="RADAR-RECHECK")
        revision = create_initial_revision(
            actor=self.editor,
            update=update,
            fields={
                "title_en": "English title", "title_ar": "عنوان",
                "summary_en": "Summary", "summary_ar": "ملخص",
                "authority": self.authority,
                "source_url": "https://official.gov.sa/source",
                "publication_date": self.today,
                "effective_from": self.today,
                "scope": RegulatoryUpdate.Scope.ALL_BUSINESSES,
                "jurisdiction": RegulatoryUpdate.Jurisdiction.NATIONAL,
            },
        )
        check = record_source_check(
            actor=self.reviewer,
            revision=revision,
            result=RegulatorySourceCheck.Result.VERIFIED,
        )
        self.assertEqual(check.revision_fingerprint, revision_fingerprint(revision))
        revision.title_en = "Changed after review"
        revision.save()
        with self.assertRaises(ValidationError):
            submit_for_review(actor=self.reviewer, revision=revision)

    def test_regional_targeted_update_requires_location_applicability(self):
        update = RegulatoryUpdate.objects.create(reference_code="RADAR-REGIONAL")
        revision = create_initial_revision(
            actor=self.editor,
            update=update,
            fields={
                "title_en": "Regional rule", "title_ar": "قاعدة إقليمية",
                "summary_en": "Summary", "summary_ar": "ملخص",
                "authority": self.authority,
                "source_url": "https://official.gov.sa/regional",
                "effective_from": self.today,
                "scope": RegulatoryUpdate.Scope.TARGETED,
                "jurisdiction": RegulatoryUpdate.Jurisdiction.REGIONAL,
            },
        )
        rule = RegulatoryApplicabilityRule.objects.create(
            revision=revision,
            logic=RegulatoryApplicabilityRule.Logic.ALL,
        )
        self.condition(rule, "ACTIVITY", activity=self.activity_a)
        record_source_check(
            actor=self.reviewer,
            revision=revision,
            result=RegulatorySourceCheck.Result.VERIFIED,
        )
        with self.assertRaises(ValidationError):
            submit_for_review(actor=self.reviewer, revision=revision)

    def test_universal_and_targeted_rules_are_configured_by_data(self):
        universal, _ = self.create_published_update(
            "RADAR-UNIVERSAL",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        targeted_alpha, _ = self.create_published_update(
            "RADAR-ALPHA",
            rules=[{
                "logic": "ALL",
                "conditions": [self.activity_condition(self.activity_a)],
            }],
        )
        targeted_beta, _ = self.create_published_update(
            "RADAR-BETA",
            rules=[{
                "logic": "ALL",
                "conditions": [self.activity_condition(self.activity_b)],
            }],
        )
        industry_alpha, _ = self.create_published_update(
            "RADAR-INDUSTRY-ALPHA",
            rules=[{
                "logic": "ALL",
                "conditions": [self.industry_condition(self.industry_a)],
            }],
        )
        industry_beta, _ = self.create_published_update(
            "RADAR-INDUSTRY-BETA",
            rules=[{
                "logic": "ALL",
                "conditions": [self.industry_condition(self.industry_b)],
            }],
        )

        owner_feed = get_business_regulatory_radar(
            actor=self.owner, business_id=self.business.pk, today=self.today,
        )
        other_feed = get_business_regulatory_radar(
            actor=self.other, business_id=self.other_business.pk, today=self.today,
        )
        owner_ids = {item["reference_code"] for item in owner_feed["updates"]}
        other_ids = {item["reference_code"] for item in other_feed["updates"]}
        self.assertEqual(
            owner_ids,
            {universal.reference_code, targeted_alpha.reference_code, industry_alpha.reference_code},
        )
        self.assertEqual(
            other_ids,
            {universal.reference_code, targeted_beta.reference_code, industry_beta.reference_code},
        )

    def test_all_any_rules_and_or_between_rules(self):
        revision = RegulatoryUpdateRevision.objects.create(
            update=RegulatoryUpdate.objects.create(reference_code="RADAR-LOGIC"),
            revision_number=1,
            title_en="Title", title_ar="عنوان", summary_en="Summary", summary_ar="ملخص",
            authority=self.authority, source_url="https://official.gov.sa/source",
            effective_from=self.today,
            scope=RegulatoryUpdate.Scope.TARGETED,
            jurisdiction=RegulatoryUpdate.Jurisdiction.NATIONAL,
        )
        all_rule = RegulatoryApplicabilityRule.objects.create(
            revision=revision, logic="ALL", name_en="Activity and region",
        )
        self.condition(all_rule, "ACTIVITY", activity=self.activity_a)
        self.condition(
            all_rule,
            "REGION",
            expected_value="  CENTRAL   REGION ",
        )
        any_rule = RegulatoryApplicabilityRule.objects.create(
            revision=revision, logic="ANY", name_en="Alternative activity or city",
        )
        self.condition(any_rule, "ACTIVITY", activity=self.activity_b)
        self.condition(any_rule, "CITY", location=self.other_location)

        state, _ = _evaluate_rule(any_rule, self.profile, "en")
        self.assertEqual(state, NO_MATCH)
        city_condition = any_rule.conditions.get(dimension="CITY")
        city_condition.location = self.location
        city_condition.save()
        state, _ = _evaluate_rule(any_rule, self.profile, "en")
        self.assertEqual(state, MATCH)
        city_condition.location = self.other_location
        city_condition.save()
        self.profile.location = None
        state, _ = _evaluate_rule(any_rule, self.profile, "en")
        self.assertEqual(state, UNKNOWN)
        self.profile.location = self.location

        state, _ = evaluate_revision_applicability(revision, self.profile)
        self.assertEqual(state, "APPLIES")
        revision.applicability_rules.filter(pk=any_rule.pk).delete()
        state, _ = evaluate_revision_applicability(revision, self.profile)
        self.assertEqual(state, "APPLIES")
        region_condition = all_rule.conditions.get(dimension="REGION")
        region_condition.expected_value = "Eastern Region"
        region_condition.save()
        state, _ = evaluate_revision_applicability(revision, self.profile)
        self.assertEqual(state, "NOT_APPLICABLE")
        self.profile.location = None
        self.profile.save(update_fields=["location"])
        state, explanations = evaluate_revision_applicability(revision, self.profile)
        self.assertEqual(state, "NEEDS_CLARIFICATION")
        self.assertTrue(any("region" in text.lower() for text in explanations))

    def test_unknown_question_answer_is_not_treated_as_not_applicable(self):
        question = Question.objects.create(
            code="RADAR_Q",
            text_en="Does the requirement apply?",
            text_ar="هل ينطبق المتطلب؟",
            question_type="SINGLE",
        )
        unknown_option = QuestionOption.objects.create(
            question=question,
            code="UNKNOWN",
            value="UNKNOWN",
            label_en="Not sure",
            label_ar="غير متأكد",
        )
        QuestionOption.objects.create(
            question=question,
            code="YES",
            value="YES",
            label_en="Yes",
            label_ar="نعم",
        )
        answer = BusinessAnswer.objects.create(
            business_profile=self.profile,
            question=question,
            selected_option=unknown_option,
        )
        revision = RegulatoryUpdateRevision.objects.create(
            update=RegulatoryUpdate.objects.create(reference_code="RADAR-UNKNOWN"),
            revision_number=1,
            title_en="Title", title_ar="عنوان", summary_en="Summary", summary_ar="ملخص",
            authority=self.authority, source_url="https://official.gov.sa/source",
            effective_from=self.today,
            scope=RegulatoryUpdate.Scope.TARGETED,
            jurisdiction=RegulatoryUpdate.Jurisdiction.NATIONAL,
        )
        rule = RegulatoryApplicabilityRule.objects.create(revision=revision, logic="ALL")
        self.condition(
            rule,
            "QUESTION_ANSWER",
            question=question,
            expected_value="YES",
            unknown_values=["unknown"],
        )
        state, explanations = evaluate_revision_applicability(revision, self.profile)
        self.assertEqual(state, "NEEDS_CLARIFICATION")
        self.assertIn("unknown", explanations[0].lower())
        self.assertEqual(answer.pk, BusinessAnswer.objects.get(pk=answer.pk).pk)

    def test_owner_feed_includes_upcoming_and_needs_clarification_but_not_expired(self):
        upcoming, _ = self.create_published_update(
            "RADAR-UPCOMING",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
            effective_from=self.today + timedelta(days=10),
        )
        needs_clarification, _ = self.create_published_update(
            "RADAR-CLARIFY",
            rules=[{
                "logic": "ALL",
                "conditions": [self.activity_condition(self.activity_a)],
            }],
        )
        expired, _ = self.create_published_update(
            "RADAR-EXPIRED",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
            effective_from=self.today - timedelta(days=20),
            effective_until=self.today - timedelta(days=1),
        )
        self.profile.activity = None
        self.profile.save(update_fields=["activity"])

        self.client.force_login(self.owner)
        response = self.client.get(
            f"/api/businesses/{self.business.pk}/regulatory-radar/?language=en"
        )
        self.assertEqual(response.status_code, 200)
        updates = {item["reference_code"]: item for item in response.json()["updates"]}
        self.assertEqual(updates[upcoming.reference_code]["effective_status"], "UPCOMING")
        self.assertEqual(updates[upcoming.reference_code]["applicability_status"], "APPLIES")
        self.assertEqual(
            updates[needs_clarification.reference_code]["applicability_status"],
            "NEEDS_CLARIFICATION",
        )
        self.assertEqual(
            updates[needs_clarification.reference_code]["effective_status"],
            "ACTIVE",
        )
        self.assertEqual(
            updates[needs_clarification.reference_code]["publication_status"],
            "PUBLISHED",
        )
        self.assertTrue(
            any("activity" in text.lower()
                for text in updates[needs_clarification.reference_code]["explanations"])
        )
        self.assertNotIn(expired.reference_code, updates)
        self.assertEqual(
            updates[upcoming.reference_code]["source"]["review_status"],
            "VERIFIED",
        )
        self.assertIn("title", updates[upcoming.reference_code])
        self.assertIn("summary", updates[upcoming.reference_code])

        arabic = self.client.get(
            f"/api/businesses/{self.business.pk}/regulatory-radar/?language=ar"
        ).json()["updates"]
        self.assertTrue(any(item["title"].startswith("التحديث") for item in arabic))

    def test_archived_withdrawn_and_superseded_revisions_are_not_in_active_feed(self):
        archived, _ = self.create_published_update(
            "RADAR-ARCHIVED",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        withdrawn, _ = self.create_published_update(
            "RADAR-WITHDRAWN",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        superseded, old_revision = self.create_published_update(
            "RADAR-SUPERSEDED",
            scope=RegulatoryUpdate.Scope.ALL_BUSINESSES,
        )
        archive_update(actor=self.editor, update=archived, reason="No longer current.")
        withdraw_update(actor=self.editor, update=withdrawn, reason="Authority withdrew it.")
        replacement = create_revision(actor=self.editor, update=superseded)
        record_source_check(
            actor=self.reviewer,
            revision=replacement,
            result=RegulatorySourceCheck.Result.VERIFIED,
        )
        submit_for_review(actor=self.reviewer, revision=replacement)
        publish_revision(actor=self.publisher, revision=replacement)

        feed = get_business_regulatory_radar(
            actor=self.owner,
            business_id=self.business.pk,
            today=self.today,
        )
        by_code = {item["reference_code"]: item for item in feed["updates"]}
        self.assertNotIn(archived.reference_code, by_code)
        self.assertNotIn(withdrawn.reference_code, by_code)
        self.assertEqual(by_code[superseded.reference_code]["revision"], 2)
        old_revision.refresh_from_db()
        self.assertEqual(old_revision.status, RegulatoryUpdateRevision.Status.SUPERSEDED)

    def test_owner_authorization_and_language_validation(self):
        self.assertEqual(
            self.client.get(
                f"/api/businesses/{self.business.pk}/regulatory-radar/"
            ).status_code,
            401,
        )
        self.client.force_login(self.other)
        self.assertEqual(
            self.client.get(
                f"/api/businesses/{self.business.pk}/regulatory-radar/"
            ).status_code,
            404,
        )
        self.client.force_login(self.owner)
        self.assertEqual(
            self.client.get(
                f"/api/businesses/{self.business.pk}/regulatory-radar/?language=fr"
            ).status_code,
            400,
        )
