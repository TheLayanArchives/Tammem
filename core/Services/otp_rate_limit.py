"""Database-backed IP throttling for public OTP delivery endpoints."""

import hashlib
import hmac
import ipaddress
import math
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from core.models import OtpRateLimitBucket


def _client_ip(request):
    """Resolve the client IP, trusting forwarded headers only by explicit config."""
    remote_addr = request.META.get("REMOTE_ADDR", "")
    proxy_count = max(0, int(getattr(settings, "OTP_TRUSTED_PROXY_COUNT", 0)))
    if proxy_count:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
        forwarded_ips = [part.strip() for part in forwarded.split(",") if part.strip()]
        if len(forwarded_ips) >= proxy_count:
            candidate = forwarded_ips[-proxy_count]
            try:
                return str(ipaddress.ip_address(candidate))
            except ValueError:
                pass
    try:
        return str(ipaddress.ip_address(remote_addr))
    except ValueError:
        return "unknown"


def consume_otp_ip_limit(request, action):
    """Consume a fixed-window request slot; return (allowed, retry_after_seconds)."""
    defaults = {
        "register": (5, 3600),
        "resend": (10, 3600),
    }
    limit, window_seconds = defaults[action]
    limit = int(getattr(settings, f"OTP_{action.upper()}_IP_LIMIT", limit))
    window_seconds = int(
        getattr(settings, f"OTP_{action.upper()}_IP_WINDOW_SECONDS", window_seconds)
    )
    now = timezone.now()
    identity = f"otp:{action}:{_client_ip(request)}".encode("utf-8")
    key_hash = hmac.new(
        str(settings.SECRET_KEY).encode("utf-8"), identity, hashlib.sha256
    ).hexdigest()

    with transaction.atomic():
        # Keep only recently active IP hashes in the table.
        OtpRateLimitBucket.objects.filter(
            window_started_at__lt=now - timedelta(days=1)
        ).delete()
        bucket = OtpRateLimitBucket.objects.select_for_update().filter(
            key_hash=key_hash
        ).first()
        if bucket is None:
            try:
                # Nested atomic block lets us recover cleanly if concurrent
                # first requests race to create the same unique bucket.
                with transaction.atomic():
                    bucket = OtpRateLimitBucket.objects.create(
                        key_hash=key_hash,
                        window_started_at=now,
                        request_count=1,
                    )
                return True, 0
            except IntegrityError:
                bucket = OtpRateLimitBucket.objects.select_for_update().get(
                    key_hash=key_hash
                )

        elapsed = (now - bucket.window_started_at).total_seconds()
        if elapsed >= window_seconds:
            bucket.window_started_at = now
            bucket.request_count = 1
            bucket.save(update_fields=["window_started_at", "request_count", "updated_at"])
            return True, 0

        if bucket.request_count >= limit:
            retry_after = max(1, math.ceil(window_seconds - elapsed))
            return False, retry_after

        bucket.request_count += 1
        bucket.save(update_fields=["request_count", "updated_at"])
        return True, 0
