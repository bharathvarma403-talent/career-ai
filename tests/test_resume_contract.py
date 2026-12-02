"""Resume response provenance and authenticated list contract."""
import unittest

# Import the existing fixture without inheriting its full audit test set.
import test_backend_audit as audit


class ResumeContractTests(unittest.TestCase):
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
