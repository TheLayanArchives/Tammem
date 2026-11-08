"""Install the Document Vault upload limit before CSRF parses multipart data."""

from core.upload_handlers import PrivateDocumentSizeLimitHandler


class PrivateDocumentUploadLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        is_document_upload = (
            request.method == "POST"
            and request.path_info.startswith("/api/businesses/")
            and request.path_info.endswith("/documents/")
        )
        if is_document_upload:
            request.upload_handlers.insert(
                0,
                PrivateDocumentSizeLimitHandler(request),
            )
        return self.get_response(request)
