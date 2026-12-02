"""Run tests without loading local secrets or touching application data."""
import os
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


def run():
    with tempfile.TemporaryDirectory(prefix="careerai-tests-") as directory:
        os.environ.update({
            "PYTHON_DOTENV_DISABLED": "1",
            "APP_ENV": "development",
            "DATABASE_URL": "sqlite:///" + (Path(directory) / "test.db").as_posix(),
            "DATABASE_MIGRATION_URL": "",
            "SECRET_KEY": "test-only-" + "a" * 48,
            "GOOGLE_CLIENT_ID": "123-test.apps.googleusercontent.com",
            "GEMINI_API_KEY": "",
            "GEMINI_MODEL": "gemini-flash-latest",
            "SUPABASE_URL": "",
            "SUPABASE_SERVICE_ROLE_KEY": "",
            "CORS_ORIGINS": "http://localhost:5173,http://127.0.0.1:5173",
            "DEBUG": "false",
            "VERCEL": "0",
            "UPLOAD_DIR": str(Path(directory) / "uploads"),
        })
        # Compatibility with pre-storage config while each item is introduced.
        import backend.config as config
        config.UPLOAD_DIR = Path(directory) / "uploads"
        config.UPLOAD_DIR.mkdir()
        pattern = sys.argv[1] if len(sys.argv) > 1 else "test_*.py"
        suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"), pattern=pattern)
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        if "backend.database" in sys.modules:
            sys.modules["backend.database"].engine.dispose()
        return 0 if result.wasSuccessful() else 1


if __name__ == "__main__":
    raise SystemExit(run())
