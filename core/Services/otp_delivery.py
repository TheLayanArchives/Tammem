"""Phone one-time-password delivery backends."""

import logging

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from django.conf import settings


logger = logging.getLogger(__name__)


class OtpDeliveryError(Exception):
    """Raised when the configured OTP provider cannot accept a message."""


def otp_delivery_available():
    backend = getattr(settings, "PHONE_OTP_BACKEND", "disabled")
    if settings.DEBUG and backend == "console":
        return True
    return bool(
        backend == "aws_sns"
        and getattr(settings, "AWS_REGION", "")
        and getattr(settings, "AWS_SNS_SENDER_ID", "")
    )


def send_phone_otp(*, phone, code):
    """Deliver an OTP to an E.164 phone number using dev console or AWS SNS."""
    backend = getattr(settings, "PHONE_OTP_BACKEND", "disabled")
    if settings.DEBUG and backend == "console":
        logger.warning(
            "TAMMEM DEVELOPMENT OTP for phone ending %s: %s (not sent by SMS)",
            phone[-2:],
            code,
        )
        return "development_console"

    if backend != "aws_sns" or not otp_delivery_available():
        raise OtpDeliveryError("Phone OTP delivery is not configured.")

    message = f"Your TAMMEM verification code is {code}. It expires in 10 minutes."
    attributes = {
        "AWS.SNS.SMS.SenderID": {
            "DataType": "String",
            "StringValue": settings.AWS_SNS_SENDER_ID,
        },
        "AWS.SNS.SMS.SMSType": {
            "DataType": "String",
            "StringValue": "Transactional",
        },
    }
    try:
        client = boto3.client(
            "sns",
            region_name=settings.AWS_REGION,
            config=Config(
                connect_timeout=3,
                read_timeout=5,
                retries={"max_attempts": 2, "mode": "standard"},
            ),
        )
        response = client.publish(
            PhoneNumber=phone,
            Message=message,
            MessageAttributes=attributes,
        )
    except (BotoCoreError, ClientError) as exc:
        raise OtpDeliveryError("AWS SNS could not accept the OTP message.") from exc

    if not response.get("MessageId"):
        raise OtpDeliveryError("AWS SNS did not confirm the OTP message.")
    return "aws_sns"
