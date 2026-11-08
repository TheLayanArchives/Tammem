# Generated for the Business Timeline feature.
import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0039_regulatory_applicability_validation"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="BusinessTimelineEvent",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("event_type", models.CharField(choices=[
                    ("BUSINESS_CREATED", "Business created"),
                    ("PATHWAY_GENERATED", "Pathway generated"),
                    ("PATHWAY_UPDATED", "Pathway updated"),
                    ("PATHWAY_STEP_COMPLETED", "Pathway step completed"),
                    ("PATHWAY_STEP_REOPENED", "Pathway step reopened"),
                    ("LICENSE_ADDED", "License added"),
                    ("LICENSE_UPDATED", "License updated"),
                    ("DOCUMENT_UPLOADED", "Document uploaded"),
                    ("DOCUMENT_UPDATED", "Document updated"),
                    ("DOCUMENT_DELETED", "Document deleted"),
                    ("COMPLIANCE_EVENT_CREATED", "Compliance event created"),
                    ("COMPLIANCE_EVENT_RESOLVED", "Compliance event resolved"),
                ], max_length=40)),
                ("category", models.CharField(choices=[
                    ("BUSINESS", "Business"),
                    ("PATHWAY", "Pathway"),
                    ("LICENSE", "License"),
                    ("DOCUMENT", "Document"),
                    ("COMPLIANCE", "Compliance"),
                ], max_length=20)),
                ("occurred_at", models.DateTimeField()),
                ("origin", models.CharField(choices=[
                    ("USER_ACTION", "User action"),
                    ("SYSTEM", "System"),
                    ("ADMIN_ACTION", "Administrator action"),
                ], max_length=20)),
                ("is_historical", models.BooleanField(default=False)),
                ("source_type", models.CharField(choices=[
                    ("BUSINESS", "Business"),
                    ("PATHWAY_CHANGE_LOG", "Pathway change log"),
                    ("LICENSE_RECORD", "License record"),
                    ("BUSINESS_DOCUMENT", "Business document"),
                    ("COMPLIANCE_EVENT", "Compliance event"),
                ], max_length=30)),
                ("source_identifier", models.CharField(max_length=100)),
                ("source_event_key", models.CharField(max_length=255)),
                ("title_en", models.CharField(max_length=250)),
                ("title_ar", models.CharField(max_length=250)),
                ("description_en", models.CharField(max_length=500)),
                ("description_ar", models.CharField(max_length=500)),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("destination", models.JSONField(blank=True, default=dict)),
                ("actor", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="business_timeline_events", to=settings.AUTH_USER_MODEL)),
                ("business", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="timeline_events", to="core.business")),
            ],
            options={
                "ordering": ["-occurred_at", "-id"],
                "indexes": [
                    models.Index(fields=["business", "-occurred_at", "-id"], name="timeline_business_time_idx"),
                    models.Index(fields=["business", "category", "-occurred_at"], name="timeline_business_category_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(fields=("business", "source_event_key"), name="unique_business_timeline_source_event"),
                ],
            },
        ),
    ]
