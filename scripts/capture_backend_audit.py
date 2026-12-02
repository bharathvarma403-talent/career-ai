"""Capture isolated test output without echoing synthetic auth tokens."""
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
result = subprocess.run([sys.executable, str(root / "scripts/run_backend_tests.py"), *sys.argv[1:]],
                        cwd=root, capture_output=True, text=True, errors="replace")
output = result.stdout + result.stderr
output = re.sub(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", "[REDACTED TEST JWT]", output)
destination = root / "reports" / "backend-current.log"
destination.parent.mkdir(exist_ok=True)
destination.write_text(output, encoding="utf-8")
names = set()
for line in output.splitlines():
    if line.startswith(("FAIL: test_", "ERROR: test_")):
        names.add(line.split(" (", 1)[0])
    if line.startswith(("Ran ", "FAILED (", "OK", "ℹ", "Found ", "> ", "✓ built")):
        print(line)
print("Unique failing/erroring test methods:", len(names))
print("\n".join(sorted(names)))
raise SystemExit(result.returncode)
