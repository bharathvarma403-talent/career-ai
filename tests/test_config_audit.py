"""Isolated configuration, identity, persistence, and document regression audit.

Run with: python scripts/run_backend_tests.py test_config_audit.py
These assertions specify required behavior; failures document current defects.
No live identity/AI provider or application database is accessed.
"""

import io
import os
from pathlib import Path
import runpy
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

from docx import Document
from sqlalchemy import create_engine, inspect, text


ROOT = Path(__file__).resolve().parents[1]


class ConfigurationAuditTests(unittest.TestCase):
    def load_config(self, **values):
        environment = {"PYTHON_DOTENV_DISABLED": "1", **values}
        with patch.dict(os.environ, environment, clear=True), patch("pathlib.Path.mkdir"):
            return runpy.run_path(str(ROOT / "backend" / "config.py"))

    def test_production_does_not_accept_known_default_signing_secret(self):
        try:
            config = self.load_config(APP_ENV="production")
        except (ValueError, RuntimeError):
            return
        self.assertNotEqual(config["SECRET_KEY"], "change-this-in-production")

    def test_production_debug_defaults_off(self):
        config = self.load_config(APP_ENV="production", SECRET_KEY="test-" + "a" * 48)
        self.assertFalse(config["DEBUG"])

    def test_vercel_never_defaults_to_local_storage_or_sqlite(self):
        for values in ({"VERCEL": "1"}, {"VERCEL_ENV": "production", "APP_ENV": "development"}):
            with self.subTest(values=values):
                config = self.load_config(SECRET_KEY="a" * 48, **values)
                self.assertEqual(config["APP_ENV"], "production")
                self.assertEqual(config["DATABASE_URL"], "")
                with self.assertRaisesRegex(RuntimeError, "DATABASE_URL"):
                    config["validate_startup"]()

    def test_upload_directory_honors_environment(self):
        requested = str(ROOT / "audit-custom-upload-directory")
        config = self.load_config(UPLOAD_DIR=requested)
        self.assertEqual(config["UPLOAD_DIR"], Path(requested))

    def test_documented_cors_origins_are_loaded(self):
        origin = "https://audit.example.invalid"
        config = self.load_config(CORS_ORIGINS=origin)
        self.assertIn(origin, config.get("CORS_ORIGINS", []))

    def test_example_contains_no_populated_secret_fields(self):
        populated = []
        sensitive = {"SECRET_KEY", "GEMINI_API_KEY", "SUPABASE_SERVICE_ROLE_KEY"}
        for line in (ROOT / "backend" / ".env.example").read_text().splitlines():
            key, separator, value = line.partition("=")
            if separator and key in sensitive and value.strip():
                populated.append(key)
        # Print names only, never values, when the assertion fails.
        self.assertEqual(populated, [], "Example template contains populated secret fields")


class PersistenceAuditTests(unittest.TestCase):
    def test_production_defers_connection_and_ddl_and_preserves_tls_verification(self):
        from backend import database

        for suffix, expected in [("", "require"), ("?sslmode=verify-full", "verify-full")]:
            url = "postgresql://example.invalid/postgres" + suffix
            with patch.multiple(database, APP_ENV="production", DATABASE_URL=url), \
                    patch.object(database, "validate_startup"), \
                    patch.object(database, "create_engine") as create, \
                    patch.object(database.Base.metadata, "create_all") as ddl:
                engine = database.build_engine()
                database.init_db()
                engine.connect.assert_not_called()
                ddl.assert_not_called()
                options = create.call_args.kwargs["connect_args"]
                self.assertEqual(options.get("sslmode", create.call_args.args[0].query.get("sslmode")), expected)

    def test_health_reports_driver_category_without_leaking_connection_details(self):
        import main
        from fastapi.testclient import TestClient
        from sqlalchemy.exc import OperationalError

        cause = Exception("password authentication failed for user private-name with private-password")
        cause.pgcode = "28P01"
        error = OperationalError("private-query", {}, cause)
        with patch.object(main.engine, "connect", side_effect=error), \
                self.assertLogs(main.logger, level="ERROR") as logs:
            response = TestClient(main.app).get("/api/health")
        self.assertEqual(response.status_code, 503)
        self.assertIn("password authentication failed", logs.output[0])
        self.assertIn("28P01", logs.output[0])
        self.assertNotIn("private-", response.text + str(logs.output))

    def test_database_connection_failure_does_not_silently_change_database(self):
        from backend import config

        with patch.dict(os.environ, {"APP_ENV": "production"}), \
                patch.object(config, "APP_ENV", "production", create=True), \
                patch.object(config, "DATABASE_URL", "postgresql://audit:dummy-secret@invalid.invalid/audit"), \
                patch("sqlalchemy.create_engine", side_effect=[RuntimeError("mock connection failure"), Mock()]), \
                patch("logging.Logger.warning") as warning:
            with self.assertRaises((RuntimeError, ValueError)):
                runpy.run_path(str(ROOT / "backend" / "database.py"))
        self.assertNotIn("dummy-secret", str(warning.call_args))
        self.assertNotIn("postgresql://", str(warning.call_args))

    def test_database_errors_do_not_log_connection_credentials(self):
        from backend import config

        with patch.dict(os.environ, {"APP_ENV": "development"}), \
                patch.object(config, "APP_ENV", "development", create=True), \
                patch.object(config, "DATABASE_URL", "postgresql://audit:dummy-secret@invalid.invalid/audit"), \
                patch("sqlalchemy.create_engine", side_effect=[RuntimeError("mock connection failure"), Mock()]) as create, \
                patch("logging.Logger.warning") as warning:
            runpy.run_path(str(ROOT / "backend" / "database.py"))
        warning.assert_called()
        self.assertEqual(create.call_count, 2)
        self.assertTrue(create.call_args.args[0].startswith("sqlite:"))
        self.assertNotIn("dummy-secret", str(warning.call_args))
        self.assertNotIn("postgresql://", str(warning.call_args))

    def test_existing_users_table_is_migrated_for_new_identity_fields(self):
        from alembic import command
        from alembic.config import Config

        with tempfile.TemporaryDirectory(prefix="careerai-schema-audit-") as directory:
            url = "sqlite:///" + (Path(directory) / "legacy.db").as_posix()
            engine = create_engine(url)
            migration = Config(str(ROOT / "alembic.ini"))
            migration.set_main_option("script_location", str(ROOT / "migrations"))
            migration.set_main_option("sqlalchemy.url", url)
            try:
                with patch.dict(os.environ, {"DATABASE_MIGRATION_URL": url, "DATABASE_URL": url}):
                    command.upgrade(migration, "0001_baseline")
                    baseline = {column["name"] for column in inspect(engine).get_columns("users")}
                    self.assertNotIn("google_sub", baseline)
                    command.upgrade(migration, "head")
                    columns = {column["name"] for column in inspect(engine).get_columns("users")}
                    self.assertTrue({"google_sub", "email_verified"}.issubset(columns))
                    analysis = {column["name"] for column in inspect(engine).get_columns("resume_analyses")}
                    self.assertTrue({"source", "disclaimer"}.issubset(analysis))
                    constraints = inspect(engine).get_unique_constraints("users")
                    self.assertTrue(any(item["column_names"] == ["google_sub"] for item in constraints))
                    command.downgrade(migration, "0001_baseline")
                    restored = {column["name"] for column in inspect(engine).get_columns("users")}
                    self.assertEqual(restored, baseline)
                    command.downgrade(migration, "base")
                    self.assertNotIn("users", inspect(engine).get_table_names())
            finally:
                engine.dispose()


class GoogleIdentityAuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from backend import google_identity
        cls.identity = google_identity

    def claims(self):
        return {"aud": "audit-client", "iss": "https://accounts.google.com", "exp": time.time() + 300, "sub": "audit-subject", "email": "audit@example.com", "email_verified": True}

    def test_valid_claims(self):
        claims = self.claims()
        with patch.object(self.identity.id_token, "verify_oauth2_token", return_value=claims) as verify:
            actual = self.identity.verify_google_identity("fake-token", "audit-client")
        self.assertEqual(actual, claims)
        self.assertEqual(verify.call_args.kwargs["audience"], "audit-client")

    def test_reject_invalid_identity_claims(self):
        invalid_claims = [
            {"aud": "another-client"}, {"iss": "https://attacker.invalid"},
            {"exp": time.time() - 1}, {"exp": "tomorrow"},
            {"email_verified": False}, {"email_verified": "true"},
            {"sub": ""}, {"sub": "a" * 256}, {"email": "invalid"},
        ]
        for invalid in invalid_claims:
            with self.subTest(invalid=invalid), patch.object(self.identity.id_token, "verify_oauth2_token", return_value={**self.claims(), **invalid}):
                with self.assertRaises(self.identity.InvalidGoogleIdentity):
                    self.identity.verify_google_identity("fake-token", "audit-client")

    def test_missing_configuration_skips_provider(self):
        with patch.object(self.identity.id_token, "verify_oauth2_token") as verify:
            with self.assertRaises(self.identity.GoogleIdentityUnavailable):
                self.identity.verify_google_identity("fake-token", "")
        verify.assert_not_called()

    def test_provider_transport_failure_is_distinguished(self):
        with patch.object(self.identity.id_token, "verify_oauth2_token", side_effect=self.identity.exceptions.TransportError("mock failure")):
            with self.assertRaises(self.identity.GoogleIdentityUnavailable):
                self.identity.verify_google_identity("fake-token", "audit-client")

    def test_invalid_signature_is_rejected(self):
        with patch.object(self.identity.id_token, "verify_oauth2_token", side_effect=ValueError("mock invalid signature")):
            with self.assertRaises(self.identity.InvalidGoogleIdentity):
                self.identity.verify_google_identity("fake-token", "audit-client")

    def test_real_rsa_signature_verification_and_forgery(self):
        import json
        import jwt
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.hazmat.primitives import serialization

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public = key.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        certificates = Mock(status=200, data=json.dumps({"audit-key": public.decode()}).encode())
        claims = {**self.claims(), "iat": int(time.time()) - 1, "exp": int(time.time()) + 300}
        signed = jwt.encode(claims, key, algorithm="RS256", headers={"kid": "audit-key"})
        forged = jwt.encode(claims, other_key, algorithm="RS256", headers={"kid": "audit-key"})
        # Only certificate retrieval is mocked: Google performs real RSA verification.
        with patch.object(self.identity.BoundedRequest, "__call__", return_value=certificates) as fetch:
            self.assertEqual(self.identity.verify_google_identity(signed, "audit-client")["sub"], claims["sub"])
            with self.assertRaises(self.identity.InvalidGoogleIdentity):
                self.identity.verify_google_identity(forged, "audit-client")
        self.assertGreaterEqual(fetch.call_count, 2)

    def test_provider_request_timeout_is_bounded(self):
        with patch.object(self.identity.Request, "__call__", return_value=Mock()) as request:
            self.identity.BoundedRequest()("https://example.invalid", timeout=300)
        self.assertEqual(request.call_args.kwargs["timeout"], 10)


class DocumentExtractionAuditTests(unittest.TestCase):
    def extract(self, document):
        from backend.ai import extract_text_from_docx
        buffer = io.BytesIO()
        document.save(buffer)
        buffer.seek(0)
        return extract_text_from_docx(buffer)

    def test_docx_paragraph_text_is_extracted(self):
        document = Document()
        document.add_paragraph("Audit candidate built Python services.")
        self.assertIn("Python services", self.extract(document))

    def test_docx_table_resume_content_is_extracted(self):
        document = Document()
        document.add_paragraph("Audit candidate")
        table = document.add_table(rows=1, cols=2)
        table.cell(0, 0).text = "Skills"
        table.cell(0, 1).text = "Python PostgreSQL Kubernetes"
        self.assertIn("Python PostgreSQL Kubernetes", self.extract(document))

    def test_docx_header_contact_details_are_extracted(self):
        document = Document()
        document.add_paragraph("Audit candidate experience")
        document.sections[0].header.paragraphs[0].text = "audit@example.com"
        self.assertIn("audit@example.com", self.extract(document))

    def test_corrupt_docx_is_rejected(self):
        from backend.ai import extract_text_from_docx
        with self.assertRaises(ValueError):
            extract_text_from_docx(io.BytesIO(b"not a docx"))


if __name__ == "__main__":
    unittest.main()
