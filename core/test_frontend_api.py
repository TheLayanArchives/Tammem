from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from core.models import (
    Authority,
    Business,
    BusinessAnswer,
    BusinessProfile,
    GovernmentService,
    LicenseRecord,
    Question,
    QuestionOption,
    QuestionRule,
    RuleCondition,
    UserContact,
)


class SessionAndBusinessApiTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="owner@example.test",
            email="owner@example.test",
            password="Strong-test-password-927!",
        )
        self.other = get_user_model().objects.create_user(
            username="other@example.test",
            email="other@example.test",
            password="Strong-test-password-927!",
        )

    def test_session_requires_authentication_then_returns_user(self):
        response = self.client.get(reverse("api-session"))
        self.assertEqual(response.status_code, 401)

        self.client.force_login(self.user)
        response = self.client.get(reverse("api-session"))
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["user"]["email"], self.user.email)

    @override_settings(DEBUG=True, PHONE_OTP_BACKEND="console")
    @patch("core.Services.otp_delivery.logger.warning")
    @patch("core.api_views._dev_otp_code", return_value="123456")
    def test_registration_requires_phone_otp_before_login(self, _otp, _log):
        response = self.client.post(
            reverse("api-register"),
            {
                "fullName": "New Owner",
                "email": "new-owner@example.test",
                "phone": "512345678",
                "password": "Strong-local-password-817!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        user = get_user_model().objects.get(email="new-owner@example.test")
        self.assertFalse(user.is_active)
        self.assertEqual(self.client.get(reverse("api-session")).status_code, 401)

        wrong = self.client.post(
            reverse("api-phone-otp-verify"),
            {"phone": "512345678", "code": "000000"},
            content_type="application/json",
        )
        self.assertEqual(wrong.status_code, 400)
        verified = self.client.post(
            reverse("api-phone-otp-verify"),
            {"phone": "+966512345678", "code": "123456"},
            content_type="application/json",
        )
        self.assertEqual(verified.status_code, 200, verified.content)
        user.refresh_from_db()
        self.assertTrue(user.is_active)
        self.assertTrue(UserContact.objects.get(user=user).phone_verified)
        self.assertEqual(self.client.get(reverse("api-session")).status_code, 200)

    @override_settings(DEBUG=False, PHONE_OTP_BACKEND="disabled")
    def test_registration_does_not_create_account_without_configured_otp_delivery(self):
        response = self.client.post(
            reverse("api-register"),
            {
                "fullName": "No delivery",
                "email": "no-delivery@example.test",
                "phone": "512345679",
                "password": "Strong-local-password-817!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 503)
        self.assertFalse(get_user_model().objects.filter(email="no-delivery@example.test").exists())

    def test_business_list_is_owner_scoped_and_create_sets_draft(self):
        own = Business.objects.create(user=self.user, business_name="My café")
        Business.objects.create(user=self.other, business_name="Private café")

        self.client.force_login(self.user)
        response = self.client.get(reverse("api-businesses"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [row["id"] for row in response.json()["businesses"]],
            [own.pk],
        )

        response = self.client.post(
            reverse("api-businesses"),
            {"business_name": "New café"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["business"]["status"], "draft")
        self.assertEqual(Business.objects.get(pk=response.json()["business"]["id"]).user, self.user)

    def test_business_detail_does_not_disclose_another_users_business(self):
        business = Business.objects.create(user=self.other, business_name="Private café")
        self.client.force_login(self.user)
        response = self.client.get(reverse("api-business-detail", args=[business.pk]))
        self.assertEqual(response.status_code, 404)

    def test_personal_calendar_event_crud_is_business_scoped(self):
        business = Business.objects.create(user=self.user, business_name="My café")
        other_business = Business.objects.create(user=self.other, business_name="Other café")
        self.client.force_login(self.user)
        url = reverse("api-calendar-events", args=[business.pk])
        response = self.client.post(
            url,
            {"title": "Call supplier", "date": "2027-02-12", "note": "Ask about delivery"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 201)
        event = response.json()["event"]
        self.assertEqual(event["kind"], "user")
        self.assertEqual(event["date"], "2027-02-12")

        detail = reverse("api-calendar-event-detail", args=[business.pk, event["id"]])
        response = self.client.patch(
            detail,
            {"title": "Supplier meeting"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["event"]["title"], "Supplier meeting")

        foreign = reverse("api-calendar-event-detail", args=[other_business.pk, event["id"]])
        self.assertEqual(self.client.delete(foreign).status_code, 404)
        self.assertEqual(self.client.delete(detail).status_code, 200)

    def test_personal_calendar_event_validates_date_and_title_limits(self):
        business = Business.objects.create(user=self.user, business_name="My café")
        self.client.force_login(self.user)
        url = reverse("api-calendar-events", args=[business.pk])
        response = self.client.post(
            url,
            {"title": "x" * 61, "date": "2027-02-30"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)

    def test_license_reminder_preference_is_owner_scoped_and_updates_record(self):
        authority = Authority.objects.create(code="TEST", name_en="Test authority", name_ar="جهة اختبار")
        service = GovernmentService.objects.create(
            code="TEST_LICENSE",
            name_en="Test license",
            name_ar="ترخيص اختبار",
            authority=authority,
            expiry_tracking_available=True,
        )
        business = Business.objects.create(user=self.user, business_name="My café")
        license_record = LicenseRecord.objects.create(
            business=business,
            government_service=service,
            license_type="Test license",
            expiry_date="2027-04-05",
        )
        self.client.force_login(self.user)
        response = self.client.patch(
            reverse("api-license-detail", args=[license_record.pk]),
            {"reminder_enabled": False},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(response.json()["license"]["reminder_enabled"])
        license_record.refresh_from_db()
        self.assertFalse(license_record.reminder_enabled)

        foreign = LicenseRecord.objects.create(
            business=Business.objects.create(user=self.other, business_name="Other café"),
            government_service=service,
            license_type="Private license",
            expiry_date="2027-04-05",
        )
        response = self.client.patch(
            reverse("api-license-detail", args=[foreign.pk]),
            {"reminder_enabled": True},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 404)

    @patch("core.Services.pathway_persistence.generate_business_pathway")
    def test_saved_pathway_reads_and_progress_updates(self, generator):
        business = Business.objects.create(user=self.user, business_name="My café")
        profile = BusinessProfile.objects.create(
            business=business,
            applicant_type="INDIVIDUAL",
            business_structure="NEW",
            operating_model="PHYSICAL",
        )
        authority = Authority.objects.create(code="PATH_TEST", name_en="Test authority", name_ar="جهة اختبار")
        GovernmentService.objects.create(
            code="PATH_TEST_SERVICE",
            name_en="Test service",
            name_ar="خدمة اختبار",
            authority=authority,
            mandatory_status="REQUIRED",
            applicability="ALWAYS",
        )
        generator.return_value = {
            "steps": [{
                "order": 1,
                "service_code": "PATH_TEST_SERVICE",
                "service_name_ar": "خدمة اختبار",
                "service_name_en": "Test service",
                "mandatory_status": "REQUIRED",
                "official_url": None,
                "step_type": "SERVICE",
                "warnings": [],
            }],
            "unknown_services": [],
            "not_applicable_services": [],
            "missing_dependencies": [],
            "has_unresolved_dependencies": False,
        }
        self.client.force_login(self.user)
        url = reverse("api-business-pathway", args=[business.pk])
        response = self.client.post(url, {}, content_type="application/json")
        self.assertEqual(response.status_code, 200, response.content)
        step_id = response.json()["pathway"]["steps"][0]["id"]
        self.assertEqual(response.json()["pathway"]["businessId"], business.pk)

        response = self.client.patch(
            reverse("api-pathway-step-update", args=[business.pk, step_id]),
            {"status": "IN_PROGRESS"},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        response = self.client.patch(
            reverse("api-pathway-step-update", args=[business.pk, step_id]),
            {"status": "COMPLETED", "confirmed": True},
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["pathway"]["steps"][0]["progress"]["state"], "completed")


class QuestionnaireApiIntegrationTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="questionnaire-api-owner@example.test",
            password="Strong-test-password-927!",
        )
        self.business = Business.objects.create(
            user=self.user,
            business_name="Questionnaire API Cafe",
        )
        self.profile = BusinessProfile.objects.create(
            business=self.business,
            applicant_type="INDIVIDUAL",
            business_structure="NEW",
            operating_model="PHYSICAL",
        )
        self.url = reverse(
            "api-business-questionnaire",
            args=[self.business.pk],
        )
        self.client.force_login(self.user)

    def make_question(self, code, question_type="SINGLE", display_order=1):
        return Question.objects.create(
            code=code,
            text_ar=code,
            text_en=code,
            question_type=question_type,
            is_required=True,
            is_active=True,
            display_order=display_order,
            scope="GENERAL",
        )

    def make_option(self, question, code):
        return QuestionOption.objects.create(
            question=question,
            code=code,
            label_ar=code,
            label_en=code,
            value=code,
            display_order=1,
            is_active=True,
        )

    def test_questionnaire_api_reads_and_persists_answer(self):
        parent = self.make_question("API_PARENT")
        option = self.make_option(parent, "YES")

        initial = self.client.get(self.url)
        self.assertEqual(initial.status_code, 200, initial.content)
        self.assertIn(
            "API_PARENT",
            {item["code"] for item in initial.json()["schema"]["questions"]},
        )

        saved = self.client.put(
            self.url,
            {"answers": [{"question": "API_PARENT", "value": "YES"}]},
            content_type="application/json",
        )
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(
            saved.json()["draft"]["answers"]["API_PARENT"],
            "YES",
        )
        answer = BusinessAnswer.objects.get(
            business_profile=self.profile,
            question=parent,
        )
        self.assertEqual(answer.selected_option_id, option.pk)

        reloaded = self.client.get(self.url)
        self.assertEqual(reloaded.status_code, 200, reloaded.content)
        self.assertEqual(
            reloaded.json()["draft"]["answers"]["API_PARENT"],
            "YES",
        )

    def test_questionnaire_api_recalculates_visibility_and_removes_hidden_answer(self):
        parent = self.make_question("API_VISIBILITY_PARENT", display_order=1)
        yes_option = self.make_option(parent, "YES")
        self.make_option(parent, "NO")
        child = self.make_question(
            "API_VISIBILITY_CHILD",
            question_type="TEXT",
            display_order=2,
        )
        rule = QuestionRule.objects.create(
            target_question=child,
            logic="ALL",
            is_active=True,
        )
        RuleCondition.objects.create(
            rule=rule,
            source="ANSWER",
            depends_on_question=parent,
            operator="EQUALS",
            expected_value="YES",
        )

        initial = self.client.get(self.url)
        self.assertEqual(initial.status_code, 200, initial.content)
        self.assertNotIn(
            child.code,
            {item["code"] for item in initial.json()["schema"]["questions"]},
        )

        shown = self.client.put(
            self.url,
            {"answers": [{"question": parent.code, "value": "YES"}]},
            content_type="application/json",
        )
        self.assertEqual(shown.status_code, 200, shown.content)
        self.assertIn(
            child.code,
            {item["code"] for item in shown.json()["schema"]["questions"]},
        )
        self.assertEqual(
            BusinessAnswer.objects.get(
                business_profile=self.profile,
                question=parent,
            ).selected_option_id,
            yes_option.pk,
        )

        child_saved = self.client.put(
            self.url,
            {"answers": [{"question": child.code, "value": "Cafe premises"}]},
            content_type="application/json",
        )
        self.assertEqual(child_saved.status_code, 200, child_saved.content)
        self.assertEqual(
            BusinessAnswer.objects.get(
                business_profile=self.profile,
                question=child,
            ).text_value,
            "Cafe premises",
        )

        hidden = self.client.put(
            self.url,
            {"answers": [{"question": parent.code, "value": "NO"}]},
            content_type="application/json",
        )
        self.assertEqual(hidden.status_code, 200, hidden.content)
        self.assertNotIn(
            child.code,
            {item["code"] for item in hidden.json()["schema"]["questions"]},
        )
        self.assertFalse(
            BusinessAnswer.objects.filter(
                business_profile=self.profile,
                question=child,
            ).exists()
        )
