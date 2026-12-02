"""Resume response provenance and authenticated list contract."""
import unittest

# Import the existing fixture without inheriting its full audit test set.
import test_backend_audit as audit


class ResumeContractTests(unittest.TestCase):
    def test_exact_frontend_profile_payload_persists(self):
        """User-requested item 4 contract check; Node TS import verified locally."""
        import json
        import subprocess
        from pathlib import Path
        frontend = Path(__file__).resolve().parents[1] / "frontend"
        script = "import {profilePayload} from './src/lib/profile.ts'; console.log(JSON.stringify(profilePayload({full_name:'Test Candidate',target_role:'Software Engineer',experience_level:'Senior',education_degree:'BSc',education_field:'Computer Science',technical_skills:['Python'],soft_skills:[],work_experience:'Built APIs'})))"
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=frontend,
                                capture_output=True, text=True, check=True)
        payload = json.loads(result.stdout)
        fixture = audit.BackendHTTPAudit("test_health_and_openapi")
        fixture.setUpClass()
        try:
            fixture.setUp()
            response = fixture.profile(**payload)
            self.assertEqual(response.status_code, 200)
            stored = fixture.get("/api/profile").json()
            for key, value in payload.items():
                self.assertEqual(stored[key], value)
        finally:
            fixture.doCleanups()
            fixture.tearDownClass()

    def test_list_is_owned_paginated_and_newest_first(self):
        fixture = audit.BackendHTTPAudit("test_health_and_openapi")
        fixture.setUpClass()
        try:
            fixture.setUp()
            first = fixture.upload().json()
            second = fixture.upload().json()
            client = fixture.client
            self.assertEqual(client.get("/api/resumes").status_code, 401)
            self.assertEqual(client.get("/api/resumes", headers=fixture.other_headers).json(), [])
            response = fixture.get("/api/resumes?limit=1&offset=0")
            self.assertEqual(response.status_code, 200)
            self.assertEqual([item["id"] for item in response.json()], [second["id"]])
            self.assertEqual(fixture.get("/api/resumes?limit=1&offset=1").json()[0]["id"], first["id"])
            self.assertEqual(fixture.get("/api/resumes?limit=101").status_code, 422)
            analysis = fixture.get(f"/api/resumes/{first['id']}/analysis")
            self.assertEqual(analysis.status_code, 200)
            self.assertEqual(analysis.json()["source"], "fallback")
            self.assertTrue(analysis.json()["disclaimer"])
        finally:
            fixture.doCleanups()
            fixture.tearDownClass()
