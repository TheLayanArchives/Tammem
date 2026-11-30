from django.db import migrations


def make_q061_optional(apps, schema_editor):
    Question = apps.get_model("core", "Question")
    Question.objects.using(schema_editor.connection.alias).filter(code="Q061").update(
        required_mode="NO",
        is_required=False,
    )


def restore_q061_required(apps, schema_editor):
    Question = apps.get_model("core", "Question")
    Question.objects.using(schema_editor.connection.alias).filter(code="Q061").update(
        required_mode="YES",
        is_required=True,
    )


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0045_otp_ip_rate_limit_bucket"),
    ]

    operations = [
        migrations.RunPython(make_q061_optional, restore_q061_required),
    ]
