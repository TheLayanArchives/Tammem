from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import PermissionDenied
from django.test import TestCase, override_settings
from django.utils import timezone

from core.models import (
    Activity,
    Authority,
    Business,
    BusinessProfile,
    ComplianceEvent,
    GovernmentService,
    Industry,
    Pathway,
    PathwayStep,
    PathwayVersion,
    Reminder,
)
from core.Services.next_best_action import get_business_next_best_actions


class NextBestActionTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.owner = User.objects.create_user(username="nba_owner")
        self.other = User.objects.create_user(username="nba_other")
        self.business = Business.objects.create(
            user=self.owner,
            business_name="Manufacturing business",
        )
        industry = Industry.objects.create(
            code="INDUSTRY_MANUFACTURING",
            name_en="Manufacturing",
            name_ar="التصنيع",
        )
        self.activity = Activity.objects.create(
            industry=industry,
            code="ACTIVITY_FOOD_MANUFACTURING",
            name_en="Food manufacturing",
            name_ar="تصنيع الأغذية",
        )
        self.profile = BusinessProfile.objects.create(
            business=self.business,
            applicant_type="INDIVIDUAL",
            business_structure="SOLE_ESTABLISHMENT",
            operating_model="PHYSICAL",
            activity=self.activity,
        )
        self.authority = Authority.objects.create(
            code="NBA_AUTHORITY",
            name_en="Test authority",
            name_ar="جهة اختبار",
        )
        self.today = timezone.localdate()
        self.pathway = Pathway.objects.create(
            business_profile=self.profile,
            status=Pathway.Status.ACTIVE,
        )
        self.services = {}
        for code in ("STEP_ONE", "STEP_TWO", "STEP_BLOCKED", "STEP_SKIPPED", "STEP_DONE", "STEP_UNKNOWN"):
            self.services[code] = GovernmentService.objects.create(
                code=code,
                name_en=f"{code.replace('_', ' ').title()} service",
                name_ar=f"خدمة {code}",
                authority=self.authority,
            )
        self.current_version = self.create_version(2)
        self.old_version = self.create_version(1)
        self.pathway.current_version = self.current_version
        self.pathway.save(update_fields=["current_version", "updated_at"])
        self.client.force_login(self.owner)

    def create_version(self, number, *, missing_dependencies=None, include_snapshot=True):
        snapshot = (
            {
                "steps": [],
                "missing_dependencies": missing_dependencies or [],
                "has_unresolved_dependencies": bool(missing_dependencies),
            }
            if include_snapshot
            else {}
        )
        return PathwayVersion.objects.create(
            pathway=self.pathway,
            version_number=number,
            profile_version=self.profile.profile_version,
            reason=PathwayVersion.Reason.INITIAL if number == 1 else PathwayVersion.Reason.PROFILE_CHANGED,
            generation_snapshot=snapshot,
            generation_hash=f"{number:064d}",
        )

    def add_step(self, version, code, order, status=PathwayStep.Status.NOT_STARTED, warnings=None):
        step = PathwayStep.objects.create(
            version=version,
            service=self.services[code],
            order=order,
            status=status,
            mandatory_status=(
                "OPTIONAL" if status == PathwayStep.Status.SKIPPED else "REQUIRED"
            ),
            step_type="SERVICE",
            service_code_snapshot=code,
            service_name_en_snapshot=f"{code.replace('_', ' ').title()} service",
            service_name_ar_snapshot=f"خدمة {code}",
            warnings=warnings or [],
        )
        snapshot = version.generation_snapshot
        if isinstance(snapshot, dict) and isinstance(snapshot.get("steps"), list):
            snapshot["steps"].append({"service_code": code, "order": order})
            version.generation_snapshot = snapshot
            version.save(update_fields=["generation_snapshot"])
        return step

    def radar_result(self, updates=()):
        return {"as_of": self.today.isoformat(), "business_id": self.business.pk, "updates": list(updates)}

    def radar_update(self, update_id, *, applicability="APPLIES", effective="ACTIVE", days=0):
        effective_date = self.today + timedelta(days=days)
        return {
            "id": update_id,
            "reference_code": f"RADAR-{update_id}",
            "revision": 1,
            "title": "تحديث رسمي",
            "summary": "Review curated official information.",
            "applicability_status": applicability,
            "effective_status": effective,
            "effective_from": effective_date.isoformat(),
            "uncertainty_label": "UNCERTAIN" if applicability == "NEEDS_CLARIFICATION" else "CONFIRMED",
            "source": {"review_status": "VERIFIED"},
            "explanations": ["Please clarify the missing information."],
        }

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_only_current_pathway_version_is_used_and_confirmed_step_is_suggested(self, radar):
        radar.return_value = self.radar_result()
        old = self.add_step(self.old_version, "STEP_DONE", 1)
        self.add_step(self.current_version, "STEP_ONE", 1)
        result = get_business_next_best_actions(
            actor=self.owner,
            business_id=self.business.pk,
            today=self.today,
        )
        actions = result["recommendations"]
        self.assertEqual(result["pathway_version"], 2)
        pathway_actions = [item for item in actions if item["category"] == "PATHWAY_STEP"]
        self.assertEqual(len(pathway_actions), 1)
        self.assertEqual(pathway_actions[0]["related_record"]["id"], PathwayStep.objects.get(
            version=self.current_version,
            service=self.services["STEP_ONE"],
        ).pk)
        self.assertNotEqual(pathway_actions[0]["related_record"]["id"], old.pk)
        self.assertEqual(pathway_actions[0]["readiness"], "ACTIONABLE_FROM_SAVED_PATHWAY")
        self.assertIn("does not establish a legal dependency", pathway_actions[0]["explanation"])

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_first_unfinished_step_is_unknown_when_dependency_snapshot_is_incomplete(self, radar):
        radar.return_value = self.radar_result()
        step = self.add_step(self.current_version, "STEP_ONE", 1)
        snapshot = self.current_version.generation_snapshot
        snapshot.pop("has_unresolved_dependencies")
        self.current_version.generation_snapshot = snapshot
        self.current_version.save(update_fields=["generation_snapshot"])

        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        self.assertFalse(any(item["category"] == "PATHWAY_STEP" for item in result["recommendations"]))
        clarification = next(item for item in result["recommendations"] if item["category"] == "PATHWAY_CLARIFICATION")
        self.assertEqual(clarification["related_record"]["id"], step.pk)
        self.assertEqual(clarification["readiness"], "NEEDS_CLARIFICATION")

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_unrecognized_saved_step_status_is_not_treated_as_actionable(self, radar):
        radar.return_value = self.radar_result()
        step = self.add_step(self.current_version, "STEP_ONE", 1, status="UNRECOGNIZED")
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        self.assertFalse(any(item["category"] == "PATHWAY_STEP" for item in result["recommendations"]))
        clarification = next(item for item in result["recommendations"] if item["category"] == "PATHWAY_CLARIFICATION")
        self.assertEqual(clarification["related_record"]["id"], step.pk)
        self.assertEqual(clarification["readiness"], "NEEDS_CLARIFICATION")

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_saved_dependency_warning_and_missing_snapshot_produce_clarification(self, radar):
        radar.return_value = self.radar_result()
        warned = self.add_step(
            self.current_version,
            "STEP_ONE",
            1,
            warnings=["Unresolved prerequisite: NOT_SAVED"],
        )
        self.current_version.generation_snapshot["missing_dependencies"] = [["STEP_ONE", "NOT_SAVED"]]
        self.current_version.generation_snapshot["has_unresolved_dependencies"] = True
        self.current_version.save(update_fields=["generation_snapshot"])
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        clarification = next(item for item in result["recommendations"] if item["category"] == "PATHWAY_CLARIFICATION")
        self.assertEqual(clarification["related_record"]["id"], warned.pk)
        self.assertEqual(clarification["readiness"], "NEEDS_CLARIFICATION")
        self.assertEqual(clarification["priority"], "LOW")
        self.assertFalse(any(item["category"] == "PATHWAY_STEP" for item in result["recommendations"]))

        self.current_version.generation_snapshot = {}
        self.current_version.save(update_fields=["generation_snapshot"])
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        self.assertTrue(any(item["readiness"] == "NEEDS_CLARIFICATION" for item in result["recommendations"]))

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_completed_skipped_and_blocked_steps_are_not_actionable(self, radar):
        radar.return_value = self.radar_result()
        for index, (code, status) in enumerate([
            ("STEP_DONE", PathwayStep.Status.COMPLETED),
            ("STEP_SKIPPED", PathwayStep.Status.SKIPPED),
            ("STEP_BLOCKED", PathwayStep.Status.BLOCKED),
        ], start=1):
            self.add_step(self.current_version, code, index, status=status)
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        self.assertFalse(any(item["category"] == "PATHWAY_STEP" for item in result["recommendations"]))
        blocked = [item for item in result["recommendations"] if item["readiness"] == "BLOCKED"]
        self.assertEqual(len(blocked), 1)
        self.assertEqual(blocked[0]["related_record"]["service_code"], "STEP_BLOCKED")

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_steps_after_incomplete_prior_steps_are_not_assumed_ready(self, radar):
        radar.return_value = self.radar_result()
        first = self.add_step(self.current_version, "STEP_ONE", 1)
        later = self.add_step(self.current_version, "STEP_TWO", 2)
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        by_category = {item["category"]: item for item in result["recommendations"]}
        self.assertEqual(by_category["PATHWAY_STEP"]["related_record"]["id"], first.pk)
        self.assertEqual(by_category["PATHWAY_CLARIFICATION"]["related_record"]["id"], later.pk)

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_compliance_priority_and_open_status_filtering(self, radar):
        radar.return_value = self.radar_result()
        dates = [self.today - timedelta(days=1), self.today + timedelta(days=7), self.today + timedelta(days=20), self.today + timedelta(days=31)]
        events = [
            ComplianceEvent.objects.create(business=self.business, due_date=dates[0]),
            ComplianceEvent.objects.create(business=self.business, due_date=dates[1]),
            ComplianceEvent.objects.create(business=self.business, due_date=dates[2]),
            ComplianceEvent.objects.create(business=self.business, due_date=dates[3]),
            ComplianceEvent.objects.create(business=self.business, due_date=self.today, status=ComplianceEvent.Status.COMPLETED),
            ComplianceEvent.objects.create(business=self.business, due_date=self.today, status=ComplianceEvent.Status.CANCELLED),
        ]
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        recommendations = [item for item in result["recommendations"] if item["category"] == "COMPLIANCE_DEADLINE"]
        by_event = {item["related_record"]["id"]: item for item in recommendations}
        self.assertEqual(by_event[events[0].pk]["priority"], "HIGH")
        self.assertEqual(by_event[events[1].pk]["priority"], "HIGH")
        self.assertEqual(by_event[events[2].pk]["priority"], "MEDIUM")
        self.assertNotIn(events[3].pk, by_event)
        self.assertNotIn(events[4].pk, by_event)
        self.assertNotIn(events[5].pk, by_event)

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_regulatory_recommendations_are_informational_and_never_deadlines(self, radar):
        radar.return_value = self.radar_result([
            self.radar_update(1, applicability="APPLIES", effective="UPCOMING", days=5),
            self.radar_update(2, applicability="NEEDS_CLARIFICATION", effective="ACTIVE"),
            self.radar_update(3, applicability="NOT_APPLICABLE"),
            self.radar_update(4, applicability="APPLIES", effective="EXPIRED"),
        ])
        result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        recommendations = [item for item in result["recommendations"] if item["category"].startswith("REGULATORY")]
        self.assertEqual(len(recommendations), 2)
        applicable, clarification = recommendations
        self.assertEqual(applicable["priority"], "MEDIUM")
        self.assertEqual(applicable["readiness"], "INFORMATIONAL_REVIEW")
        self.assertIsNone(applicable["deadline"])
        self.assertEqual(applicable["effective_date"], (self.today + timedelta(days=5)).isoformat())
        self.assertIn("informational", applicable["explanation"].lower())
        self.assertEqual(clarification["readiness"], "NEEDS_CLARIFICATION")
        self.assertEqual(clarification["priority"], "LOW")
        self.assertIsNone(clarification["deadline"])
        self.assertNotIn("noncompliant", applicable["description"].lower())

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_deduplication_and_stable_ordering(self, radar):
        radar.return_value = self.radar_result([
            self.radar_update(8, applicability="APPLIES", effective="ACTIVE"),
            self.radar_update(8, applicability="NEEDS_CLARIFICATION", effective="ACTIVE"),
        ])
        event = ComplianceEvent.objects.create(business=self.business, due_date=self.today + timedelta(days=2))
        Reminder.objects.create(
            business=self.business,
            compliance_event=event,
            lead_days=7,
            scheduled_for=self.today,
        )
        first = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        second = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        first_ids = [item["id"] for item in first["recommendations"]]
        second_ids = [item["id"] for item in second["recommendations"]]
        self.assertEqual(first_ids, second_ids)
        self.assertEqual(len(first_ids), len(set(first_ids)))
        self.assertEqual(first["recommendations"][0]["category"], "COMPLIANCE_DEADLINE")
        regulatory = [item for item in first["recommendations"] if item["related_record"]["type"] == "REGULATORY_UPDATE"]
        self.assertEqual(len(regulatory), 1)
        self.assertEqual(regulatory[0]["category"], "REGULATORY_CLARIFICATION")
        self.assertEqual(
            len([item for item in first["recommendations"] if item["related_record"]["type"] == "COMPLIANCE_EVENT"]),
            1,
        )

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_language_and_industry_agnostic_pathway_content(self, radar):
        radar.return_value = self.radar_result([
            self.radar_update(21, applicability="APPLIES", effective="ACTIVE"),
        ])
        self.add_step(self.current_version, "STEP_ONE", 1)
        english = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today, language="en")
        arabic = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today, language="ar")
        self.assertIn("Food manufacturing", self.activity.name_en)
        self.assertIn("Step One", english["recommendations"][0]["title"])
        self.assertTrue(any("خدمة" in item["title"] for item in arabic["recommendations"]))
        self.assertTrue(any(item["title"] == "تحديث رسمي" for item in arabic["recommendations"]))

        second_owner = get_user_model().objects.create_user(username="nba_retail_owner")
        second_business = Business.objects.create(user=second_owner, business_name="Retail business")
        retail_industry = Industry.objects.create(
            code="INDUSTRY_RETAIL",
            name_en="Retail",
            name_ar="التجزئة",
        )
        retail_activity = Activity.objects.create(
            industry=retail_industry,
            code="ACTIVITY_RETAIL",
            name_en="Retail trade",
            name_ar="تجارة التجزئة",
        )
        retail_profile = BusinessProfile.objects.create(
            business=second_business,
            applicant_type="INDIVIDUAL",
            business_structure="SOLE_ESTABLISHMENT",
            operating_model="PHYSICAL",
            activity=retail_activity,
        )
        retail_pathway = Pathway.objects.create(business_profile=retail_profile)
        retail_version = PathwayVersion.objects.create(
            pathway=retail_pathway,
            version_number=1,
            profile_version=retail_profile.profile_version,
            reason=PathwayVersion.Reason.INITIAL,
            generation_snapshot={
                "steps": [{"service_code": "STEP_TWO", "order": 1}],
                "missing_dependencies": [],
                "has_unresolved_dependencies": False,
            },
            generation_hash="b" * 64,
        )
        retail_pathway.current_version = retail_version
        retail_pathway.save(update_fields=["current_version", "updated_at"])
        PathwayStep.objects.create(
            version=retail_version,
            service=self.services["STEP_TWO"],
            order=1,
            status=PathwayStep.Status.NOT_STARTED,
            mandatory_status="REQUIRED",
            step_type="SERVICE",
            service_code_snapshot="STEP_TWO",
            service_name_en_snapshot="Retail permit",
            service_name_ar_snapshot="تصريح التجزئة",
        )
        radar.return_value = {"as_of": self.today.isoformat(), "business_id": second_business.pk, "updates": []}
        other_activity_result = get_business_next_best_actions(
            actor=second_owner,
            business_id=second_business.pk,
            today=self.today,
        )
        self.assertEqual(other_activity_result["recommendations"][0]["category"], "PATHWAY_STEP")
        self.assertEqual(other_activity_result["recommendations"][0]["related_record"]["service_code"], "STEP_TWO")

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_empty_state_and_owner_authorization(self, radar):
        radar.return_value = self.radar_result()
        self.pathway.current_version = None
        self.pathway.save(update_fields=["current_version", "updated_at"])
        self.assertEqual(
            get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)["recommendations"],
            [],
        )
        with self.assertRaises(PermissionDenied):
            get_business_next_best_actions(actor=self.other, business_id=self.business.pk, today=self.today)
        self.client.logout()
        self.assertEqual(
            self.client.get(f"/api/businesses/{self.business.pk}/next-best-action/").status_code,
            401,
        )
        self.client.force_login(self.other)
        self.assertEqual(
            self.client.get(f"/api/businesses/{self.business.pk}/next-best-action/").status_code,
            404,
        )
        self.client.force_login(self.owner)
        self.assertEqual(
            self.client.get(f"/api/businesses/{self.business.pk}/next-best-action/?language=fr").status_code,
            400,
        )

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_api_returns_recommendations_and_structured_destinations(self, radar):
        radar.return_value = self.radar_result()
        event = ComplianceEvent.objects.create(business=self.business, due_date=self.today)
        response = self.client.get(f"/api/businesses/{self.business.pk}/next-best-action/?language=en")
        self.assertEqual(response.status_code, 200)
        recommendation = response.json()["recommendations"][0]
        self.assertEqual(recommendation["related_record"]["id"], event.pk)
        self.assertEqual(recommendation["destination"]["type"], "COMPLIANCE_CALENDAR")
        self.assertEqual(recommendation["deadline"], self.today.isoformat())

    @patch("core.Services.next_best_action.get_business_regulatory_radar")
    def test_priority_windows_are_configurable(self, radar):
        radar.return_value = self.radar_result()
        event = ComplianceEvent.objects.create(business=self.business, due_date=self.today + timedelta(days=10))
        with override_settings(
            NEXT_BEST_ACTION_COMPLIANCE_HIGH_DAYS=14,
            NEXT_BEST_ACTION_COMPLIANCE_MEDIUM_DAYS=20,
        ):
            result = get_business_next_best_actions(actor=self.owner, business_id=self.business.pk, today=self.today)
        item = next(item for item in result["recommendations"] if item["related_record"].get("id") == event.pk)
        self.assertEqual(item["priority"], "HIGH")
