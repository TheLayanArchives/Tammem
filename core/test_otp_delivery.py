from datetime import timedelta
from unittest.mock import Mock, patch

from botocore.exceptions import ClientError
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from core.Services.otp_delivery import OtpDeliveryError, send_phone_otp
from core.models import PhoneVerificationChallenge


SNS_SETTINGS = {
    "DEBUG": False,
    "PHONE_OTP_BACKEND": "aws_sns",
    "AWS_REGION": "me-south-1",
    "AWS_SNS_SENDER_ID": "TAMMEM",
}


class AwsSnsOtpDeliveryTests(SimpleTestCase):
    @override_settings(**SNS_SETTINGS)
    @patch("core.Services.otp_delivery.boto3.client")
    def test_sends_e164_number_code_and_sender_id(self, client_factory):
        sns = Mock()
        sns.publish.return_value = {"MessageId": "message-123"}
        client_factory.return_value = sns

        result = send_phone_otp(phone="+966512345678", code="123456")

        self.assertEqual(result, "aws_sns")
        client_factory.assert_called_once()
        self.assertEqual(client_factory.call_args.args, ("sns",))
        self.assertEqual(client_factory.call_args.kwargs["region_name"], "me-south-1")
        publish = sns.publish.call_args.kwargs
        self.assertEqual(publish["PhoneNumber"], "+966512345678")
        self.assertIn("123456", publish["Message"])
        self.assertEqual(
            publish["MessageAttributes"]["AWS.SNS.SMS.SenderID"]["StringValue"],
            "TAMMEM",
        )
        self.assertEqual(
            publish["MessageAttributes"]["AWS.SNS.SMS.SMSType"]["StringValue"],
            "Transactional",
        )

    @override_settings(**SNS_SETTINGS)
    @patch("core.Services.otp_delivery.boto3.client")
    def test_provider_errors_are_wrapped(self, client_factory):
        sns = Mock()
        sns.publish.side_effect = ClientError(
            {"Error": {"Code": "AccessDenied", "Message": "denied"}},
            "Publish",
        )
        client_factory.return_value = sns

        with self.assertRaises(OtpDeliveryError):
            send_phone_otp(phone="+966512345678", code="123456")


class AwsSnsRegistrationApiTests(TestCase):
    @override_settings(**SNS_SETTINGS)
    @patch("core.api_views.send_phone_otp", return_value="aws_sns")
    @patch("core.api_views._dev_otp_code", return_value="123456")
    def test_signup_sends_otp_and_leaves_account_inactive(self, _code, send_otp):
        response = self.client.post(
            reverse("api-register"),
            {
                "fullName": "New Café Owner",
                "email": "sns-owner@example.test",
                "phone": "512345678",
                "password": "DifferentSecurePass-918!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.json()["delivery_mode"], "aws_sns")
        send_otp.assert_called_once_with(phone="+966512345678", code="123456")
        user = get_user_model().objects.get(email="sns-owner@example.test")
        self.assertFalse(user.is_active)
        self.assertTrue(user.phone_verification_challenge)

    @override_settings(**SNS_SETTINGS, OTP_REGISTER_IP_LIMIT=1)
    @patch("core.api_views.send_phone_otp", return_value="aws_sns")
    @patch("core.api_views._dev_otp_code", return_value="123456")
    def test_registration_ip_limit_rejects_extra_numbers(self, _code, send_otp):
        first = self.client.post(
            reverse("api-register"),
            {
                "fullName": "First Owner",
                "email": "first-owner@example.test",
                "phone": "512345681",
                "password": "DifferentSecurePass-918!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )
        second = self.client.post(
            reverse("api-register"),
            {
                "fullName": "Second Owner",
                "email": "second-owner@example.test",
                "phone": "512345682",
                "password": "DifferentSecurePass-918!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )

        self.assertEqual(first.status_code, 201, first.content)
        self.assertEqual(second.status_code, 429, second.content)
        self.assertGreater(int(second["Retry-After"]), 0)
        send_otp.assert_called_once()
        self.assertFalse(
            get_user_model().objects.filter(email="second-owner@example.test").exists()
        )

    @override_settings(**SNS_SETTINGS)
    @patch(
        "core.api_views.send_phone_otp",
        side_effect=OtpDeliveryError("provider unavailable"),
    )
    @patch("core.api_views._dev_otp_code", return_value="123456")
    def test_signup_rolls_back_pending_account_when_sms_is_rejected(self, _code, _send_otp):
        response = self.client.post(
            reverse("api-register"),
            {
                "fullName": "New Café Owner",
                "email": "sns-failed@example.test",
                "phone": "512345679",
                "password": "DifferentSecurePass-918!",
                "acceptedTerms": True,
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 503)
        self.assertFalse(get_user_model().objects.filter(email="sns-failed@example.test").exists())

    @override_settings(**SNS_SETTINGS)
    @patch("core.api_views.send_phone_otp", return_value="aws_sns")
    @patch("core.api_views._dev_otp_code", return_value="654321")
    def test_resend_updates_the_code_after_provider_accepts_it(self, _code, send_otp):
        user = get_user_model().objects.create_user(
            username="pending@example.test",
            email="pending@example.test",
            password="DifferentSecurePass-918!",
            is_active=False,
        )
        challenge = PhoneVerificationChallenge.objects.create(
            user=user,
            phone="+966512345680",
            code_hash=make_password("111111"),
            expires_at=timezone.now() + timedelta(minutes=8),
            last_sent_at=timezone.now() - timedelta(minutes=2),
            terms_accepted_at=timezone.now(),
        )

        response = self.client.post(
            reverse("api-phone-otp-resend"),
            {"phone": "512345680"},
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["delivery_mode"], "aws_sns")
        send_otp.assert_called_once_with(phone="+966512345680", code="654321")
        challenge.refresh_from_db()
        self.assertTrue(check_password("654321", challenge.code_hash))
        self.assertEqual(challenge.resends, 1)

    @override_settings(**SNS_SETTINGS, OTP_RESEND_IP_LIMIT=1)
    @patch("core.api_views.send_phone_otp", return_value="aws_sns")
    @patch("core.api_views._dev_otp_code", return_value="654321")
    def test_resend_ip_limit_rejects_extra_challenges(self, _code, send_otp):
        for index, phone in enumerate(("+966512345683", "+966512345684")):
            user = get_user_model().objects.create_user(
                username=f"pending-{index}@example.test",
                email=f"pending-{index}@example.test",
                password="DifferentSecurePass-918!",
                is_active=False,
            )
            PhoneVerificationChallenge.objects.create(
                user=user,
                phone=phone,
                code_hash=make_password("111111"),
                expires_at=timezone.now() + timedelta(minutes=8),
                last_sent_at=timezone.now() - timedelta(minutes=2),
                terms_accepted_at=timezone.now(),
            )

        first = self.client.post(
            reverse("api-phone-otp-resend"),
            {"phone": "512345683"},
            content_type="application/json",
        )
        second = self.client.post(
            reverse("api-phone-otp-resend"),
            {"phone": "512345684"},
            content_type="application/json",
        )

        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(second.status_code, 429, second.content)
        self.assertGreater(int(second["Retry-After"]), 0)
        send_otp.assert_called_once()

