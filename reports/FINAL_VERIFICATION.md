# CareerAI verification report — 2 December 2026

The implemented fixes pass the local automated gates and the live HTTP smoke checks. This is **not yet a complete production or browser sign-off**: real Google sign-in, live Gemini responses, PostgreSQL RLS, private Supabase storage, and the final browser journey remain unverified.

Repository: `D:\Own webs\career ai`. File names below are repository-relative. No production tests or migrations were run. The credential pasted into chat was not used or saved by this continuation.

## Results and real command output

| Check | Before | Latest verified result |
|---|---|---|
| Original backend baseline | 75 tests; 23 failure events, 2 errors | Superseded by the stricter continuation suite |
| Continuation backend baseline | 81 tests; 28 failure events, 3 errors | 87 passed, 0 failed, 0 errors, 0 skips |
| Frontend tests | 17 passed | 19 passed, 0 failed, 0 skipped |
| TypeScript | 3 errors | 0 errors, both app and Node project configs |
| Lint | 12 warnings | 0 warnings with `--deny-warnings` |
| Production frontend build | Passed without enforcing types | Passed after mandatory type checking |
| Live local HTTP flow | Not fully verified | Four smoke-check groups passed |
| PostgreSQL migration/RLS gate | Not run | Still not run: disposable local URL absent |
| Final browser/provider verification | Incomplete | Still incomplete; see limits below |

The continuation baseline contained 24 failing test methods and 3 erroring methods. Four extra failing subtests explain 28 failure events versus 24 failing methods. The test count increased with stricter Google verification, profile-contract, resume-list, and storage coverage. These are different snapshots, not contradictory totals. The complete original failure-to-item mapping is in `reports/continuation-state.md`; that file is historical, not the current status.

Original saved output (`reports/backend-baseline-2026-12-02.log`):

```text
Ran 75 tests in 6.395s
FAILED (failures=23, errors=2)
```

Continuation baseline, captured before the fixes:

```text
Ran 81 tests in 4.877s
FAILED (failures=28, errors=3)
```

Latest combined run, saved in `reports/backend-current.log`, exit code 0:

```text
> node --test tests/*.test.mjs
tests 19
pass 19
fail 0
skipped 0
> oxlint --deny-warnings
> npm run typecheck && vite build
> tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json
Ran 87 tests in 14.435s
OK
Unique failing/erroring test methods: 0
```

The lines above omit terminal decoration and unrelated logging. The full log contains dependency deprecation warnings; zero lint warnings does not mean zero Python dependency warnings.

Latest live HTTP run, exit code 0:

```text
PASS: register, profile persistence after login, account isolation
PASS: valid PDF/DOCX analysis, fallback labels, corrupt upload rejection, download ownership
PASS: empty-profile and populated-profile career matching
PASS: disabled AI returns 503 with no fabricated assistant message
```

This used synthetic accounts and generated PDF/DOCX files against the verified `scripts/run_browser_audit_backend.py` process. That launcher disables dotenv loading and provider credentials and uses a temporary SQLite database and upload directory. It did not exercise a browser. Analysis results were actual rule-based analysis of uploaded fixtures, explicitly marked `fallback`; they were not Gemini results.

## Item 1 — Google authentication

Files: `backend/google_identity.py`, `main.py`, `backend/models.py`, `backend/schemas.py`, `frontend/src/components/GoogleAuthButton.tsx`, `requirements.txt`.

The route uses the new verifier. The frontend sends the GIS ID-token credential. Verification covers signature, audience, issuer, expiration, verified email, and subject. Accounts are identified by Google subject. An existing unlinked email is rejected with password-sign-in guidance instead of being automatically linked. Invalid credentials are rejected; missing configuration and verifier transport failure return controlled 503 responses. Fake Google sessions were removed.

Coverage: claim rejection, transport outage, missing configuration, bounded timeout, local RSA signature verification and forgery in `tests/test_config_audit.py`; route authorization and email-collision behavior in `tests/test_backend_audit.py`. Real Google account sign-in remains unverified.

## Item 2 — Resume analysis and history

Files: `backend/ai.py`, `backend/schemas.py`, `backend/models.py`, `main.py`, `frontend/src/pages/ResumeAnalysis.tsx`, `migrations/versions/0002_identity_provenance.py`.

Each issue now validates its own evidence without an uninitialized variable or reuse of another issue's evidence. DOCX extraction includes tables, headers, and footers. Analysis uses a canonical validated response before persistence; fallback bullets conform to the contract. Persisted source/disclaimer fields distinguish Gemini from rule-based output. Resume history is authenticated, owned by the requesting user, paginated, and newest-first. The analysis page no longer manufactures sample scores or findings.

Fixed coverage includes `test_existing_evidence_does_not_crash`, `test_evidence_never_reuses_previous_issue_or_uses_suggestion`, `test_resume_with_bullet_points_returns_valid_analysis`, DOCX header/table extraction tests, PDF/DOCX HTTP retrieval, and `test_list_is_owned_paginated_and_newest_first`.

## Item 3 — Honest frontend errors and chat

Files: `frontend/src/lib/api.ts`, `frontend/src/components/Navbar.tsx`, `frontend/src/components/GoogleAuthButton.tsx`, `frontend/src/pages/LoginPage.tsx`, `RegisterPage.tsx`, `ResumeUpload.tsx`, `ResumeAnalysis.tsx`, `Chatbot.tsx`, `Dashboard.tsx`, and `main.py`.

The shared typed API client handles network, validation, non-JSON, and server errors. Authentication payloads are validated before session storage. Logout and 401 handling clear account state. Login/registration/upload failures no longer manufacture success or redirect to sample results. Chat sends content only; the server assigns the user role. Provider failure returns 503 and does not save a fabricated assistant response. Inactive password accounts are rejected.

Fixed coverage includes chat lifecycle, context/history/title, empty-message rejection, unavailable-provider behavior, inactive login, and the frontend API/error/session tests. Earlier chat behavior had canned fallback paths; an assistant bubble from that earlier audit is **not evidence of a real provider response**. The final disabled-provider check explicitly confirms there is no canned assistant reply. A live provider round-trip is still required.

## Item 4 — Profile contract and account cache

Files: `frontend/src/lib/profile.ts`, `frontend/src/pages/UserProfile.tsx`, `frontend/src/lib/api.ts`, `main.py`; tests in `frontend/tests/profile.test.mjs`, `frontend/tests/session.test.mjs`, and `tests/test_resume_contract.py`.

The form now sends structured work-experience entries while preserving the backend list contract. This avoids changing the API schema and persisted data type. Explicit null clears optional profile fields. The backend-confirmed response is cached only after a successful save, under the user's ID. Logout/401 clears all `career_ai_*` state.

`test_exact_frontend_profile_payload_persists` executes the frontend serializer and posts that exact payload to the backend. Frontend tests check payload shape and account-state clearing. Live HTTP checks confirm persistence after a new login and isolation from a second account. The final same-browser logout/login journey remains pending.

## Item 5 — Career matching

Files: `main.py`, `frontend/src/pages/CareerRecommendations.tsx`.

The backend owns the role taxonomy, aliases, and weighted scoring. Exact role selection prevents Software Engineer from inheriting an ML taxonomy. Blank skills do not match requirements. Empty profiles score zero without invented skills. Profile skill changes invalidate saved results, and requested role results are recomputed. The frontend renders backend matches and missing skills instead of calculating its own score.

Fixed coverage includes `test_blank_profile_skill_does_not_match_every_requirement`, `test_empty_skill_is_rejected`, `test_skill_gaps_refresh_after_profile_update`, and `test_software_engineer_uses_its_own_taxonomy`. Live empty/populated-profile checks also passed.

## Item 6 — Configuration, migrations, storage, uploads

Files: `backend/config.py`, `backend/database.py`, `backend/storage.py`, `backend/uploads.py`, `main.py`, `alembic.ini`, `migrations/env.py`, all three migration files, `backend/.env.example`, `README.md`, `scripts/verify_environment.py`, and `scripts/test_local_postgres_rls.py`.

Production validates required settings and fails on database connection errors. Development alone permits SQLite fallback. DEBUG defaults false; CORS uses explicit origins; UPLOAD_DIR is honored. Errors avoid connection credentials. Runtime uses NullPool and DATABASE_URL; migrations use DATABASE_MIGRATION_URL. Startup does not create production tables.

Migrations provide a baseline, reversible identity/provenance additions, and PostgreSQL-only RLS on 11 application tables with no policies. SQLite upgrade/downgrade checks pass. Actual PostgreSQL RLS has not been executed or proven.

Development storage uses local disk; production storage uses the private `resumes` bucket through existing httpx, avoiding another SDK. Keys contain the owner ID and random UUID. Downloads verify ownership before storage access. Mock transport tests verify private storage requests and reject a public bucket.

Upload validation reads in bounded chunks, enforces a 10 MiB application limit, sanitizes names, checks PDF/DOCX content, and returns 413/415/422 for oversized/unsupported/corrupt uploads. Valid PDF and DOCX uploads and retrieval pass. This bounds application reads; it is not a claim about upstream proxy or multipart-spooling limits.

Fixed tests cover production secret/debug validation, CORS, upload directory, database failure/redaction, migration schema/downgrade, corrupt/empty/unsupported/oversized uploads, bounded reads, private-bucket enforcement, and download ownership.

## Item 7 — Quality gates

Files: `frontend/package.json`, `frontend/src/components/Footer.tsx`, `GoogleAuthButton.tsx`, `frontend/src/pages/LandingPage.tsx`, `Dashboard.tsx`, `Chatbot.tsx`, `CareerRecommendations.tsx`, `scripts/run_backend_tests.py`, and `scripts/capture_backend_audit.py`.

The three TypeScript errors are resolved and lint has zero warnings. Build runs both TypeScript configs before Vite. The combined runner propagates test, lint, typecheck, and build failures. No rate limiter was added. Earlier work added explicit requirements for google-auth, httpx, and Alembic; this final continuation added no dependencies. Dependency modernization was not attempted.

Run all local gates from the repository root:

```powershell
rtk proxy .\venv\Scripts\python.exe scripts/capture_backend_audit.py --all
```

The underlying direct command is `rtk proxy .\venv\Scripts\python.exe scripts/run_backend_tests.py --all`. The capture wrapper redacts synthetic JWTs and saves the output. Neither command loads application dotenv files or uses production storage/data.

## Commit record and preserved work

| Commit | Purpose |
|---|---|
| `b8b7f4d` | Secret-safe example and environment preflight |
| `5d7f925` | Separate six approved test corrections before fixes |
| `2bad718` | Google ID-token verification and subject identity |
| `117fe00` | Evidence handling and DOCX extraction |
| `d3f3f42` | Canonical analysis and owned resume history |
| `ba1202a` | Remove fabricated frontend/chat successes |
| `d6d5101` | Structured profiles and account cache isolation |
| `ac38ea1` | Exact role taxonomy and weighted matching |
| `db3faf7` | Production configuration, migrations, private storage, upload validation |
| `6506624` | Combined quality gates, types, zero lint warnings |

The approved test corrections retained negative email-only Google login, mocked chat success at the provider boundary, asserted outage 503, replaced create_all alteration with real migration tests, split development/production DB failure expectations, tightened upload statuses with valid-file positives, and exercised the new verifier including real local RSA signatures. No further expectation weakening was required.

Actual correction-commit diff summary: **7 files changed, 923 insertions, 18 deletions**. It includes the previously untracked audit suites and runners, not just edits to old assertions: `frontend/tests/api.test.mjs`, `scripts/run_backend_tests.py`, `scripts/run_browser_audit_backend.py`, `tests/test_ai_validation.py`, `tests/test_backend_audit.py`, `tests/test_career_ai.py`, and `tests/test_config_audit.py`.

Your existing `.gitignore` change, untracked `frontend/.env.example`, and untracked baseline/report files were preserved. One-off transformation scripts from earlier fix commits remain in `scripts/`; they are not runtime components or routine test commands and should not be rerun as setup steps.

## Remaining limitations and required manual checks

1. **Final browser journey is unverified.** Browser automation reported local browser access unavailable. Node tests and HTTP smoke checks cannot establish rendered errors, navigation, Google popup behavior, or same-browser storage behavior end to end.
2. **Google/Gemini live integration is unverified.** Provider-boundary mocks and real local RSA checks are green; they do not prove deployed credentials, quotas, model access, origins, or a real provider round-trip.
3. **Database/storage deployment is blocked by configuration.** Last preflight found DATABASE_URL and DATABASE_MIGRATION_URL did not pass the required format/connectivity checks; neither SELECT 1 succeeded. SUPABASE_SERVICE_ROLE_KEY was unusable and the private bucket was not verified. APP_ENV/DEBUG were not production-ready. Matching Google client IDs and secret length passed; Gemini values were present but not validated.
4. **PostgreSQL RLS gate was not run.** TEST_LOCAL_POSTGRES_URL was absent. The separate command reports NOT RUN and exits nonzero. It requires an empty loopback database named `careerai_test_*`; tests must never target Supabase.
5. **Dependency warnings remain.** Installed libraries emit Starlette/httpx, fitz, and legacy google.generativeai deprecation warnings. Package replacement needs a separately reviewed dependency change. This continuation did not rerun dependency vulnerability scanning, load testing, or deployment-platform checks.
6. **Data-shape limitations remain.** The current profile form represents work experience through a single free-text field serialized as a structured entry; editing a richer multi-entry profile is not proven lossless. This report does not certify every possible legacy data shape or pre-existing database schema.

## Manual deployment and verification steps

### Credentials, Vercel, and Google

Rotate the exposed Google/Gemini credential in its issuing console, revoke the old value, and place the replacement only in local/backend secret settings. Do not paste it into chat. Google sign-in uses an OAuth Web client ID; a generic Google API key does not replace GOOGLE_CLIENT_ID.

For the intended Vercel environment configure backend APP_ENV=production, DEBUG=false, a nondefault SECRET_KEY of at least 32 bytes, DATABASE_URL, GOOGLE_CLIENT_ID, GEMINI_API_KEY, GEMINI_MODEL, explicit CORS_ORIGINS, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY. Set the public build variable VITE_GOOGLE_CLIENT_ID to the matching OAuth client ID. Never expose the database, signing, Gemini, or storage keys through VITE_ variables. Keep DATABASE_MIGRATION_URL in the operator's migration environment. Redeploy after changing environment variables; changes apply to new deployments. [Vercel documentation](https://vercel.com/docs/environment-variables/managing-environment-variables).

In the Google OAuth Web client, authorize the exact frontend origins you use, including local host/port for development and the deployed HTTPS origin. Use the GIS credential callback already implemented by the app. [Google GIS setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

### Supabase migration and storage — operator actions only

Create/verify a private `resumes` bucket. Supply the service-role key only to the backend. Configure the runtime transaction-pooler URL on port 6543 and the migration session/direct connection on 5432 with the required SSL setting. Supabase documents the connection modes and ports in [Connecting to Postgres](https://supabase.com/docs/guides/database/connecting-to-postgres).

Back up and inspect any existing database first. For a genuinely empty database, set DATABASE_MIGRATION_URL privately in the operator shell and run:

```powershell
rtk proxy .\venv\Scripts\python.exe -m alembic upgrade head
```

For an existing database, compare all tables, columns, constraints, and indexes to `0001_baseline`. Only if it matches and the backup/review is complete, stamp `0001_baseline` and upgrade. Do not blindly stamp an unknown schema. Verify the application database role has the intended privileges; table-owner/BYPASSRLS behavior means backend ownership checks remain essential. These Supabase actions were not performed by the agent.

For the separate local-only RLS check, privately set TEST_LOCAL_POSTGRES_URL to an empty disposable loopback `careerai_test_*` database, then run:

```powershell
rtk proxy .\venv\Scripts\python.exe scripts/test_local_postgres_rls.py
```

### Browser acceptance checklist

Start the disposable provider-disabled backend from the repository root and the frontend in another terminal:

```powershell
rtk proxy .\venv\Scripts\python.exe scripts/run_browser_audit_backend.py
```

```powershell
rtk proxy npm --prefix frontend run dev -- --host 127.0.0.1
```

Open the displayed local URL. Register a synthetic account, save a profile, log out/in, and verify persistence. Register a second account and confirm the first profile is absent. Upload valid synthetic PDF/DOCX files and confirm labelled rule-based analyses. Upload corrupt PDF bytes and confirm an error without navigation. Compare empty and populated career profiles. With providers disabled, confirm chat shows unavailable/retry with no assistant bubble. Stop the backend with Ctrl+C when finished.

For real Google/Gemini verification, use a separate development environment with a disposable local database and fresh credentials configured privately; the disposable launcher above intentionally disables providers. Click Google sign-in and verify successful navigation and subject-linked account reuse. Submit a forged Google credential to `/api/auth/google` and expect 401 with no token; unset Google configuration instead produces 503. Send a unique chat prompt, compare the network response to the rendered assistant text, and reload to verify persistence. Upload fixtures again and inspect the response source: a fallback label does not prove Gemini success.

With GOOGLE_CLIENT_ID configured on that separate local backend, the forged-token check is:

```powershell
rtk proxy .\venv\Scripts\python.exe -c "import requests; r=requests.post('http://127.0.0.1:8000/api/auth/google', json={'credential':'forged-token'}, timeout=15); print(r.status_code); assert r.status_code == 401; assert 'access_token' not in r.json()"
```

The optional `scripts/verify_live_local.py` writes synthetic data to port 8000. Run it only after confirming that port belongs to `scripts/run_browser_audit_backend.py`, as done for this report; do not point an application database at that server.

Full acceptance remains open until these browser/provider and PostgreSQL checks are completed.
