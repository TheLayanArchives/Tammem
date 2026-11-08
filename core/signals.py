"""Keep private file cleanup aligned with document-row deletion lifecycle."""

from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from core.Services.document_vault_service import _delete_document_file
from core.models import BusinessDocument, BusinessDocumentDeletionAudit


@receiver(post_delete, sender=BusinessDocument)
def schedule_private_document_cleanup(sender, instance, using, **kwargs):
    audit, _ = BusinessDocumentDeletionAudit.objects.using(using).get_or_create(
        document_id=instance.pk,
    )
    transaction.on_commit(
        lambda: _delete_document_file(
            audit.pk,
            audit.document_id,
            using=using,
        ),
        using=using,
    )
