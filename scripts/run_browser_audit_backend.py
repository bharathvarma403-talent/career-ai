"""Start a disposable local backend for manual browser verification.

No local dotenv files, application database, or external AI credentials are used.
Stop with Ctrl+C; the temporary database and uploaded fixtures are removed.
"""
import os
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def main():
    with tempfile.TemporaryDirectory(prefix="careerai-browser-audit-") as directory:
        os.environ.update({
            "PYTHON_DOTENV_DISABLED": "1",
            "APP_ENV": "development",
            "DATABASE_URL": "sqlite:///" + (Path(directory) / "test.db").as_posix(),
            "SECRET_KEY": "browser-audit-only-" + "a" * 48,
            "GEMINI_API_KEY": "",
            "GOOGLE_CLIENT_ID": "",
            "DEBUG": "false",
            "VERCEL": "0",
        })
        import backend.config as config
        config.UPLOAD_DIR = Path(directory) / "uploads"
        config.UPLOAD_DIR.mkdir()
        import uvicorn
        try:
            uvicorn.run("main:app", host="127.0.0.1", port=8000)
        finally:
            from backend.database import engine
            engine.dispose()


if __name__ == "__main__":
    main()
