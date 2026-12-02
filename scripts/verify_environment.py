"""Read-only deployment preflight. Never emit credential values or exceptions."""
import json
import subprocess
from pathlib import Path

import requests
from dotenv import dotenv_values
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    result = subprocess.run(["rtk", "proxy", "git", *args], cwd=ROOT,
                            capture_output=True, text=True, encoding="utf-8", errors="replace")
    return result.returncode, result.stdout


def looks_populated(value):
    value = (value or "").strip().strip('\"\'')
    return bool(value) and not any(marker in value.lower() for marker in
        ("your_", "your-", "placeholder", "replace", "example", "change-this", "<", ">"))


def run():
    backend = dotenv_values(ROOT / "backend" / ".env", interpolate=False)
    frontend = dotenv_values(ROOT / "frontend" / ".env", interpolate=False)
    rows = []

    def row(name, passed, detail):
        rows.append({"variable": name, "status": "PASS" if passed else "FAIL",
                     "blocker": not passed, "check": detail})

    for path in ("backend/.env", "frontend/.env"):
        tracked = bool(git("ls-files", "--", path)[1].strip())
        ignored = git("check-ignore", "--", path)[0] == 0
        row(path, not tracked and ignored, "untracked and gitignored")

    template = dotenv_values(ROOT / "backend" / ".env.example", interpolate=False)
    history = git("log", "--all", "-p", "--", "backend/.env.example")[1]
    historical_gemini = any(
        line.startswith("+GEMINI_API_KEY=") and looks_populated(line.partition("=")[2])
        for line in history.splitlines())
    print(json.dumps({"secret_hygiene": {
        "GEMINI_API_KEY_populated_in_template": looks_populated(template.get("GEMINI_API_KEY")),
        "GEMINI_API_KEY_populated_in_history": historical_gemini,
    }}))

    secret = backend.get("SECRET_KEY") or ""
    row("SECRET_KEY", looks_populated(secret) and len(secret.encode()) >= 32, "nondefault, at least 32 bytes")
    row("APP_ENV", backend.get("APP_ENV") == "production", "production deployment setting")
    row("DEBUG", str(backend.get("DEBUG", "")).lower() == "false", "explicit false")
    for name, expected_port in (("DATABASE_URL", 6543), ("DATABASE_MIGRATION_URL", 5432)):
        value = backend.get(name) or ""
        valid = False
        try:
            url = make_url(value)
            valid = (url.drivername == "postgresql+psycopg2" and url.port == expected_port
                     and bool(url.host and "pooler" in url.host) and url.query.get("sslmode") == "require")
        except Exception:
            pass
        row(name, valid, "PostgreSQL pooler scheme, expected port, sslmode=require")
        connected = False
        engine = None
        try:
            if value and make_url(value).drivername.startswith("postgresql"):
                engine = create_engine(value, poolclass=NullPool, connect_args={"connect_timeout": 5}, echo=False)
                with engine.connect() as connection:
                    connected = connection.execute(text("SELECT 1")).scalar() == 1
        except Exception:
            pass
        finally:
            if engine is not None:
                engine.dispose()
        row(name + " SELECT 1", connected, "read-only connection check")

    row("GOOGLE_CLIENT_ID == VITE_GOOGLE_CLIENT_ID",
        bool(backend.get("GOOGLE_CLIENT_ID")) and backend.get("GOOGLE_CLIENT_ID") == frontend.get("VITE_GOOGLE_CLIENT_ID"),
        "both configured and identical")
    for name in ("GEMINI_API_KEY", "GEMINI_MODEL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"):
        row(name, looks_populated(backend.get(name)), "configured; provider validity not inferred")
    origins = [value.strip() for value in (backend.get("CORS_ORIGINS") or "").split(",") if value.strip()]
    row("CORS_ORIGINS", bool(origins) and "*" not in origins, "explicit non-wildcard origin list")
    private = False
    try:
        base = (backend.get("SUPABASE_URL") or "").rstrip("/")
        key = backend.get("SUPABASE_SERVICE_ROLE_KEY") or ""
        if base.startswith("https://") and key:
            response = requests.get(base + "/storage/v1/bucket/resumes",
                headers={"Authorization": "Bearer " + key, "apikey": key}, timeout=8)
            if response.status_code == 200:
                bucket = response.json()
                private = bucket.get("id") == "resumes" and bucket.get("public") is False
    except Exception:
        pass
    row("SUPABASE private resumes bucket", private, "read-only bucket metadata check")
    print(json.dumps({"environment_checks": rows}, indent=2))
    return 0 if all(row["status"] == "PASS" for row in rows) else 1


if __name__ == "__main__":
    raise SystemExit(run())
