import uuid

from django.conf import settings
from django.db import models, router, transaction

from core.storage import private_document_storage


class Business(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="businesses",
    )

    business_name = models.CharField(
        max_length=200,
        blank=True,
    )

    status = models.CharField(
        max_length=30,
        default="DRAFT",
    )

    email_reminders_enabled = models.BooleanField(
        default=False,
        help_text=(
            "The owner has opted in to renewal reminder emails for this "
            "business. Email delivery is not enabled yet."
        ),
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    def __str__(self):
        return self.business_name or f"Business {self.pk}"

    def save(self, *args, **kwargs):
        if not self._state.adding:
            return super().save(*args, **kwargs)
        using = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        kwargs["using"] = using
        with transaction.atomic(using=using):
            result = super().save(*args, **kwargs)
            from core.Services.business_timeline import record_business_timeline_event

            record_business_timeline_event(
                business_id=self.pk,
                business=self,
                event_type="BUSINESS_CREATED",
                source_type="BUSINESS",
                source_identifier=str(self.pk),
                origin="SYSTEM",
                occurred_at=self.created_at,
                destination={"type": "BUSINESS", "business_id": self.pk},
                using=using,
            )
        return result

class BusinessProfile(models.Model):
    business = models.OneToOneField(
        Business,
        on_delete=models.CASCADE,
        related_name="profile",
    )

    applicant_type = models.CharField(max_length=40)

    is_adult = models.BooleanField(null=True, blank=True)
    is_government_employee = models.BooleanField(null=True, blank=True)

    nationality_country_code = models.CharField(
        max_length=2,
        null=True,
        blank=True,
    )

    saudi_status = models.CharField(
        max_length=40,
        null=True,
        blank=True,
    )

    has_investment_registration = models.BooleanField(
        null=True,
        blank=True,
    )

    business_structure = models.CharField(max_length=30)

    company_form = models.CharField(
        max_length=40,
        null=True,
        blank=True,
    )

    operating_model = models.CharField(max_length=40)

    has_ecommerce = models.BooleanField(null=True, blank=True, default=None)

    has_employees = models.BooleanField(null=True, blank=True, default=None)

    has_non_saudi_employees = models.BooleanField(
        null=True,
        blank=True,
    )

    direct_importer = models.BooleanField(
        null=True,
        blank=True,
    )

    is_manufacturer = models.BooleanField(null=True, blank=True, default=None)

    needs_sector_license = models.BooleanField(
        null=True,
        blank=True,
    )

    expected_taxable_revenue_band = models.CharField(
        max_length=30,
        choices=[
            ("LOW", "SAR 187,500 or less"),
            (
                "MEDIUM",
                "Above SAR 187,500 and below SAR 375,000",
            ),
            ("HIGH", "SAR 375,000 or more"),
        ],
        null=True,
        blank=True,
    )

    profile_version = models.PositiveIntegerField(default=1)

    updated_at = models.DateTimeField(auto_now=True)

    location = models.ForeignKey(
        "Location",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="business_profiles",
    )

    activity = models.ForeignKey(
        "Activity",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="business_profiles",
    )


class Location(models.Model):
    region_name_ar = models.CharField(max_length=120)
    region_name_en = models.CharField(max_length=120)

    city_name_ar = models.CharField(max_length=120)
    city_name_en = models.CharField(max_length=120)

    municipality_code = models.CharField(
        max_length=80,
        null=True,
        blank=True,
    )

    def __str__(self):
        return self.city_name_en

class Industry(models.Model):
    code = models.CharField(
        max_length=80,
        unique=True,
    )

    name_ar = models.CharField(max_length=200)
    name_en = models.CharField(max_length=200)

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name_en

class Activity(models.Model):
    industry = models.ForeignKey(
        Industry,
        on_delete=models.PROTECT,
        related_name="activities",
    )

    code = models.CharField(
        max_length=80,
        unique=True,
    )

    name_ar = models.CharField(max_length=200)
    name_en = models.CharField(max_length=200)

    parent_activity = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="child_activities",
    )

    official_activity_code = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name_en

class Question(models.Model):
    code = models.CharField(
        max_length=100,
        unique=True,
    )

    text_ar = models.TextField()
    text_en = models.TextField()

    QUESTION_TYPES = [
        ("BOOLEAN", "Yes / No"),
        ("SINGLE", "Single choice"),
        ("MULTIPLE", "Multiple choice"),
        ("TEXT", "Text"),
        ("NUMBER", "Number"),
        ("DECIMAL", "Decimal"),
        ("DATE", "Date"),
    ]

    question_type = models.CharField(
        max_length=20,
        choices=QUESTION_TYPES,
    )
    
    # Original question type from Excel
    # Example: COUNTRY_SELECT, LOCATION_SELECT
    input_type = models.CharField(
        max_length=50,
        null=True,
        blank=True,
    )

    # Original required status from Excel
    REQUIRED_MODE_CHOICES = [
        ("YES", "Always required"),
        ("NO", "Optional"),
        ("CONDITIONAL", "Conditionally required"),
        (
            "DERIVED_CONDITIONAL",
            "Derived / Conditionally required",
        ),
    ]

    required_mode = models.CharField(
        max_length=30,
        choices=REQUIRED_MODE_CHOICES,
        null=True,
        blank=True,
    )


    help_text_ar = models.TextField(
        null=True,
        blank=True,
    )

    help_text_en = models.TextField(
        null=True,
        blank=True,
    )

    is_required = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    display_order = models.PositiveIntegerField(default=0)

    def __str__(self):
        return self.code
    scope = models.CharField(
    max_length=20,
    choices=[
        ("GENERAL", "General"),
        ("PROFILE", "Business Profile"),
        ("ACTIVITY", "Activity"),
    ],
    default="GENERAL",
    )
    activities = models.ManyToManyField(
        "Activity",
        blank=True,
        related_name="questions",
    )
  

class QuestionOption(models.Model):
    question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="options",
    )

    code = models.CharField(max_length=100)

    label_ar = models.CharField(max_length=200)
    label_en = models.CharField(max_length=200)

    value = models.CharField(max_length=200)

    display_order = models.PositiveIntegerField(default=0)

    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["question", "code"],
                name="unique_question_option_code",
            )
        ]
        ordering = ["display_order"]

    def __str__(self):
        return self.label_en

class BusinessAnswer(models.Model):
    business_profile = models.ForeignKey(
        BusinessProfile,
        on_delete=models.CASCADE,
        related_name="answers",
    )

    question = models.ForeignKey(
        Question,
        on_delete=models.PROTECT,
        related_name="business_answers",
    )

    selected_option = models.ForeignKey(
        QuestionOption,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="business_answers",
    )
    
    selected_options = models.ManyToManyField(
    QuestionOption,
    blank=True,
    related_name="multiple_business_answers",
   )


    text_value = models.TextField(
        null=True,
        blank=True,
    )

    boolean_value = models.BooleanField(
        null=True,
        blank=True,
    )

    integer_value = models.IntegerField(
        null=True,
        blank=True,
    )

    decimal_value = models.DecimalField(
        max_digits=15,
        decimal_places=2,
        null=True,
        blank=True,
    )

    date_value = models.DateField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["business_profile", "question"],
                name="unique_business_profile_question",
            )
        ]

    def __str__(self):
        return f"{self.business_profile} - {self.question}"

class QuestionRule(models.Model):
    target_question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="rules",
    )

    LOGIC_CHOICES = [
        ("ALL", "All conditions must match"),
        ("ANY", "Any condition can match"),
    ]

    logic = models.CharField(
        max_length=10,
        choices=LOGIC_CHOICES,
        default="ALL",
    )

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"Rule → {self.target_question.code}"

class RuleCondition(models.Model):
    rule = models.ForeignKey(
        QuestionRule,
        on_delete=models.CASCADE,
        related_name="conditions",
    )

    source = models.CharField(
        max_length=20,
        choices=[
            ("ANSWER", "Business Answer"),
            ("INDUSTRY", "Industry"),
            ("ACTIVITY", "Activity"),
        ],
        default="ANSWER",
    )

    depends_on_question = models.ForeignKey(
        Question,
        on_delete=models.CASCADE,
        related_name="rule_conditions",
        null=True,
        blank=True,
    )

    OPERATOR_CHOICES = [
        ("EQUALS", "Equals"),
        ("NOT_EQUALS", "Does not equal"),
        ("CONTAINS", "Contains"),
        ("GREATER_THAN", "Greater than"),
        ("LESS_THAN", "Less than"),
    ]

    operator = models.CharField(
        max_length=30,
        choices=OPERATOR_CHOICES,
    )

    expected_value = models.CharField(
        max_length=200,
    )

    def __str__(self):
        if self.source == "ANSWER" and self.depends_on_question:
            left_side = self.depends_on_question.code
        elif self.source == "INDUSTRY":
            left_side = "INDUSTRY"
        elif self.source == "ACTIVITY":
            left_side = "ACTIVITY"
        else:
            left_side = self.source

        return f"{left_side} {self.operator} {self.expected_value}"



# ============================================================
# Government Services
# ============================================================

class Authority(models.Model):
    # Unique code for each government authority
    code = models.CharField(max_length=50, unique=True)

    # Government authority names
    name_en = models.CharField(max_length=200)
    name_ar = models.CharField(max_length=200)

    def __str__(self):
        return self.name_en


class GovernmentService(models.Model):
    # Unique identifier for each government service
    code = models.CharField(max_length=50, unique=True)

    # Service names
    name_ar = models.CharField(max_length=255)
    name_en = models.CharField(max_length=255)

    # Service descriptions
    description_ar = models.TextField(blank=True)
    description_en = models.TextField(blank=True)

    # Government authority responsible for the service
    authority = models.ForeignKey(
        Authority,
        on_delete=models.PROTECT,
        related_name="services",
    )

    # Official government service URL
    official_url = models.URLField(
        blank=True,
        null=True,
    )

    # Whether the service is active
    is_active = models.BooleanField(default=True)

    # Default mandatory status
    MANDATORY_CHOICES = [
        ("REQUIRED", "Required"),
        ("OPTIONAL", "Optional"),
        ("CONDITIONAL", "Conditional"),
        ("UNDECIDED", "Undecided - Needs Review"),
    ]

    mandatory_status = models.CharField(
        max_length=20,
        choices=MANDATORY_CHOICES,
        default="OPTIONAL",
    )

    # Defines when the service should appear
    APPLICABILITY_CHOICES = [
        ("ALWAYS", "Always Applicable"),
        ("CONDITIONAL", "Conditionally Applicable"),
    ]

    applicability = models.CharField(
        max_length=20,
        choices=APPLICABILITY_CHOICES,
        default="CONDITIONAL",
    )

    expiry_tracking_available = models.BooleanField(
        default=False,
        help_text=(
            "Show users an optional expiry-date field when they record "
            "this service's license or permit."
        ),
    )

    def __str__(self):
        return f"{self.code} - {self.name_en}"


class ServiceRule(models.Model):
    # Government service associated with this rule
    service = models.ForeignKey(
        GovernmentService,
        on_delete=models.CASCADE,
        related_name="rules",
    )

    LOGIC_CHOICES = [
        ("ALL", "All conditions must match"),
        ("ANY", "At least one condition must match"),
    ]

    logic = models.CharField(
        max_length=10,
        choices=LOGIC_CHOICES,
        default="ALL",
    )

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"Rule {self.pk} - {self.service.code}"


class ServiceCondition(models.Model):
    SOURCE_CHOICES = [
        ("ANSWER", "Business Answer"),
        ("ACTIVITY", "Business Activity"),
        ("INDUSTRY", "Business Industry"),
        ("LOCATION", "Business Location"),
        ("PROFILE_FIELD", "Business Profile Field"),
    ]

    OPERATOR_CHOICES = [
        ("EQUALS", "Equals"),
        ("NOT_EQUALS", "Does not equal"),
        ("CONTAINS", "Contains"),
        ("GREATER_THAN", "Greater than"),
        ("LESS_THAN", "Less than"),
    ]

    # Rule that contains this condition
    rule = models.ForeignKey(
        ServiceRule,
        on_delete=models.CASCADE,
        related_name="conditions",
    )

    # Source of the value being evaluated
    source = models.CharField(
        max_length=20,
        choices=SOURCE_CHOICES,
    )

    # Used when source is ANSWER
    question = models.ForeignKey(
        Question,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="service_conditions",
    )

    # Used for location/profile fields
    field_name = models.CharField(
        max_length=50,
        null=True,
        blank=True,
    )

    operator = models.CharField(
        max_length=30,
        choices=OPERATOR_CHOICES,
    )

    expected_value = models.CharField(max_length=200)

    def clean(self):
        from django.core.exceptions import ValidationError

        super().clean()

        if self.source == "ANSWER":
            if not self.question_id:
                raise ValidationError({
                    "question": "Select a question for ANSWER conditions."
                })

            if self.field_name:
                raise ValidationError({
                    "field_name": "Leave this empty for ANSWER conditions."
                })

        else:
            if self.question_id:
                raise ValidationError({
                    "question": "Question is only allowed for ANSWER conditions."
                })

            if self.source == "LOCATION":
                allowed_fields = [
                    "city_name_en",
                    "region_name_en",
                    "municipality_code",
                ]

                if self.field_name not in allowed_fields:
                    raise ValidationError({
                        "field_name": "Select a supported location field."
                    })

            elif self.source == "PROFILE_FIELD":
                allowed_fields = [
                    "has_employees",
                    "has_ecommerce",
                    "direct_importer",
                    "is_manufacturer",
                    "expected_taxable_revenue_band",
                ]

                if self.field_name not in allowed_fields:
                    raise ValidationError({
                        "field_name": "Select a supported profile field."
                    })

            elif self.field_name:
                raise ValidationError({
                    "field_name": "Leave this empty for this source."
                })

    def __str__(self):
        return (
            f"{self.source} "
            f"{self.operator} "
            f"{self.expected_value}"
        )


class ServiceMandatoryRule(models.Model):
    # Service whose mandatory status depends on a condition
    service = models.ForeignKey(
        GovernmentService,
        on_delete=models.CASCADE,
        related_name="mandatory_rules",
    )

    RESULT_CHOICES = [
        ("REQUIRED", "Required"),
        ("OPTIONAL", "Optional"),
        ("NOT_REQUIRED", "Not Required"),
    ]

    result_status = models.CharField(
        max_length=20,
        choices=RESULT_CHOICES,
    )

    # Lower number means higher priority
    priority = models.PositiveIntegerField(default=10)

    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.service.code} - {self.result_status}"


class ServiceMandatoryCondition(models.Model):
    # The mandatory rule that owns this condition
    rule = models.ForeignKey(
        ServiceMandatoryRule,
        on_delete=models.CASCADE,
        related_name="conditions",
    )

    # BusinessProfile field used in the condition
    field_name = models.CharField(max_length=50)

    OPERATOR_CHOICES = [
        ("EQUALS", "Equals"),
        ("GREATER_THAN", "Greater than"),
        ("GREATER_THAN_OR_EQUAL", "Greater than or equal"),
        ("LESS_THAN", "Less than"),
        ("LESS_THAN_OR_EQUAL", "Less than or equal"),
    ]

    operator = models.CharField(
        max_length=30,
        choices=OPERATOR_CHOICES,
    )

    expected_value = models.CharField(max_length=200)

    def clean(self):
        from django.core.exceptions import ValidationError

        super().clean()

        allowed_fields = {
            "has_employees",
            "has_ecommerce",
            "direct_importer",
            "is_manufacturer",
            "expected_taxable_revenue_band",
        }

        if self.field_name not in allowed_fields:
            raise ValidationError({
                "field_name": "Select a supported profile field."
            })

    def __str__(self):
        return (
            f"{self.field_name} "
            f"{self.operator} "
            f"{self.expected_value}"
        )


class ServiceDependency(models.Model):
    # The service that requires another service first
    service = models.ForeignKey(
        GovernmentService,
        on_delete=models.CASCADE,
        related_name="dependencies",
    )

    # The service that must be completed beforehand
    prerequisite = models.ForeignKey(
        GovernmentService,
        on_delete=models.PROTECT,
        related_name="required_by",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["service", "prerequisite"],
                name="unique_service_dependency",
            )
        ]

    def clean(self):
        from django.core.exceptions import ValidationError

        super().clean()

        if (
            self.service_id
            and self.prerequisite_id
            and self.service_id == self.prerequisite_id
        ):
            raise ValidationError(
                "A service cannot depend on itself."
            )

    def __str__(self):
        return (
            f"{self.service.code} requires "
            f"{self.prerequisite.code}"
        )


class ServiceActivity(models.Model):
    # Government service
    service = models.ForeignKey(
        GovernmentService,
        on_delete=models.CASCADE,
        related_name="service_activities",
    )

    # Business activity
    activity = models.ForeignKey(
        Activity,
        on_delete=models.CASCADE,
        related_name="service_activities",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["service", "activity"],
                name="unique_service_activity",
            )
        ]

    def __str__(self):
        return f"{self.service.code} - {self.activity.code}"


# ============================================================
# Persisted, versioned business pathways
# ============================================================

class Pathway(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        COMPLETED = "COMPLETED", "Completed"
        ARCHIVED = "ARCHIVED", "Archived"

    business_profile = models.OneToOneField(
        BusinessProfile,
        on_delete=models.PROTECT,
        related_name="pathway",
    )

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
    )

    current_version = models.ForeignKey(
        "PathwayVersion",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="current_for_pathways",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Pathway for profile {self.business_profile_id}"


class PathwayVersion(models.Model):
    class Reason(models.TextChoices):
        INITIAL = "INITIAL", "Initial generation"
        PROFILE_CHANGED = "PROFILE_CHANGED", "Profile updated"
        RULES_CHANGED = "RULES_CHANGED", "Government rules updated"
        MANUAL_REVIEW = "MANUAL_REVIEW", "Manual review"

    pathway = models.ForeignKey(
        Pathway,
        on_delete=models.CASCADE,
        related_name="versions",
    )

    version_number = models.PositiveIntegerField()
    profile_version = models.PositiveIntegerField()

    reason = models.CharField(
        max_length=25,
        choices=Reason.choices,
    )

    # Frozen generation output for audits
    generation_snapshot = models.JSONField(default=dict)
    generation_hash = models.CharField(max_length=64)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["pathway", "version_number"],
                name="unique_pathway_version_number",
            ),
        ]

    def __str__(self):
        return f"Pathway {self.pathway_id} v{self.version_number}"


class PathwayStep(models.Model):
    class Status(models.TextChoices):
        NOT_STARTED = "NOT_STARTED", "Not started"
        IN_PROGRESS = "IN_PROGRESS", "In progress"
        COMPLETED = "COMPLETED", "Completed"
        BLOCKED = "BLOCKED", "Blocked"
        SKIPPED = "SKIPPED", "Skipped"

    version = models.ForeignKey(
        PathwayVersion,
        on_delete=models.CASCADE,
        related_name="steps",
    )

    service = models.ForeignKey(
        GovernmentService,
        on_delete=models.PROTECT,
        related_name="pathway_steps",
    )

    order = models.PositiveIntegerField()

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NOT_STARTED,
    )

    mandatory_status = models.CharField(max_length=25)
    step_type = models.CharField(max_length=20, default="SERVICE")

    # Preserve service information from this version
    service_code_snapshot = models.CharField(max_length=50)
    service_name_ar_snapshot = models.CharField(max_length=255)
    service_name_en_snapshot = models.CharField(max_length=255)

    official_url_snapshot = models.URLField(
        null=True,
        blank=True,
    )

    warnings = models.JSONField(default=list, blank=True)
    notes = models.TextField(blank=True)

    completed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["version", "service"],
                name="unique_pathway_version_service",
            ),
            models.UniqueConstraint(
                fields=["version", "order"],
                name="unique_pathway_version_order",
            ),
            models.CheckConstraint(
                condition=models.Q(order__gte=1),
                name="pathway_step_order_positive",
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(status="SKIPPED")
                    | models.Q(mandatory_status="OPTIONAL")
                ),
                name="skipped_pathway_step_must_be_optional",
            ),
        ]

    def __str__(self):
        return (
            f"v{self.version_id} "
            f"#{self.order} {self.service_code_snapshot}"
        )


class PathwayChangeLog(models.Model):
    class Action(models.TextChoices):
        VERSION_CREATED = "VERSION_CREATED", "Version created"
        STEP_ADDED = "STEP_ADDED", "Step added"
        STEP_REMOVED = "STEP_REMOVED", "Step removed from new version"
        STEP_REORDERED = "STEP_REORDERED", "Step reordered"
        STEP_STATUS_CHANGED = "STEP_STATUS_CHANGED", "Step status changed"

    pathway = models.ForeignKey(
        Pathway,
        on_delete=models.CASCADE,
        related_name="change_logs",
    )

    version = models.ForeignKey(
        PathwayVersion,
        on_delete=models.CASCADE,
        related_name="change_logs",
    )

    action = models.CharField(
        max_length=25,
        choices=Action.choices,
    )

    service_code = models.CharField(max_length=50, blank=True)
    details = models.JSONField(default=dict)

    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pathway_changes",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.action} in v{self.version_id}"


class LicenseRecord(models.Model):
    class VerificationStatus(models.TextChoices):
        USER_PROVIDED_UNVERIFIED = (
            "USER_PROVIDED_UNVERIFIED",
            "User-provided / unverified",
        )

    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="license_records",
    )

    government_service = models.ForeignKey(
        GovernmentService,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="license_records",
    )

    pathway_step = models.ForeignKey(
        PathwayStep,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="license_records",
    )

    license_type = models.CharField(max_length=120)
    issuing_authority = models.CharField(max_length=200, blank=True)
    identifier = models.CharField(max_length=120, blank=True)

    issue_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    reminder_enabled = models.BooleanField(
        default=True,
        help_text="The business owner opted in to in-app expiry reminders for this record.",
    )

    verification_status = models.CharField(
        max_length=30,
        choices=VerificationStatus.choices,
        default=VerificationStatus.USER_PROVIDED_UNVERIFIED,
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_license_records",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["expiry_date", "id"]
        indexes = [
            models.Index(
                fields=["business", "expiry_date"],
                name="license_business_expiry_idx",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(issue_date__isnull=True)
                    | models.Q(expiry_date__isnull=True)
                    | models.Q(expiry_date__gte=models.F("issue_date"))
                ),
                name="license_expiry_not_before_issue",
            ),
        ]

    def __str__(self):
        return f"{self.license_type} for {self.business}"


class ComplianceEvent(models.Model):
    class EventType(models.TextChoices):
        RENEWAL = "RENEWAL", "Renewal"

    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="compliance_events",
    )

    license_record = models.ForeignKey(
        LicenseRecord,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="compliance_events",
    )

    event_type = models.CharField(
        max_length=20,
        choices=EventType.choices,
        default=EventType.RENEWAL,
    )

    due_date = models.DateField()

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
    )

    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_compliance_events",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["due_date", "id"]
        indexes = [
            models.Index(
                fields=["business", "due_date"],
                name="compliance_business_due_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["license_record", "event_type", "due_date"],
                condition=models.Q(license_record__isnull=False),
                name="unique_license_compliance_due_event",
            ),
        ]

    def __str__(self):
        return f"{self.event_type} due {self.due_date} for {self.business}"


class UserCalendarEvent(models.Model):
    """A user-created calendar item, separate from license expiry records."""

    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="user_calendar_events",
    )
    title = models.CharField(max_length=60)
    event_date = models.DateField()
    note = models.CharField(max_length=140, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_calendar_events",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["event_date", "id"]
        indexes = [models.Index(fields=["business", "event_date"], name="usercal_business_date_idx")]

    def __str__(self):
        return f"{self.title} on {self.event_date}"


class Reminder(models.Model):
    class Channel(models.TextChoices):
        IN_APP = "IN_APP", "In-app"
        EMAIL = "EMAIL", "Email"

    class DeliveryStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        AVAILABLE = "AVAILABLE", "Available in app"
        SENT = "SENT", "Sent"
        FAILED = "FAILED", "Failed"
        CANCELLED = "CANCELLED", "Cancelled"

    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="reminders",
    )

    compliance_event = models.ForeignKey(
        ComplianceEvent,
        on_delete=models.CASCADE,
        related_name="reminders",
    )

    lead_days = models.PositiveSmallIntegerField()
    channel = models.CharField(
        max_length=20,
        choices=Channel.choices,
        default=Channel.IN_APP,
    )

    scheduled_for = models.DateField()

    delivery_status = models.CharField(
        max_length=20,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.PENDING,
    )

    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["scheduled_for", "id"]
        indexes = [
            models.Index(
                fields=["business", "scheduled_for", "delivery_status"],
                name="reminder_business_schedule_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["compliance_event", "lead_days", "channel"],
                name="unique_event_reminder_lead_channel",
            ),
            models.CheckConstraint(
                condition=models.Q(lead_days__gt=0),
                name="reminder_lead_days_positive",
            ),
        ]

    def __str__(self):
        return (
            f"{self.channel} reminder {self.lead_days} days before "
            f"event {self.compliance_event_id}"
        )


class UserEmailVerification(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="email_verification",
    )
    email = models.EmailField()
    token_digest = models.CharField(max_length=64, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Email verification for user {self.user_id}"


class UserContact(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="tammem_contact",
    )
    phone = models.CharField(max_length=16, unique=True)
    phone_verified = models.BooleanField(default=False)
    terms_accepted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Contact for user {self.user_id}"


class PhoneVerificationChallenge(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="phone_verification_challenge",
    )
    phone = models.CharField(max_length=16, db_index=True)
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    last_sent_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    resends = models.PositiveSmallIntegerField(default=0)
    terms_accepted_at = models.DateTimeField()
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Phone verification for user {self.user_id}"


class OtpRateLimitBucket(models.Model):
    """Short-lived per-IP OTP request counter; the IP itself is never stored."""

    key_hash = models.CharField(max_length=64, unique=True)
    window_started_at = models.DateTimeField(db_index=True)
    request_count = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"OTP rate limit bucket {self.key_hash[:12]}"


def document_upload_path(instance, filename):
    """Store uploads under an opaque name that can be cleaned up by UUID."""
    return f"documents/{instance.pk.hex}"


class BusinessDocument(models.Model):
    class Category(models.TextChoices):
        LICENSE = "LICENSE", "License"
        PERMIT = "PERMIT", "Permit"
        CERTIFICATE = "CERTIFICATE", "Certificate"
        CONTRACT = "CONTRACT", "Contract"
        TAX_DOCUMENT = "TAX_DOCUMENT", "Tax document"
        OTHER = "OTHER", "Other"

    class VerificationStatus(models.TextChoices):
        USER_PROVIDED_UNVERIFIED = (
            "USER_PROVIDED_UNVERIFIED",
            "User-provided / unverified",
        )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="documents",
    )
    license_record = models.ForeignKey(
        LicenseRecord,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="documents",
    )
    category = models.CharField(max_length=20, choices=Category.choices)
    title = models.CharField(max_length=200)
    file = models.FileField(
        storage=private_document_storage,
        upload_to=document_upload_path,
        max_length=500,
    )
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100)
    size_bytes = models.PositiveBigIntegerField()
    issue_date = models.DateField(null=True, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    verification_status = models.CharField(
        max_length=30,
        choices=VerificationStatus.choices,
        default=VerificationStatus.USER_PROVIDED_UNVERIFIED,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_business_documents",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "id"]
        indexes = [
            models.Index(
                fields=["business", "category"],
                name="doc_business_category_idx",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(issue_date__isnull=True)
                    | models.Q(expiry_date__isnull=True)
                    | models.Q(expiry_date__gte=models.F("issue_date"))
                ),
                name="document_expiry_not_before_issue",
            ),
        ]

    def clean(self):
        from django.core.exceptions import ValidationError

        super().clean()
        if (
            self.license_record_id
            and self.business_id
            and self.license_record.business_id != self.business_id
        ):
            raise ValidationError({
                "license_record": "Select a license belonging to this business."
            })
        if (
            self.issue_date is not None
            and self.expiry_date is not None
            and self.expiry_date < self.issue_date
        ):
            raise ValidationError({
                "expiry_date": "Expiry date cannot be before the issue date."
            })


class BusinessDocumentDeletionAudit(models.Model):
    """Minimal deletion audit; deliberately stores no filename or file path."""
    document_id = models.UUIDField(unique=True)
    deleted_at = models.DateTimeField(auto_now_add=True)
    file_deleted = models.BooleanField(default=False)

    class Meta:
        ordering = ["-deleted_at"]


class RegulatoryUpdate(models.Model):
    class PublicationStatus(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        IN_REVIEW = "IN_REVIEW", "In review"
        PUBLISHED = "PUBLISHED", "Published"
        ARCHIVED = "ARCHIVED", "Archived"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    class Scope(models.TextChoices):
        ALL_BUSINESSES = "ALL_BUSINESSES", "All businesses"
        TARGETED = "TARGETED", "Targeted businesses"

    class Jurisdiction(models.TextChoices):
        NATIONAL = "NATIONAL", "National"
        REGIONAL = "REGIONAL", "Regional"
        LOCAL = "LOCAL", "Local"

    reference_code = models.CharField(max_length=100, unique=True)
    publication_status = models.CharField(
        max_length=20,
        choices=PublicationStatus.choices,
        default=PublicationStatus.DRAFT,
    )
    current_published_revision = models.ForeignKey(
        "RegulatoryUpdateRevision",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="current_for_updates",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_regulatory_updates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["reference_code"]
        permissions = [
            ("review_regulatoryupdate", "Can review regulatory updates"),
            ("publish_regulatoryupdate", "Can publish regulatory updates"),
            ("archive_regulatoryupdate", "Can archive regulatory updates"),
            ("withdraw_regulatoryupdate", "Can withdraw regulatory updates"),
        ]

    def __str__(self):
        return self.reference_code

    def save(self, *args, **kwargs):
        # Lifecycle state is changed only by regulatory_workflow services.
        # Those services use queryset updates inside an atomic transaction.
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).values_list(
                "publication_status", flat=True,
            ).first()
            if previous is not None and previous != self.publication_status:
                from django.core.exceptions import ValidationError

                raise ValidationError(
                    "Regulatory publication status can only change through the workflow."
                )
        return super().save(*args, **kwargs)


class RegulatoryUpdateRevision(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        IN_REVIEW = "IN_REVIEW", "In review"
        PUBLISHED = "PUBLISHED", "Published"
        SUPERSEDED = "SUPERSEDED", "Superseded"
        ARCHIVED = "ARCHIVED", "Archived"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    class UncertaintyLabel(models.TextChoices):
        CONFIRMED = "CONFIRMED", "Reviewed official information"
        UNCERTAIN = "UNCERTAIN", "Applicability uncertain"

    update = models.ForeignKey(
        RegulatoryUpdate,
        on_delete=models.CASCADE,
        related_name="revisions",
    )
    revision_number = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    title_en = models.CharField(max_length=250)
    title_ar = models.CharField(max_length=250)
    summary_en = models.TextField()
    summary_ar = models.TextField()
    authority = models.ForeignKey(
        "Authority",
        on_delete=models.PROTECT,
        related_name="regulatory_update_revisions",
    )
    source_url = models.URLField(max_length=1000)
    source_reference = models.CharField(max_length=200, blank=True)
    publication_date = models.DateField(null=True, blank=True)
    effective_from = models.DateField()
    effective_until = models.DateField(null=True, blank=True)
    review_due_on = models.DateField(null=True, blank=True)
    scope = models.CharField(max_length=20, choices=RegulatoryUpdate.Scope.choices)
    jurisdiction = models.CharField(
        max_length=20,
        choices=RegulatoryUpdate.Jurisdiction.choices,
    )
    uncertainty_label = models.CharField(
        max_length=20,
        choices=UncertaintyLabel.choices,
        default=UncertaintyLabel.CONFIRMED,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_regulatory_update_revisions",
    )
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="published_regulatory_update_revisions",
    )
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["update_id", "revision_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["update", "revision_number"],
                name="unique_regulatory_revision_number",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(effective_until__isnull=True)
                    | models.Q(effective_until__gte=models.F("effective_from"))
                ),
                name="regulatory_effective_end_after_start",
            ),
        ]

    IMMUTABLE_CONTENT_FIELDS = (
        "update_id", "revision_number", "title_en", "title_ar", "summary_en",
        "summary_ar", "authority_id", "source_url", "source_reference",
        "publication_date", "effective_from", "effective_until", "review_due_on",
        "scope", "jurisdiction", "uncertainty_label",
    )

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).first()
            if previous and previous.status != self.status:
                from django.core.exceptions import ValidationError

                raise ValidationError(
                    "Regulatory revision status can only change through the workflow."
                )
            if previous and previous.status != self.Status.DRAFT:
                changed = [
                    field for field in self.IMMUTABLE_CONTENT_FIELDS
                    if getattr(previous, field) != getattr(self, field)
                ]
                if changed:
                    from django.core.exceptions import ValidationError

                    raise ValidationError(
                        "Published regulatory revision content is immutable."
                    )
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.update.reference_code} r{self.revision_number}"


class RegulatoryApplicabilityRule(models.Model):
    class Logic(models.TextChoices):
        ALL = "ALL", "All conditions"
        ANY = "ANY", "Any condition"

    revision = models.ForeignKey(
        RegulatoryUpdateRevision,
        on_delete=models.CASCADE,
        related_name="applicability_rules",
    )
    name_en = models.CharField(max_length=200, blank=True)
    name_ar = models.CharField(max_length=200, blank=True)
    logic = models.CharField(max_length=3, choices=Logic.choices, default=Logic.ALL)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def save(self, *args, **kwargs):
        from django.core.exceptions import ValidationError

        if self.revision_id and self.revision.status != RegulatoryUpdateRevision.Status.DRAFT:
            raise ValidationError("Applicability rules can only be changed in draft revisions.")
        return super().save(*args, **kwargs)

    def __str__(self):
        return self.name_en or f"Rule {self.pk} for {self.revision}"


class RegulatoryApplicabilityCondition(models.Model):
    class Dimension(models.TextChoices):
        INDUSTRY = "INDUSTRY", "Industry"
        ACTIVITY = "ACTIVITY", "Activity"
        BUSINESS_STRUCTURE = "BUSINESS_STRUCTURE", "Business structure"
        COMPANY_FORM = "COMPANY_FORM", "Company form"
        REGION = "REGION", "Region"
        CITY = "CITY", "City"
        MUNICIPALITY = "MUNICIPALITY", "Municipality"
        QUESTION_ANSWER = "QUESTION_ANSWER", "Question answer"

    class Operator(models.TextChoices):
        EQUALS = "EQUALS", "Equals"
        NOT_EQUALS = "NOT_EQUALS", "Does not equal"

    rule = models.ForeignKey(
        RegulatoryApplicabilityRule,
        on_delete=models.CASCADE,
        related_name="conditions",
    )
    dimension = models.CharField(max_length=24, choices=Dimension.choices)
    operator = models.CharField(
        max_length=12,
        choices=Operator.choices,
        default=Operator.EQUALS,
    )
    industry = models.ForeignKey(
        Industry,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="regulatory_conditions",
    )
    activity = models.ForeignKey(
        Activity,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="regulatory_conditions",
    )
    location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="regulatory_conditions",
    )
    question = models.ForeignKey(
        Question,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="regulatory_conditions",
    )
    expected_value = models.CharField(
        max_length=200,
        blank=True,
        help_text=(
            "Use the stored canonical code for profile and questionnaire values. "
            "Region values must match an existing Location record."
        ),
    )
    unknown_values = models.JSONField(default=list, blank=True)
    explanation_en = models.CharField(max_length=300, blank=True)
    explanation_ar = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["id"]

    def save(self, *args, **kwargs):
        from django.core.exceptions import ValidationError

        if (
            self.rule_id
            and self.rule.revision.status != RegulatoryUpdateRevision.Status.DRAFT
        ):
            raise ValidationError(
                "Applicability conditions can only be changed in draft revisions."
            )
        return super().save(*args, **kwargs)

    def clean(self):
        from django.core.exceptions import ValidationError

        super().clean()
        required_fields = {
            self.Dimension.INDUSTRY: ("industry",),
            self.Dimension.ACTIVITY: ("activity",),
            self.Dimension.CITY: ("location",),
            self.Dimension.QUESTION_ANSWER: ("question", "expected_value"),
        }
        value_fields = {
            self.Dimension.BUSINESS_STRUCTURE,
            self.Dimension.COMPANY_FORM,
            self.Dimension.REGION,
            self.Dimension.MUNICIPALITY,
        }
        required = set(required_fields.get(self.dimension, ()))
        if self.dimension in value_fields:
            required.add("expected_value")
        allowed = required | {"unknown_values", "explanation_en", "explanation_ar", "rule", "dimension", "operator", "id"}
        errors = {}
        for field in ("industry", "activity", "location", "question"):
            if field in required and not getattr(self, f"{field}_id"):
                errors[field] = "This field is required for the selected dimension."
            elif field not in allowed and getattr(self, f"{field}_id"):
                errors[field] = "This field is not used for the selected dimension."
        if "expected_value" in required and not self.expected_value.strip():
            errors["expected_value"] = "Provide the configured matching value."
        if self.dimension == self.Dimension.QUESTION_ANSWER and self.question_id:
            if not self.expected_value.strip():
                errors["expected_value"] = "Provide the answer value to match."
            elif self.question.question_type in {"SINGLE", "MULTIPLE"}:
                from core.Services.regulatory_radar import normalize_value

                option_values = QuestionOption.objects.filter(
                    question_id=self.question_id,
                ).values_list("code", "value")
                accepted = {
                    normalize_value(value)
                    for pair in option_values
                    for value in pair
                }
                if normalize_value(self.expected_value) not in accepted:
                    errors["expected_value"] = (
                        "Select a value configured for this question."
                    )
        if self.dimension == self.Dimension.REGION and self.expected_value.strip():
            from core.Services.regulatory_radar import normalize_value

            known_regions = Location.objects.values_list(
                "region_name_en", "region_name_ar",
            )
            if not any(
                normalize_value(self.expected_value) in {
                    normalize_value(region_en), normalize_value(region_ar),
                }
                for region_en, region_ar in known_regions
            ):
                errors["expected_value"] = (
                    "Select a region value used by an existing Location record."
                )
        if self.dimension == self.Dimension.MUNICIPALITY and self.expected_value.strip():
            from core.Services.regulatory_radar import normalize_value

            known_codes = Location.objects.values_list("municipality_code", flat=True)
            if not any(
                normalize_value(code) == normalize_value(self.expected_value)
                for code in known_codes if code
            ):
                errors["expected_value"] = (
                    "Select a municipality code used by an existing Location record."
                )
        if not isinstance(self.unknown_values, list):
            errors["unknown_values"] = "Provide unknown markers as a list of values."
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        value = self.expected_value or (self.pk if self.pk else "new")
        return f"{self.dimension} {self.operator} {value}"


class RegulatorySourceCheck(models.Model):
    class Result(models.TextChoices):
        VERIFIED = "VERIFIED", "Official source verified"
        UNAVAILABLE = "UNAVAILABLE", "Source unavailable"
        CHANGED = "CHANGED", "Source changed; review required"

    revision = models.ForeignKey(
        RegulatoryUpdateRevision,
        on_delete=models.CASCADE,
        related_name="source_checks",
    )
    checked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="regulatory_source_checks",
    )
    checked_at = models.DateTimeField(auto_now_add=True)
    result = models.CharField(max_length=20, choices=Result.choices)
    revision_fingerprint = models.CharField(max_length=64)
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["-checked_at", "-id"]


class RegulatoryAuditEvent(models.Model):
    class Action(models.TextChoices):
        CREATED = "CREATED", "Created"
        REVISED = "REVISED", "Revision created"
        UPDATED = "UPDATED", "Draft revision updated"
        APPLICABILITY_CHANGED = "APPLICABILITY_CHANGED", "Applicability changed"
        SOURCE_CHECKED = "SOURCE_CHECKED", "Source checked"
        SUBMITTED_FOR_REVIEW = "SUBMITTED_FOR_REVIEW", "Submitted for review"
        RETURNED_TO_DRAFT = "RETURNED_TO_DRAFT", "Returned to draft"
        PUBLISHED = "PUBLISHED", "Published"
        SUPERSEDED = "SUPERSEDED", "Superseded"
        ARCHIVED = "ARCHIVED", "Archived"
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

    update = models.ForeignKey(
        RegulatoryUpdate,
        on_delete=models.CASCADE,
        related_name="audit_events",
    )
    revision = models.ForeignKey(
        RegulatoryUpdateRevision,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="regulatory_audit_events",
    )
    action = models.CharField(max_length=24, choices=Action.choices)
    occurred_at = models.DateTimeField(auto_now_add=True)
    details = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-occurred_at", "-id"]


class BusinessTimelineEventQuerySet(models.QuerySet):
    def update(self, **kwargs):
        from django.core.exceptions import ValidationError

        # Django's deletion collector uses this exact operation for the
        # actor's SET_NULL policy when a user account is removed.
        if kwargs in ({"actor": None}, {"actor_id": None}):
            return super().update(**kwargs)
        raise ValidationError("Business timeline events are append-only.")

    def delete(self):
        from django.core.exceptions import ValidationError

        raise ValidationError("Business timeline events cannot be deleted individually.")


class BusinessTimelineEvent(models.Model):
    """Append-only, business-scoped timeline projection records."""

    class Category(models.TextChoices):
        BUSINESS = "BUSINESS", "Business"
        PATHWAY = "PATHWAY", "Pathway"
        LICENSE = "LICENSE", "License"
        DOCUMENT = "DOCUMENT", "Document"
        COMPLIANCE = "COMPLIANCE", "Compliance"

    class EventType(models.TextChoices):
        BUSINESS_CREATED = "BUSINESS_CREATED", "Business created"
        PATHWAY_GENERATED = "PATHWAY_GENERATED", "Pathway generated"
        PATHWAY_UPDATED = "PATHWAY_UPDATED", "Pathway updated"
        PATHWAY_STEP_COMPLETED = "PATHWAY_STEP_COMPLETED", "Pathway step completed"
        PATHWAY_STEP_REOPENED = "PATHWAY_STEP_REOPENED", "Pathway step reopened"
        LICENSE_ADDED = "LICENSE_ADDED", "License added"
        LICENSE_UPDATED = "LICENSE_UPDATED", "License updated"
        DOCUMENT_UPLOADED = "DOCUMENT_UPLOADED", "Document uploaded"
        DOCUMENT_UPDATED = "DOCUMENT_UPDATED", "Document updated"
        DOCUMENT_DELETED = "DOCUMENT_DELETED", "Document deleted"
        COMPLIANCE_EVENT_CREATED = "COMPLIANCE_EVENT_CREATED", "Compliance event created"
        COMPLIANCE_EVENT_RESOLVED = "COMPLIANCE_EVENT_RESOLVED", "Compliance event resolved"

    class Origin(models.TextChoices):
        USER_ACTION = "USER_ACTION", "User action"
        SYSTEM = "SYSTEM", "System"
        ADMIN_ACTION = "ADMIN_ACTION", "Administrator action"

    class SourceType(models.TextChoices):
        BUSINESS = "BUSINESS", "Business"
        PATHWAY_CHANGE_LOG = "PATHWAY_CHANGE_LOG", "Pathway change log"
        LICENSE_RECORD = "LICENSE_RECORD", "License record"
        BUSINESS_DOCUMENT = "BUSINESS_DOCUMENT", "Business document"
        COMPLIANCE_EVENT = "COMPLIANCE_EVENT", "Compliance event"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    business = models.ForeignKey(
        Business,
        on_delete=models.CASCADE,
        related_name="timeline_events",
    )
    event_type = models.CharField(max_length=40, choices=EventType.choices)
    category = models.CharField(max_length=20, choices=Category.choices)
    occurred_at = models.DateTimeField()
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="business_timeline_events",
    )
    origin = models.CharField(max_length=20, choices=Origin.choices)
    is_historical = models.BooleanField(default=False)
    source_type = models.CharField(max_length=30, choices=SourceType.choices)
    source_identifier = models.CharField(max_length=100)
    source_event_key = models.CharField(max_length=255)
    title_en = models.CharField(max_length=250)
    title_ar = models.CharField(max_length=250)
    description_en = models.CharField(max_length=500)
    description_ar = models.CharField(max_length=500)
    metadata = models.JSONField(default=dict, blank=True)
    destination = models.JSONField(default=dict, blank=True)

    objects = BusinessTimelineEventQuerySet.as_manager()

    class Meta:
        ordering = ["-occurred_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["business", "source_event_key"],
                name="unique_business_timeline_source_event",
            ),
        ]
        indexes = [
            models.Index(
                fields=["business", "-occurred_at", "-id"],
                name="timeline_business_time_idx",
            ),
            models.Index(
                fields=["business", "category", "-occurred_at"],
                name="timeline_business_category_idx",
            ),
        ]

    def save(self, *args, **kwargs):
        from django.core.exceptions import ValidationError

        if not self._state.adding:
            raise ValidationError("Business timeline events are append-only.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        from django.core.exceptions import ValidationError

        raise ValidationError("Business timeline events cannot be deleted individually.")

    def __str__(self):
        return f"{self.event_type} for business {self.business_id}"
