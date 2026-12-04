"""HTTP regression audit. Run with scripts/run_backend_tests.py for isolation.

These assertions describe required behavior; failures expose unresolved defects.
External providers are mocked, and the runner uses disposable SQLite/uploads.
"""
import io
import time
import os
import unittest
import uuid
from unittest.mock import MagicMock, patch

if os.environ.get("PYTHON_DOTENV_DISABLED") != "1":
    raise RuntimeError("Use scripts/run_backend_tests.py to avoid local secrets/data")

from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfWriter

import main
from backend.database import SessionLocal
from backend.models import User, UserProfile


class BackendHTTPAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.password = "AuditPassword123!"
        cls.password_hash = main.hash_password(cls.password)
        cls.client = TestClient(main.app, raise_server_exceptions=False)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def setUp(self):
        self.network = patch("urllib.request.urlopen", side_effect=OSError("offline audit"))
        self.network.start()
        self.addCleanup(self.network.stop)
        self.rest = patch("requests.post", side_effect=OSError("offline audit"))
        self.rest.start()
        self.addCleanup(self.rest.stop)
        self.sdk = patch("backend.ai.get_model", return_value=None)
        self.sdk.start()
        self.addCleanup(self.sdk.stop)
        with SessionLocal() as db:
            self.user = User(email=f"audit_{uuid.uuid4().hex}@example.com", hashed_password=self.password_hash)
            self.other = User(email=f"other_{uuid.uuid4().hex}@example.com", hashed_password=self.password_hash)
            db.add_all([self.user, self.other])
            db.commit()
            db.refresh(self.user)
            db.refresh(self.other)
            db.add_all([UserProfile(user_id=self.user.id), UserProfile(user_id=self.other.id)])
            db.commit()
            db.refresh(self.user)
            db.refresh(self.other)
        self.headers = {"Authorization": "Bearer " + main.create_access_token(str(self.user.id))}
        self.other_headers = {"Authorization": "Bearer " + main.create_access_token(str(self.other.id))}

    def get(self, url, **kwargs):
        return self.client.get(url, headers=self.headers, **kwargs)

    def post(self, url, **kwargs):
        return self.client.post(url, headers=self.headers, **kwargs)

    def profile(self, **data):
        return self.client.put("/api/profile", headers=self.headers, json=data)

    def docx(self):
        document = Document()
        for paragraph in [
            "Audit Candidate", "audit@example.com | +1 555 123 4567", "Summary",
            "Software engineer building reliable services.", "Education", "BSc Computer Science",
            "Technical Skills", "Python, FastAPI, SQL, Docker", "Experience",
            "Built services that improved response times by 25%.", "Projects",
            "Developed a testing dashboard used by 20 engineers.",
        ]:
            document.add_paragraph(paragraph)
        stream = io.BytesIO()
        document.save(stream)
        return stream.getvalue()

    def upload(self, filename="audit.docx", content=None):
        return self.post("/api/resumes/upload", files={"file": (filename, content if content is not None else self.docx())})

    def google_response(self, **claims):
        return patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims)

    def google_sign_in(self, email, subject, **claims):
        with self.google_response(email=email, sub=subject, email_verified=True, aud=main.GOOGLE_CLIENT_ID,
                                  iss="accounts.google.com", exp=time.time() + 300, **claims):
            return self.client.post("/api/auth/google", json={"credential": "test-google-token"})

    def test_health_and_openapi(self):
        self.assertEqual(self.client.get("/api/health").status_code, 200)
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200)
        self.assertIn("/api/resumes/upload", response.json()["paths"])

    def test_protected_routes_require_authentication(self):
        cases = [
            ("GET", "/api/auth/me"), ("GET", "/api/profile"), ("PUT", "/api/profile"),
            ("POST", "/api/resumes/upload"), ("GET", "/api/resumes/1/analysis"),
            ("GET", "/api/analyses/history"), ("GET", "/api/skills"), ("POST", "/api/skills"),
            ("GET", "/api/skill-gaps"), ("POST", "/api/skill-gaps/analyze"),
            ("GET", "/api/career/recommendations"), ("POST", "/api/career/recommendations"),
            ("GET", "/api/chat/conversations"), ("POST", "/api/chat/conversations"),
            ("GET", "/api/chat/conversations/1/messages"), ("POST", "/api/chat/conversations/1/messages"),
        ]
        for method, url in cases:
            with self.subTest(method=method, url=url):
                self.assertEqual(self.client.request(method, url).status_code, 401)

    def test_registration_login_duplicate_and_bad_password(self):
        data = {"email": f"register_{uuid.uuid4().hex}@example.com", "password": self.password}
        registered = self.client.post("/api/auth/register", json=data)
        self.assertEqual(registered.status_code, 200, registered.text)
        self.assertNotIn("hashed_password", registered.json())
        self.assertEqual(self.client.post("/api/auth/register", json=data).status_code, 400)
        self.assertEqual(self.client.post("/api/auth/login", json=data).status_code, 200)
        data["password"] = "IncorrectPassword"
        self.assertEqual(self.client.post("/api/auth/login", json=data).status_code, 401)

    def test_registration_input_validation_and_bcrypt_byte_limit(self):
        for email, password in [("bad", self.password), ("short@example.com", "12345"), ("long@example.com", "x" * 73), ("unicode@example.com", "\u00e9" * 37)]:
            with self.subTest(email=email):
                response = self.client.post("/api/auth/register", json={"email": email, "password": password})
                self.assertEqual(response.status_code, 422, response.text)

    def test_expired_invalid_and_nonexistent_user_tokens(self):
        cases = [("forged.token", 401), (main.create_access_token(str(self.user.id), expires_minutes=-1), 401), (main.create_access_token("999999999"), 404)]
        for token, expected in cases:
            with self.subTest(expected=expected):
                self.assertEqual(self.client.get("/api/profile", headers={"Authorization": "Bearer " + token}).status_code, expected)

    def test_inactive_user_cannot_access_protected_api(self):
        with SessionLocal() as db:
            db.get(User, self.user.id).is_active = False
            db.commit()
        self.assertEqual(self.get("/api/profile").status_code, 400)

    def test_inactive_user_cannot_login(self):
        with SessionLocal() as db:
            db.get(User, self.user.id).is_active = False
            db.commit()
        response = self.client.post("/api/auth/login", json={"email": self.user.email, "password": self.password})
        self.assertIn(response.status_code, (400, 401, 403), response.text)

    def test_google_demo_identity_is_rejected(self):
        response = self.client.post("/api/auth/google", json={"email": self.user.email, "name": "Attacker"})
        self.assertIn(response.status_code, (401, 403))
        self.assertNotIn("access_token", response.json())

    def test_google_invalid_token_returns_client_error(self):
        with patch("google.oauth2.id_token.verify_oauth2_token", side_effect=ValueError("invalid signature")):
            response = self.client.post("/api/auth/google", json={"credential": "invalid-token"})
        self.assertIn(response.status_code, (401, 403), response.text)
        self.assertNotIn("access_token", response.json())

    def test_google_wrong_audience_is_rejected(self):
        with self.google_response(email=self.user.email, email_verified=True, aud="different-app", iss="accounts.google.com", sub="external-sub", exp=9999999999):
            response = self.client.post("/api/auth/google", json={"credential": "mock-token-for-different-app"})
        self.assertIn(response.status_code, (400, 401, 403), response.text)

    def test_google_unverified_email_is_rejected(self):
        with self.google_response(email=self.user.email, email_verified=False, aud=main.GOOGLE_CLIENT_ID, iss="accounts.google.com", sub="external-sub", exp=9999999999):
            response = self.client.post("/api/auth/google", json={"credential": "mock-unverified-email-token"})
        self.assertIn(response.status_code, (400, 401, 403), response.text)

    def test_google_subject_survives_provider_email_change(self):
        subject = uuid.uuid4().hex
        registered = self.google_sign_in(f"{subject}@gmail.com", subject)
        self.assertEqual(registered.status_code, 200, registered.text)
        # A later token from the same identity may present a new email.
        repeated = self.google_sign_in(f"new-{subject}@example.com", subject)
        self.assertEqual(repeated.status_code, 200, repeated.text)
        self.assertEqual(repeated.json()["user_id"], registered.json()["user_id"])
        with SessionLocal() as db:
            user = db.get(User, registered.json()["user_id"])
            self.assertEqual(user.google_sub, subject)
            self.assertTrue(user.email_verified)

    def test_google_missing_client_configuration_fails_closed(self):
        with patch.object(main, "GOOGLE_CLIENT_ID", ""), patch("google.oauth2.id_token.verify_oauth2_token") as verify:
            response = self.client.post("/api/auth/google", json={"credential": "test-token"})
        verify.assert_not_called()
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("access_token", response.json())

    def test_google_links_authoritative_mailboxes_without_password_and_preserves_profile(self):
        for domain, claims in [("gmail.com", {}), ("example.com", {"hd": "example.com"})]:
            with self.subTest(domain=domain):
                subject = uuid.uuid4().hex
                email = f"CareerAI{subject}@{domain}"
                credentials = {"email": email, "password": self.password}
                registered = self.client.post("/api/auth/register", json=credentials)
                self.assertEqual(registered.status_code, 200, registered.text)
                user_id = registered.json()["user_id"]
                old_session = {"Authorization": "Bearer " + registered.json()["access_token"]}
                saved = self.client.put("/api/profile", headers=old_session, json={"full_name": "Original profile"})
                self.assertEqual(saved.status_code, 200, saved.text)

                linked = self.google_sign_in(email.lower(), subject, **claims)
                self.assertEqual(linked.status_code, 200, linked.text)
                self.assertEqual(linked.json()["user_id"], user_id)
                google_session = {"Authorization": "Bearer " + linked.json()["access_token"]}
                profile = self.client.get("/api/profile", headers=google_session)
                self.assertEqual(profile.status_code, 200, profile.text)
                self.assertEqual(profile.json()["full_name"], "Original profile")
                self.assertEqual(self.google_sign_in(email.lower(), subject, **claims).json()["user_id"], user_id)

                # The earlier registrant never proved control of this mailbox.
                self.assertEqual(self.client.post("/api/auth/login", json=credentials).status_code, 401)
                self.assertEqual(self.client.get("/api/profile", headers=old_session).status_code, 401)
                self.assertEqual(self.client.get("/api/resumes", headers=old_session).status_code, 401)
                with SessionLocal() as db:
                    user = db.get(User, user_id)
                    self.assertEqual(user.google_sub, subject)
                    self.assertTrue(user.email_verified)

    def test_google_verified_external_mailbox_alone_cannot_link_existing_account(self):
        response = self.google_sign_in(self.user.email, uuid.uuid4().hex)
        self.assertIn(response.status_code, (403, 409))
        self.assertNotIn("access_token", response.json())
        with SessionLocal() as db:
            self.assertIsNone(db.get(User, self.user.id).google_sub)

    def test_external_account_link_and_optional_password_setup(self):
        claims = dict(email=self.user.email, sub=uuid.uuid4().hex, email_verified=True,
                      aud=main.GOOGLE_CLIENT_ID, iss="accounts.google.com", exp=time.time() + 300)
        link_path = "/api/auth/google/link"
        body = {"credential": "verified-test-token"}
        with self.google_response(**claims):
            self.assertEqual(self.client.post(link_path, json=body).status_code, 401)
            mismatch = self.client.post(link_path, json=body, headers=self.other_headers)
            self.assertEqual(mismatch.status_code, 403)
            linked = self.client.post(link_path, json=body, headers=self.headers)
            self.assertEqual(linked.status_code, 200, linked.text)
            self.assertEqual(linked.json()["user_id"], self.user.id)
            self.assertEqual(self.client.post("/api/auth/google", json=body).status_code, 200)
        headers = {"Authorization": "Bearer " + linked.json()["access_token"]}
        path = "/api/auth/password"
        self.assertTrue(self.client.get("/api/auth/sign-in-methods", headers=headers).json()["password_setup_available"])
        self.assertEqual(self.client.post(path, json={"password": self.password}, headers=headers).status_code, 400)
        new_password = {"password": "New-CareerAI-password"}
        self.assertEqual(self.client.post(path, json=new_password, headers=self.headers).status_code, 401)
        self.assertEqual(self.client.post(path, json=new_password, headers=headers).status_code, 204)
        self.assertEqual(self.client.post(path, json=new_password, headers=headers).status_code, 403)
        logged_in = self.client.post("/api/auth/login", json={"email":self.user.email, **new_password})
        self.assertEqual(logged_in.status_code, 200)
        self.assertEqual(logged_in.json()["user_id"], self.user.id)
        password_session = {"Authorization": "Bearer " + logged_in.json()["access_token"]}
        self.assertEqual(self.client.get("/api/profile", headers=password_session).status_code, 200)
        self.assertEqual(self.client.get("/api/profile", headers=self.headers).status_code, 401)

    def test_inactive_account_cannot_link_google(self):
        email = f"{uuid.uuid4().hex}@gmail.com"
        with SessionLocal() as db:
            user = db.get(User, self.user.id)
            user.email = email
            user.is_active = False
            db.commit()
        response = self.google_sign_in(email, uuid.uuid4().hex)
        self.assertEqual(response.status_code, 403)
        with SessionLocal() as db:
            self.assertIsNone(db.get(User, self.user.id).google_sub)

    def test_google_cannot_replace_previously_linked_subject(self):
        saved_subject = uuid.uuid4().hex
        email = f"{saved_subject}@gmail.com"
        with SessionLocal() as db:
            user = db.get(User, self.user.id)
            user.email = email
            user.google_sub = saved_subject
            user.email_verified = True
            db.commit()
        response = self.google_sign_in(email, uuid.uuid4().hex)
        self.assertIn(response.status_code, (403, 409))
        self.assertNotIn("access_token", response.json())
        with SessionLocal() as db:
            self.assertEqual(db.get(User, self.user.id).google_sub, saved_subject)

    def test_google_cannot_choose_between_legacy_case_collisions(self):
        email = f"Legacy{uuid.uuid4().hex}@gmail.com"
        with SessionLocal() as db:
            db.get(User, self.user.id).email = email
            db.get(User, self.other.id).email = email.lower()
            db.commit()
        response = self.google_sign_in(email, uuid.uuid4().hex)
        self.assertIn(response.status_code, (403, 409))
        self.assertNotIn("access_token", response.json())
        with SessionLocal() as db:
            self.assertIsNone(db.get(User, self.user.id).google_sub)
            self.assertIsNone(db.get(User, self.other.id).google_sub)

    def test_profile_roundtrip_and_user_isolation(self):
        response = self.profile(full_name="Audit Candidate", technical_skills=["Python", "SQL"], degree="BSc", career_goals="Build systems")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.get("/api/auth/me").json()["technical_skills"], ["Python", "SQL"])
        other = self.client.get("/api/profile", headers=self.other_headers).json()
        self.assertIsNone(other["full_name"])

    def test_profile_can_clear_optional_field(self):
        self.profile(full_name="Clear this")
        response = self.profile(full_name=None)
        self.assertIsNone(response.json()["full_name"])

    def test_skills_add_list_and_case_insensitive_duplicate(self):
        first = self.post("/api/skills", json={"name": "Python", "category": "technical"})
        duplicate = self.post("/api/skills", json={"name": "python", "category": "technical"})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["id"], duplicate.json()["id"])
        self.assertEqual(len(self.get("/api/skills").json()), 1)
        self.assertEqual(self.client.get("/api/skills", headers=self.other_headers).json(), [])

    def test_empty_skill_is_rejected(self):
        response = self.post("/api/skills", json={"name": ""})
        self.assertIn(response.status_code, (400, 422), response.text)

    def test_upload_releases_database_connection_during_analysis(self):
        from sqlalchemy import event
        from backend.database import engine
        connections = set()

        def checkout(dbapi_connection, record, proxy):
            connections.add(id(record))

        def checkin(dbapi_connection, record):
            connections.discard(id(record))

        captured = []
        def analyze(path, key):
            captured.append(len(connections))
            return main.build_fallback_analysis("Synthetic candidate with Python experience")

        event.listen(engine, "checkout", checkout)
        event.listen(engine, "checkin", checkin)
        try:
            with patch.object(main, "analyze_resume_file", side_effect=analyze):
                response = self.upload()
            self.assertEqual(response.status_code, 200)
            self.assertEqual(captured, [0])
        finally:
            event.remove(engine, "checkout", checkout)
            event.remove(engine, "checkin", checkin)

    def test_docx_upload_analysis_history_and_ownership(self):
        response = self.upload()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "processed")
        resume_id = response.json()["id"]
        analysis = self.get(f"/api/resumes/{resume_id}/analysis")
        self.assertEqual(analysis.status_code, 200, analysis.text)
        self.assertGreaterEqual(analysis.json()["overall_score"], 0)
        self.assertLessEqual(analysis.json()["overall_score"], 100)
        self.assertEqual(len(self.get("/api/analyses/history").json()), 1)
        self.assertEqual(self.client.get(f"/api/resumes/{resume_id}/analysis", headers=self.other_headers).status_code, 404)
        self.assertEqual(self.client.get("/api/analyses/history", headers=self.other_headers).json(), [])

    def test_upload_size_empty_and_extension_limits(self):
        for filename, content, expected in [("a.exe", b"data", 415), ("a.pdf", b"", 422), ("a.pdf", b"x" * (10 * 1024 * 1024 + 1), 413)]:
            with self.subTest(filename=filename, size=len(content)):
                response = self.upload(filename, content)
                self.assertEqual(response.status_code, expected, response.text)

    def test_upload_sanitizes_path(self):
        response = self.upload("../../audit.docx")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("/", response.json()["filename"])
        self.assertNotIn("\\", response.json()["filename"])

    def test_corrupt_pdf_reports_processing_failure(self):
        response = self.upload("corrupt.pdf", b"not a PDF document")
        self.assertEqual(response.status_code, 422, response.text)
        self.assertIn("detail", response.json())
        self.assertEqual(self.get("/api/analyses/history").json(), [])

    def test_blank_pdf_reports_extraction_issue(self):
        stream = io.BytesIO()
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        writer.write(stream)
        response = self.upload("blank.pdf", stream.getvalue())
        self.assertEqual(response.status_code, 200, response.text)
        analysis = self.get(f"/api/resumes/{response.json()['id']}/analysis").json()
        self.assertEqual(analysis["overall_score"], 0)
        self.assertTrue(any(issue["category"] == "extraction" for issue in analysis["detected_mistakes"]))

    def test_resume_with_bullet_points_returns_valid_analysis(self):
        document = Document(io.BytesIO(self.docx()))
        document.add_paragraph("- Built services that improved response times by 25%.")
        stream = io.BytesIO()
        document.save(stream)
        uploaded = self.upload("bullets.docx", stream.getvalue())
        self.assertEqual(uploaded.status_code, 200)
        response = self.get(f"/api/resumes/{uploaded.json()['id']}/analysis")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIsInstance(response.json()["improved_bullets"], list)

    def test_missing_resume_returns_404(self):
        self.assertEqual(self.get("/api/resumes/999999999/analysis").status_code, 404)

    def test_valid_pdf_and_docx_have_retrievable_analyses(self):
        from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject
        writer = PdfWriter()
        page = writer.add_blank_page(width=612, height=792)
        font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica")})
        page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
        stream = DecodedStreamObject()
        stream.set_data(b"BT /F1 12 Tf 50 700 Td (Audit Candidate - Python engineer, built APIs improving latency 20%.) Tj ET")
        page[NameObject("/Contents")] = stream
        pdf = io.BytesIO()
        writer.write(pdf)
        for filename, content in [("valid.pdf", pdf.getvalue()), ("valid.docx", self.docx())]:
            with self.subTest(filename=filename):
                response = self.upload(filename, content)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["status"], "processed")
                analysis = self.get(f"/api/resumes/{response.json()['id']}/analysis")
                self.assertEqual(analysis.status_code, 200, analysis.text)
                self.assertGreaterEqual(analysis.json()["overall_score"], 0)
                self.assertLessEqual(analysis.json()["overall_score"], 100)

    def test_recommendation_empty_profile_and_body_input(self):
        response = self.post("/api/career/recommendations", json={"target_role": "Frontend Developer"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["target_role"], "Frontend Developer")
        self.assertEqual(response.json()["match_percentage"], 0)
        self.assertEqual(response.json()["existing_skills"], [])
        self.assertGreater(len(self.get("/api/career/recommendations").json()), 0)

    def test_software_engineer_uses_its_own_taxonomy(self):
        response = self.post("/api/career/recommendations", json={"target_role": "Software Engineer"})
        missing = {s.lower() for s in response.json()["missing_skills"]}
        self.assertEqual(missing, set(main.ROLE_CORE_SKILLS["software engineer"]))

    def test_blank_profile_skill_does_not_match_every_requirement(self):
        self.profile(technical_skills=[" "])
        response = self.post("/api/career/recommendations", json={"target_role": "Software Engineer"})
        self.assertEqual(response.json()["existing_skills"], [], response.text)
        self.assertEqual(response.json()["match_percentage"], 0)

    def test_skill_gaps_refresh_after_profile_update(self):
        url = "/api/skill-gaps/analyze?target_role=Software%20Engineer"
        before = self.post(url).json()
        self.assertEqual(next(g for g in before if g["skill_name"].lower() == "python")["current_status"], "missing")
        self.profile(technical_skills=["Python"])
        after = self.post(url).json()
        self.assertEqual(next(g for g in after if g["skill_name"].lower() == "python")["current_status"], "possessed")

    def test_skill_gap_persistence_and_isolation(self):
        response = self.post("/api/skill-gaps/analyze", json={"target_role": "Frontend Developer"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertGreater(len(response.json()), 0)
        self.assertEqual(len(self.get("/api/skill-gaps").json()), len(response.json()))
        self.assertEqual(self.client.get("/api/skill-gaps", headers=self.other_headers).json(), [])

    def test_chat_lifecycle_context_history_and_title(self):
        self.profile(full_name="Audit Candidate", technical_skills=["Python"])
        conv = self.post("/api/chat/conversations").json()
        url = f"/api/chat/conversations/{conv['id']}/messages"
        provider = MagicMock(status_code=200)
        reply = "Provider test response: build on Python with automated testing."
        provider.json.return_value = {"candidates": [{"content": {"parts": [{"text": reply}]}}]}
        with patch.object(main, "GEMINI_API_KEY", "synthetic-test-key"), patch("requests.post", return_value=provider) as send:
            response = self.post(url, json={"content": "Which skills should I learn?"})
        send.assert_called_once()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["role"], "assistant")
        self.assertIn("Python", response.json()["content"])
        self.assertEqual(response.json()["content"], reply)
        self.assertEqual(len(self.get(url).json()), 2)
        conversations = self.get("/api/chat/conversations").json()
        self.assertEqual(conversations[0]["message_count"], 2)
        self.assertEqual(conversations[0]["title"], "Which skills should I learn?")

    def test_chat_unavailable_never_returns_canned_reply(self):
        import requests
        for enabled, failure in [(False, OSError("offline")), (True, requests.Timeout("timeout")), (True, requests.ConnectionError("offline"))]:
            with self.subTest(enabled=enabled, failure=type(failure).__name__):
                conv = self.post("/api/chat/conversations").json()
                url = f"/api/chat/conversations/{conv['id']}/messages"
                with patch.object(main, "GEMINI_API_KEY", "synthetic-test-key" if enabled else ""), patch("requests.post", side_effect=failure):
                    response = self.post(url, json={"content": "Help with my resume"})
                self.assertEqual(response.status_code, 503, response.text)
                self.assertIn("detail", response.json())
                self.assertFalse(any(message["role"] == "assistant" for message in self.get(url).json()))

    def test_google_other_invalid_claims_and_transport_failure(self):
        from google.auth.exceptions import TransportError
        valid = dict(aud=main.GOOGLE_CLIENT_ID, iss="accounts.google.com", exp=time.time() + 300,
                     email="new-google@example.com", email_verified=True, sub="google-subject")
        for change in [{"iss": "attacker.invalid"}, {"exp": time.time() - 1}, {"sub": ""}]:
            with self.subTest(change=change), self.google_response(**{**valid, **change}):
                response = self.client.post("/api/auth/google", json={"credential": "test-token"})
                self.assertIn(response.status_code, (401, 403), response.text)
                self.assertNotIn("access_token", response.json())
        with patch("google.oauth2.id_token.verify_oauth2_token", side_effect=TransportError("offline")):
            response = self.client.post("/api/auth/google", json={"credential": "test-token"})
        self.assertEqual(response.status_code, 503, response.text)
        self.assertNotIn("access_token", response.json())

    def test_chat_read_write_cross_user_isolation(self):
        conv = self.post("/api/chat/conversations").json()
        url = f"/api/chat/conversations/{conv['id']}/messages"
        self.assertEqual(self.client.get(url, headers=self.other_headers).status_code, 404)
        self.assertEqual(self.client.post(url, headers=self.other_headers, json={"role": "user", "content": "Probe"}).status_code, 404)
        self.assertEqual(self.client.get("/api/chat/conversations", headers=self.other_headers).json(), [])

    def test_empty_chat_message_is_rejected(self):
        conv = self.post("/api/chat/conversations").json()
        response = self.post(f"/api/chat/conversations/{conv['id']}/messages", json={"role": "user", "content": ""})
        self.assertIn(response.status_code, (400, 422), response.text)

    def test_malformed_json_and_wrong_profile_types_are_rejected(self):
        self.assertEqual(self.client.post("/api/auth/login", content="{", headers={"Content-Type": "application/json"}).status_code, 422)
        self.assertEqual(self.profile(technical_skills="Python").status_code, 422)
        self.assertEqual(self.get("/api/resumes/not-a-number/analysis").status_code, 422)

    def test_cors_rejects_unconfigured_origin(self):
        response = self.client.options("/api/profile", headers={"Origin": "https://untrusted.example", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"})
        self.assertNotEqual(response.headers.get("access-control-allow-origin"), "https://untrusted.example")


if __name__ == "__main__":
    unittest.main()
