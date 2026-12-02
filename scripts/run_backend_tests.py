"""Run tests without loading local secrets or touching application data."""
import os
from pathlib import Path
import sys
import tempfile
import unittest
import subprocess
import shutil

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
        all_gates = '--all' in sys.argv
        patterns = [arg for arg in sys.argv[1:] if arg != '--all']
        pattern = patterns[0] if patterns else "test_*.py"
        suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"), pattern=pattern)
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        if "backend.database" in sys.modules:
            sys.modules["backend.database"].engine.dispose()
        success = result.wasSuccessful()
        if all_gates:
            npm = shutil.which('npm.cmd') or shutil.which('npm')
            if not npm:
                print('FAIL: npm is required for frontend gates')
                return 1
            for command in ([npm, 'run', 'test'], [npm, 'run', 'lint'], [npm, 'run', 'build']):
                completed = subprocess.run(command, cwd=ROOT / 'frontend', shell=False)
                success = completed.returncode == 0 and success
        return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(run())
