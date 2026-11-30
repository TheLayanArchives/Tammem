from django.db import migrations


PILOT_ACTIVITY_CODE = "CAFE_A"


def seed_pilot_catalog_and_visibility(apps, schema_editor):
    Question = apps.get_model("core", "Question")
    QuestionOption = apps.get_model("core", "QuestionOption")
    Activity = apps.get_model("core", "Activity")
    Location = apps.get_model("core", "Location")
    QuestionRule = apps.get_model("core", "QuestionRule")
    RuleCondition = apps.get_model("core", "RuleCondition")
    db = schema_editor.connection.alias

    q019 = Question.objects.using(db).filter(code="Q019").first()
    activity = Activity.objects.using(db).filter(
        code=PILOT_ACTIVITY_CODE,
        is_active=True,
    ).first()
    if q019 and activity:
        QuestionOption.objects.using(db).update_or_create(
            question=q019,
            code=activity.code,
            defaults={
                "label_en": activity.name_en,
                "label_ar": activity.name_ar or activity.name_en,
                "value": activity.code,
                "display_order": 1,
                "is_active": True,
            },
        )

    q036 = Question.objects.using(db).filter(code="Q036").first()
    if q036:
        locations = Location.objects.using(db).order_by("id")
        for order, location in enumerate(locations, 1):
            QuestionOption.objects.using(db).update_or_create(
                question=q036,
                code=f"LOCATION_{location.pk}",
                defaults={
                    "label_en": f"{location.city_name_en}, {location.region_name_en}",
                    "label_ar": f"{location.city_name_ar}، {location.region_name_ar}",
                    "value": str(location.pk),
                    "display_order": order,
                    "is_active": True,
                },
            )

    # These questions are relevant only after the preceding answer makes
    # their scenario applicable. Existing active rules are preserved.
    conditional_questions = {
        "Q011": ("ALL", [("Q010", "EQUALS", "true")]),
        "Q021": ("ALL", [("Q020", "EQUALS", "true")]),
        "Q023": ("ALL", [("Q022", "EQUALS", "true")]),
        "Q024": ("ALL", [("Q022", "EQUALS", "true")]),
        "Q025": ("ALL", [("Q023", "EQUALS", "true")]),
    }
    for target_code, (logic, conditions) in conditional_questions.items():
        target = Question.objects.using(db).filter(code=target_code).first()
        if not target or target.rules.using(db).filter(is_active=True).exists():
            continue
        dependencies = {
            code: Question.objects.using(db).filter(code=code).first()
            for code, _, _ in conditions
        }
        if any(question is None for question in dependencies.values()):
            continue
        rule = QuestionRule.objects.using(db).create(
            target_question=target,
            logic=logic,
            is_active=True,
        )
        RuleCondition.objects.using(db).bulk_create([
            RuleCondition(
                rule=rule,
                source="ANSWER",
                depends_on_question=dependencies[code],
                operator=operator,
                expected_value=expected,
            )
            for code, operator, expected in conditions
        ])


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0043_alter_businessprofile_has_ecommerce_and_more"),
    ]

    operations = [
        migrations.RunPython(
            seed_pilot_catalog_and_visibility,
            migrations.RunPython.noop,
        ),
    ]
