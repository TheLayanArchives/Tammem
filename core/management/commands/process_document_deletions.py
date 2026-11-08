from django.core.management.base import BaseCommand

from core.Services.document_vault_service import process_pending_document_deletions


class Command(BaseCommand):
    help = "Retry private file cleanup for deleted Document Vault records."

    def handle(self, *args, **options):
        cleaned = process_pending_document_deletions()
        self.stdout.write(
            self.style.SUCCESS(f"Cleaned up {cleaned} deleted document file(s).")
        )
