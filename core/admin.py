from django.contrib import admin
from django.contrib.admin.helpers import ACTION_CHECKBOX_NAME
from django.contrib import messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.template.response import TemplateResponse

from .models import (
    Business,
    BusinessProfile,
    Location,
    Industry,
    Activity,  Question,
    QuestionOption,
    BusinessAnswer, QuestionRule,
    RuleCondition,
    RegulatoryApplicabilityCondition,
    RegulatoryApplicabilityRule,
    RegulatoryAuditEvent,
    RegulatorySourceCheck,
    RegulatoryUpdate,
    RegulatoryUpdateRevision,
    BusinessTimelineEvent,
)
from core.Services.regulatory_workflow import (
    archive_update,
    create_revision,
    publish_revision,
    record_source_check,
    return_to_draft,
    submit_for_review,
    withdraw_update,
)

admin.site.register(Business)
admin.site.register(BusinessProfile)
admin.site.register(Location)
admin.site.register(Industry)
admin.site.register(Activity)
admin.site.register(Question)
admin.site.register(QuestionOption)
admin.site.register(BusinessAnswer)
admin.site.register(QuestionRule)
admin.site.register(RuleCondition)


@admin.register(BusinessTimelineEvent)
class BusinessTimelineEventAdmin(admin.ModelAdmin):
    list_display = ("occurred_at", "business", "event_type", "origin", "source_type")
    list_filter = ("category", "event_type", "origin")
    search_fields = ("business__id", "source_identifier", "source_event_key")
    ordering = ("-occurred_at", "-id")
    readonly_fields = tuple(
        field.name for field in BusinessTimelineEvent._meta.fields
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        if request.method in {"GET", "HEAD"}:
            return self.has_view_permission(request, obj)
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(RegulatoryUpdate)
class RegulatoryUpdateAdmin(admin.ModelAdmin):
    list_display = (
        "reference_code", "publication_status", "current_published_revision",
        "updated_at",
    )
    search_fields = ("reference_code",)
    readonly_fields = ("publication_status", "current_published_revision", "created_by", "created_at", "updated_at")
    actions = ("create_revision_action", "archive_selected", "withdraw_selected")

    def has_archive_permission(self, request):
        return request.user.has_perm("core.archive_regulatoryupdate")

    def has_withdraw_permission(self, request):
        return request.user.has_perm("core.withdraw_regulatoryupdate")

    def save_model(self, request, obj, form, change):
        if not change:
            obj.created_by = request.user
            obj.publication_status = RegulatoryUpdate.PublicationStatus.DRAFT
        super().save_model(request, obj, form, change)
        if not change:
            RegulatoryAuditEvent.objects.create(
                update=obj,
                actor=request.user,
                action=RegulatoryAuditEvent.Action.CREATED,
            )

    def get_readonly_fields(self, request, obj=None):
        readonly = list(super().get_readonly_fields(request, obj))
        if obj is not None:
            readonly.append("reference_code")
        return readonly

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="Create draft revision from current published revision", permissions=["change"])
    def create_revision_action(self, request, queryset):
        for update in queryset:
            try:
                revision = create_revision(actor=request.user, update=update)
                self.message_user(
                    request,
                    f"Created draft revision {revision.revision_number} for {update.reference_code}.",
                )
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{update.reference_code}: {error}", level=messages.ERROR)

    def _reason_action(self, request, queryset, *, status_action):
        if "apply" not in request.POST:
            selected_ids = request.POST.getlist(ACTION_CHECKBOX_NAME)
            return TemplateResponse(
                request,
                "admin/core/regulatoryupdate/confirm_status_action.html",
                {
                    **self.admin_site.each_context(request),
                    "title": f"Confirm {status_action} of regulatory updates",
                    "opts": self.model._meta,
                    "selected_ids": selected_ids,
                    "action_name": request.POST.get("action"),
                    "status_action": status_action,
                },
            )
        reason = request.POST.get("reason", "").strip()
        if not reason:
            self.message_user(request, "A reason is required.", level=messages.ERROR)
            return None
        service = archive_update if status_action == "archive" else withdraw_update
        for update in queryset:
            try:
                service(actor=request.user, update=update, reason=reason)
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{update.reference_code}: {error}", level=messages.ERROR)
        return None

    @admin.action(description="Archive selected updates", permissions=["archive"])
    def archive_selected(self, request, queryset):
        return self._reason_action(request, queryset, status_action="archive")

    @admin.action(description="Withdraw selected updates", permissions=["withdraw"])
    def withdraw_selected(self, request, queryset):
        return self._reason_action(request, queryset, status_action="withdraw")


@admin.register(RegulatoryUpdateRevision)
class RegulatoryUpdateRevisionAdmin(admin.ModelAdmin):
    list_display = ("update", "revision_number", "status", "effective_from", "effective_until")
    list_filter = ("status", "scope", "jurisdiction", "uncertainty_label")
    search_fields = ("update__reference_code", "title_en", "title_ar")
    readonly_fields = ("revision_number", "status", "created_by", "published_by", "published_at", "created_at")
    actions = (
        "mark_source_verified",
        "mark_source_changed",
        "mark_source_unavailable",
        "submit_selected_for_review",
        "return_selected_to_draft",
        "publish_selected",
    )

    def has_review_permission(self, request):
        return request.user.has_perm("core.review_regulatoryupdate")

    def has_publish_permission(self, request):
        return request.user.has_perm("core.publish_regulatoryupdate")

    def has_change_permission(self, request, obj=None):
        allowed = super().has_change_permission(request, obj)
        return allowed and (obj is None or obj.status == RegulatoryUpdateRevision.Status.DRAFT)

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        if not change:
            obj.revision_number = (
                obj.update.revisions.order_by("-revision_number")
                .values_list("revision_number", flat=True)
                .first() or 0
            ) + 1
            obj.status = RegulatoryUpdateRevision.Status.DRAFT
            obj.created_by = request.user
        obj.full_clean()
        super().save_model(request, obj, form, change)
        if not change:
            RegulatoryAuditEvent.objects.create(
                update=obj.update,
                revision=obj,
                actor=request.user,
                action=RegulatoryAuditEvent.Action.REVISED,
                details={"revision_number": obj.revision_number},
            )
        elif form.changed_data:
            RegulatoryAuditEvent.objects.create(
                update=obj.update,
                revision=obj,
                actor=request.user,
                action=RegulatoryAuditEvent.Action.UPDATED,
                details={"fields": form.changed_data},
            )

    def _source_check(self, request, queryset, result, note):
        for revision in queryset:
            try:
                record_source_check(
                    actor=request.user,
                    revision=revision,
                    result=result,
                    note=note,
                )
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{revision}: {error}", level=messages.ERROR)

    @admin.action(description="Record successful official source verification", permissions=["review"])
    def mark_source_verified(self, request, queryset):
        self._source_check(request, queryset, RegulatorySourceCheck.Result.VERIFIED,
                           "Reviewer checked the official source URL.")

    @admin.action(description="Record that the official source has changed", permissions=["review"])
    def mark_source_changed(self, request, queryset):
        self._source_check(request, queryset, RegulatorySourceCheck.Result.CHANGED,
                           "Official source changed; content review is required.")

    @admin.action(description="Record that the official source is unavailable", permissions=["review"])
    def mark_source_unavailable(self, request, queryset):
        self._source_check(request, queryset, RegulatorySourceCheck.Result.UNAVAILABLE,
                           "Official source was unavailable during review.")

    @admin.action(description="Submit selected drafts for review", permissions=["review"])
    def submit_selected_for_review(self, request, queryset):
        for revision in queryset:
            try:
                submit_for_review(actor=request.user, revision=revision)
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{revision}: {error}", level=messages.ERROR)

    @admin.action(description="Return selected revisions to draft", permissions=["review"])
    def return_selected_to_draft(self, request, queryset):
        for revision in queryset:
            try:
                return_to_draft(
                    actor=request.user,
                    revision=revision,
                    reason="Returned by reviewer for further changes.",
                )
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{revision}: {error}", level=messages.ERROR)

    @admin.action(description="Publish approved revisions", permissions=["publish"])
    def publish_selected(self, request, queryset):
        for revision in queryset:
            try:
                publish_revision(actor=request.user, revision=revision)
            except (PermissionDenied, ValidationError) as error:
                self.message_user(request, f"{revision}: {error}", level=messages.ERROR)


class EditableRevisionAdminMixin:
    def has_change_permission(self, request, obj=None):
        if obj is not None:
            revision = obj.revision if hasattr(obj, "revision_id") else obj.rule.revision
            if revision.status != RegulatoryUpdateRevision.Status.DRAFT:
                return False
        return super().has_change_permission(request, obj) and (
            True
        )

    def save_model(self, request, obj, form, change):
        revision = obj.revision if hasattr(obj, "revision_id") else obj.rule.revision
        if revision.status != RegulatoryUpdateRevision.Status.DRAFT:
            raise PermissionDenied("Only draft applicability rules can be changed.")
        obj.full_clean()
        super().save_model(request, obj, form, change)
        RegulatoryAuditEvent.objects.create(
            update=revision.update,
            revision=revision,
            actor=request.user,
            action=RegulatoryAuditEvent.Action.APPLICABILITY_CHANGED,
            details={
                "model": obj._meta.model_name,
                "operation": "updated" if change else "created",
            },
        )

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(RegulatoryApplicabilityRule)
class RegulatoryApplicabilityRuleAdmin(EditableRevisionAdminMixin, admin.ModelAdmin):
    list_display = ("revision", "name_en", "logic", "order")
    list_filter = ("logic",)


@admin.register(RegulatoryApplicabilityCondition)
class RegulatoryApplicabilityConditionAdmin(EditableRevisionAdminMixin, admin.ModelAdmin):
    list_display = ("rule", "dimension", "operator", "expected_value")
    list_filter = ("dimension", "operator")
    search_fields = ("expected_value", "explanation_en", "explanation_ar")


@admin.register(RegulatorySourceCheck)
class RegulatorySourceCheckAdmin(admin.ModelAdmin):
    list_display = ("revision", "result", "checked_by", "checked_at")
    readonly_fields = ("revision", "checked_by", "checked_at", "result", "revision_fingerprint", "note")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return request.user.has_perm("core.view_regulatorysourcecheck")

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(RegulatoryAuditEvent)
class RegulatoryAuditEventAdmin(admin.ModelAdmin):
    list_display = ("update", "revision", "action", "actor", "occurred_at")
    readonly_fields = ("update", "revision", "actor", "action", "occurred_at", "details")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return request.user.has_perm("core.view_regulatoryauditevent")

    def has_delete_permission(self, request, obj=None):
        return False
