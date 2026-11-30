from django.contrib.auth.hashers import check_password, identify_hasher, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.test import SimpleTestCase, override_settings


class PasswordSecurityTests(SimpleTestCase):
    def test_new_password_hashes_use_argon2id(self):
        encoded = make_password("Example-long-password-429!")

        self.assertEqual(identify_hasher(encoded).algorithm, "argon2")
        self.assertTrue(check_password("Example-long-password-429!", encoded))
        self.assertFalse(check_password("wrong-password", encoded))

    @override_settings(PASSWORD_HASHERS=[
        "django.contrib.auth.hashers.Argon2PasswordHasher",
        "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    ])
    def test_legacy_pbkdf2_hashes_verify_and_upgrade_on_success(self):
        legacy_hash = make_password(
            "Legacy-password-429!",
            hasher="pbkdf2_sha256",
        )
        upgraded_hashes = []

        def set_password(raw_password):
            upgraded_hashes.append(make_password(raw_password))

        self.assertTrue(
            check_password(
                "Legacy-password-429!",
                legacy_hash,
                setter=set_password,
            )
        )
        self.assertEqual(identify_hasher(upgraded_hashes[0]).algorithm, "argon2")

    def test_passwords_shorter_than_twelve_characters_are_rejected(self):
        with self.assertRaises(ValidationError):
            validate_password("Short-123!")
