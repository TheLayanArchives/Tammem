"""Private local storage for user-uploaded business documents."""

import logging
import os
import tempfile

from django.conf import settings
from django.core.exceptions import SuspiciousFileOperation
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


logger = logging.getLogger(__name__)


@deconstructible
class PrivateDocumentStorage(FileSystemStorage):
    ENCRYPTED_HEADER = b"TAMMEM-AESGCM-V1\x00"
    NONCE_SIZE = 12

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("location", settings.PRIVATE_DOCUMENT_ROOT)
        # Files are only available through an owner-authorized download view.
        kwargs.setdefault("base_url", None)
        kwargs.setdefault("file_permissions_mode", 0o600)
        kwargs.setdefault("directory_permissions_mode", 0o700)
        super().__init__(*args, **kwargs)

    def url(self, name):
        raise ValueError("Private documents do not have public URLs.")

    def _key(self):
        return bytes.fromhex(settings.PRIVATE_DOCUMENT_ENCRYPTION_KEY)

    def _encrypt(self, plaintext, name):
        nonce = os.urandom(self.NONCE_SIZE)
        associated_data = self.ENCRYPTED_HEADER + name.encode("utf-8")
        ciphertext = AESGCM(self._key()).encrypt(
            nonce, plaintext, associated_data
        )
        return self.ENCRYPTED_HEADER + nonce + ciphertext

    def _decrypt(self, payload, name):
        header_size = len(self.ENCRYPTED_HEADER)
        if len(payload) < header_size + self.NONCE_SIZE + 16:
            raise SuspiciousFileOperation("Encrypted document is incomplete.")
        nonce = payload[header_size:header_size + self.NONCE_SIZE]
        ciphertext = payload[header_size + self.NONCE_SIZE:]
        try:
            return AESGCM(self._key()).decrypt(
                nonce,
                ciphertext,
                self.ENCRYPTED_HEADER + name.encode("utf-8"),
            )
        except InvalidTag as exc:
            raise SuspiciousFileOperation(
                "Encrypted document failed its integrity check."
            ) from exc

    def _save(self, name, content):
        plaintext = b"".join(content.chunks())
        encrypted = ContentFile(self._encrypt(plaintext, name), name=name)
        return super()._save(name, encrypted)

    def _open(self, name, mode="rb"):
        if mode not in {"rb", "r"}:
            raise ValueError("Private documents are opened read-only.")
        with super()._open(name, "rb") as stored_file:
            payload = stored_file.read()
        if not payload.startswith(self.ENCRYPTED_HEADER):
            # Existing pre-encryption files remain readable until the one-time
            # encrypt_private_documents command is run. Never write new files
            # without encryption.
            logger.warning("Legacy plaintext vault document found during read.")
            return ContentFile(payload, name=name)
        return ContentFile(self._decrypt(payload, name), name=name)

    def encrypt_legacy_file(self, name):
        """Atomically encrypt one legacy local file without changing its key."""
        path = self.path(name)
        with super()._open(name, "rb") as stored_file:
            payload = stored_file.read()
        if payload.startswith(self.ENCRYPTED_HEADER):
            return False

        encrypted = self._encrypt(payload, name)
        directory = os.path.dirname(path)
        fd, temporary_path = tempfile.mkstemp(prefix=".vault-encrypt-", dir=directory)
        try:
            with os.fdopen(fd, "wb") as temporary_file:
                temporary_file.write(encrypted)
                temporary_file.flush()
                os.fsync(temporary_file.fileno())
            try:
                os.chmod(temporary_path, 0o600)
            except OSError:
                pass
            os.replace(temporary_path, path)
        except Exception:
            try:
                os.unlink(temporary_path)
            except FileNotFoundError:
                pass
            raise
        return True


private_document_storage = PrivateDocumentStorage()
