"""Encrypt any pre-existing plaintext documents in the private vault."""

from django.core.management.base import BaseCommand

from core.models import BusinessDocument


class Command(BaseCommand):
    help = "Encrypt legacy plaintext files in the private business document vault."

    def handle(self, *args, **options):
        storage = BusinessDocument._meta.get_field("file").storage
        checked = encrypted = missing = 0
        for name in BusinessDocument.objects.exclude(file="").values_list("file", flat=True).iterator():
            checked += 1
            if not storage.exists(name):
                missing += 1
                continue
            if storage.encrypt_legacy_file(name):
                encrypted += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Checked {checked} vault records; encrypted {encrypted}; "
                f"already encrypted {checked - encrypted - missing}; missing files {missing}."
            )
        )
