import os
import sys

# Ensure root directory is on sys.path
root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if root_dir not in sys.path:
    sys.path.insert(0, root_dir)

# This entry point runs on Vercel even when system variables are hidden.
os.environ.setdefault("VERCEL", "1")

from main import app

