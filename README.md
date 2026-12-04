# CareerAI — AI Career Guidance & Resume Intelligence Platform

CareerAI is an AI-powered career development platform that performs deterministic ATS section audits on resumes, maps candidate competencies against high-demand engineering tracks, and provides context-grounded career mentorship.

---

## Key Features

- **ATS Document Diagnostics:** Evaluates PDF and DOCX documents across formatting hygiene, contact completeness, experience depth, and quantified impact metrics.
- **Annotated Document Review & Diff:** Delivers line-by-line before/after bullet rewrites with quantifiable metrics and explanations.
- **Competency Taxonomy & Skill Gap Architecture:** Benchmarks candidate skills against target engineering tracks (*AI / Machine Learning Engineer*, *Senior Full-Stack*, *Cloud Architect*, *DevOps / SRE*, etc.) and provides structured 3-phase learning trajectories.
- **Contextual Mentorship Studio:** Multi-turn conversational career guidance pre-loaded with candidate resume scores, verified skills, and target career goals.
- **Candidate Dossier:** Dynamic profile management with real-time skill chip management.

---

## Tech Stack

### Frontend
- **Framework:** React 19 + TypeScript + Vite
- **Routing:** React Router 7
- **Styling:** Tailwind CSS v4 (with `@tailwindcss/vite` plugin)
- **Icons:** Lucide React

### Backend
- **Framework:** FastAPI
- **Database:** SQLAlchemy ORM (SQLite local fallback + PostgreSQL support)
- **Authentication:** Standard JWT Bearer token authentication via `OAuth2PasswordBearer` and `bcrypt`
- **Document Processing:** PyMuPDF (`fitz`) and `python-docx`
- **AI Engine:** Google Gemini Flash integration with heuristic fallbacks

---

## Getting Started

### 1. Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 2. Backend Setup
```bash
# Activate virtual environment
.\venv\Scripts\activate  # Windows
# or source venv/bin/activate  # Linux/macOS

# Install dependencies (if not already installed)
pip install -r requirements.txt  # or install fastapi uvicorn sqlalchemy pydantic pyjwt bcrypt pymupdf python-docx

# Setup environment variables
cp backend/.env.example backend/.env
# Edit backend/.env with your GEMINI_API_KEY and SECRET_KEY

# Run FastAPI backend server
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
API Documentation will be available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

### 3. Frontend Setup
```bash
# Navigate to frontend
cd frontend

# Install dependencies
npm install

# Run Vite development server
npm run dev
```
Web application will be accessible at [http://localhost:5173/](http://localhost:5173/).

---

## Testing

Run the automated test suite:
```bash
# Run unit & integration tests
python -m unittest tests/test_career_ai.py

# Run live server endpoint tests
python test_server.py
```

---

## License

### Production deployment and verification

Use `APP_ENV=production`, `DEBUG=false`, an explicit `CORS_ORIGINS` list,
and a nondefault `SECRET_KEY` of at least 32 bytes. Configure matching backend
`GOOGLE_CLIENT_ID` and frontend `VITE_GOOGLE_CLIENT_ID`. Never commit local env files.
Rotate any key previously pasted into chat or stored in an example template.

Runtime uses `DATABASE_URL` with SQLAlchemy NullPool. Use the Supabase transaction
pooler (6543), `postgresql+psycopg2`, and `sslmode=require`. Migrations use only
`DATABASE_MIGRATION_URL` (session pooler 5432, SSL required), supplied in the shell.
No production tables are created on startup; failed connections stop startup.

For a new empty database, the operator runs `python -m alembic upgrade head`.
For an existing database, back up and compare its schema with `0001_baseline` first;
do not blindly stamp or run the baseline against existing tables. If it matches,
the operator may stamp the baseline and then upgrade. These steps are manual on
Supabase. Never run the test suite against that database.

Migration `0003_rls` enables RLS on all 11 application tables and adds no policies.
Anonymous/authenticated Data API roles therefore have no row access. The backend
database role must have the required privileges (table owner or BYPASSRLS); the API
still enforces user ownership on each operation. Own bcrypt/JWT auth is retained.
SQLite migration tests cover upgrade/downgrade; run the separate Postgres-only gate
with `python scripts/test_local_postgres_rls.py` and `TEST_LOCAL_POSTGRES_URL` pointing
to an empty, disposable loopback database named `careerai_test_*`. It refuses other
hosts and nonempty databases. RLS is dialect-guarded and cannot be verified on SQLite.

Development resumes use local disk. Production uses the private Supabase `resumes`
bucket via existing `httpx`; no Supabase Auth or additional SDK is used. Set
`SUPABASE_URL` and backend-only `SUPABASE_SERVICE_ROLE_KEY`. Each operation verifies
the bucket is private. Object keys are `{user_id}/{uuid}.{extension}`. Downloads use
`GET /api/resumes/{id}/download`, which checks ownership before fetching bytes.

Manual checkpoint (only after configuring fresh credentials locally):

1. Start an isolated backend with `python scripts/run_browser_audit_backend.py` and
   frontend with `cd frontend` then `npm run dev`. This disables external providers.
2. Register, save a profile, sign out/in, and confirm persistence; register a second
   account and confirm the first account's profile is absent.
3. Upload real synthetic PDF/DOCX files. Expect a labelled rule-based report. Upload
   corrupt PDF bytes; expect an error and no navigation. Open Chat and send a prompt;
   with AI disabled expect an explicit unavailable/retry message and no assistant reply.
4. For real Google/Gemini checks, use a separate development backend with a disposable
   local database and fresh locally configured provider credentials. Allow the frontend
   origin in Google Console. Click Continue with Google; verify dashboard navigation
   and subject-linked account reuse. A verified Gmail or Google Workspace identity can
   open its existing CareerAI profile directly. An external mailbox can link Google
   from the matching signed-in profile. When a mailbox owner claims an unverified
   registration, they can set a new email sign-in password in their profile.
5. Send `POST /api/auth/google` with JSON `{"credential":"forged-token"}` using
   PowerShell `Invoke-WebRequest` and expect 401 without an access token. Missing
   Google configuration instead returns 503.
6. With fresh Gemini configuration, send a unique chat prompt; verify the POST response
   contains the same assistant text rendered by the page and persists on reload.
   Provider outages must return 503. Never share keys, tokens, or request headers.

MIT

