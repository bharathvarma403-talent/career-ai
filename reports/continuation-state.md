# CareerAI continuation state — 2 December 2026

Confirmed commits: `5d7f925`, `2bad718`. Remaining pre-existing work: `.gitignore`, untracked `frontend/.env.example` and reports. No discarded changes.

Actual baseline: `Ran 81 tests in 4.877s`; `FAILED (failures=28, errors=3)`. There are 24 failing test methods and 3 erroring methods; failing subtests add four failure events. Full sanitized output: `backend-current.log`.

| Failing/erroring method | Root cause | Item |
|---|---|---|
| test_existing_evidence_does_not_crash | Evidence uninitialized | 2 |
| test_evidence_never_reuses_previous_issue_or_uses_suggestion | Missing evidence becomes invented/stale evidence | 2 |
| test_resume_with_bullet_points_returns_valid_analysis | String bullets violate response schema | 2 |
| test_docx_header_contact_details_are_extracted | Headers omitted | 2 |
| test_docx_table_resume_content_is_extracted | Tables omitted | 2 |
| test_14_chat_lifecycle | Request requires client-assigned role | 3 |
| test_chat_lifecycle_context_history_and_title | Content-only payload rejected | 3 |
| test_chat_unavailable_never_returns_canned_reply | Outage behavior not explicit 503 | 3 |
| test_empty_chat_message_is_rejected | No nonempty-content validation | 3 |
| test_inactive_user_cannot_login | Password login issues token to inactive account | 3 (unfinished auth) |
| test_profile_can_clear_optional_field | Explicit null ignored | 4 |
| test_blank_profile_skill_does_not_match_every_requirement | Blank skill matches all requirements | 5 |
| test_empty_skill_is_rejected | Empty skill accepted | 5 |
| test_skill_gaps_refresh_after_profile_update | Saved gaps reused | 5 |
| test_software_engineer_uses_its_own_taxonomy | Broad role-word matching selects ML taxonomy | 5 |
| test_17_resume_upload_invalid_file_type | Wrong rejection status | 6 |
| test_18_resume_upload_empty_file | Wrong rejection status | 6 |
| test_corrupt_pdf_reports_processing_failure | Corrupt upload returns success | 6 |
| test_upload_size_empty_and_extension_limits | Incorrect statuses and unbounded initial read | 6 |
| test_cors_rejects_unconfigured_origin | Wildcard CORS | 6 |
| test_documented_cors_origins_are_loaded | Environment setting ignored | 6 |
| test_upload_directory_honors_environment | Environment setting ignored | 6 |
| test_production_debug_defaults_off | Debug defaults true | 6 |
| test_production_does_not_accept_known_default_signing_secret | Unsafe secret accepted | 6 |
| test_database_connection_failure_does_not_silently_change_database | Production silently falls back | 6 |
| test_database_errors_do_not_log_connection_credentials | URL included in warning | 6 |
| test_existing_users_table_is_migrated_for_new_identity_fields | Alembic files absent | 6 |

All current failures map to requested work; no further test-expectation changes identified.

Google status: new verifier only YES (`main.py:245`); GIS credential YES (`frontend/src/components/GoogleAuthButton.tsx:56`); Google-specific fake-session fallback removed YES (component submits through API then validates session); all frontend fake sessions removed NO (`LoginPage.tsx:58`, `RegisterPage.tsx:72`); unlinked-email rejection YES (`main.py:260`); outage 503 YES (`main.py:249`); unset client ID 503 YES (`backend/google_identity.py:23`, `main.py:249`).

Environment preflight: local env files untracked/ignored PASS; SECRET_KEY PASS; matching Google client IDs PASS; GEMINI_API_KEY and GEMINI_MODEL configured (validity unverified); CORS_ORIGINS explicit PASS; SUPABASE_URL configured. APP_ENV and DEBUG fail production checks. DATABASE_URL and DATABASE_MIGRATION_URL fail requested connection-format checks; neither SELECT 1 succeeded. SUPABASE_SERVICE_ROLE_KEY is not usable and private resumes bucket verification failed. These are deployment blockers, not reasons to change isolated tests. No production migrations or data modifications were performed. Never store the credential pasted in chat; rotate it.
