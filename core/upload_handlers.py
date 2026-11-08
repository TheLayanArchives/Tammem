"""Early request-body limit for the single-file Document Vault endpoint."""

from django.conf import settings
from django.core.files.uploadhandler import FileUploadHandler, StopUpload


class PrivateDocumentSizeLimitHandler(FileUploadHandler):
    def __init__(self, request=None):
        super().__init__(request)
        self.bytes_received = 0

    def receive_data_chunk(self, raw_data, start):
        self.bytes_received += len(raw_data)
        maximum = getattr(settings, "PRIVATE_DOCUMENT_MAX_SIZE", 10 * 1024 * 1024)
        if self.bytes_received > maximum:
            self.request._private_document_too_large = True
            raise StopUpload(connection_reset=False)
        return raw_data

    def file_complete(self, file_size):
        return None
