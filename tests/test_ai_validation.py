"""Regression checks for untrusted AI output and explicit provider failures."""

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# Standalone execution must never consume live database/API credentials.
with patch.dict(os.environ, {
    "APP_ENV": "development",
    "DATABASE_URL": "sqlite://",
    "SECRET_KEY": "ai-validation-test-signing-secret-for-isolated-tests",
    "GEMINI_API_KEY": "",
    "GEMINI_MODEL": "unit-test-model",
    "GOOGLE_CLIENT_ID": "123-unit-test.apps.googleusercontent.com",
    "DEBUG": "false",
}):
    from backend import ai


class AnalysisEvidenceTests(unittest.TestCase):
    def test_existing_evidence_does_not_crash(self):
        result = ai.validate_analysis_output({
            "detected_mistakes": [{
                "category": "readability",
                "message": "Add detail to this bullet",
                "evidence": "Built services",
            }],
        }, "Built services")
        self.assertEqual(result["detected_mistakes"][0]["evidence"], "Built services")

    def test_evidence_never_reuses_previous_issue_or_uses_suggestion(self):
        result = ai.validate_analysis_output({
            "detected_mistakes": [
                {"message": "Missing evidence", "suggestion": "Managed teams"},
                {"message": "Specific issue", "evidence": "Built services"},
            ],
        }, "Managed teams\nBuilt services")
        self.assertEqual(len(result["detected_mistakes"]), 1)
        self.assertEqual(result["detected_mistakes"][0]["evidence"], "Built services")


if __name__ == "__main__":
    unittest.main()
