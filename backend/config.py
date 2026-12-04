"""Configuration errors contain names, never secret values."""
import os
import secrets
from pathlib import Path
from dotenv import load_dotenv
BACKEND_DIR = Path(__file__).resolve().parent
BASE_DIR = BACKEND_DIR.parent
IS_VERCEL = os.getenv('VERCEL') == '1' or os.getenv('VERCEL_ENV') in ('production', 'preview')
if not IS_VERCEL:
    load_dotenv(BACKEND_DIR / '.env')
    load_dotenv(BASE_DIR / '.env')
APP_ENV = os.getenv('APP_ENV', 'production' if IS_VERCEL else 'development').strip().lower()
if IS_VERCEL and APP_ENV == 'development':
    APP_ENV = 'production'
if APP_ENV not in ('development', 'staging', 'production'):
    raise ValueError('Invalid APP_ENV')
DEBUG = os.getenv('DEBUG', 'false').lower() == 'true'
SECRET_KEY = os.getenv('SECRET_KEY', '')
if APP_ENV != 'development' and (len(SECRET_KEY.encode()) < 32 or SECRET_KEY == 'change-this-in-production'):
    raise ValueError('SECRET_KEY requires at least 32 nondefault bytes')
if not SECRET_KEY:
    SECRET_KEY = secrets.token_urlsafe(48)
ALGORITHM = 'HS256'
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7
GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID', '').strip()
GEMINI_API_KEY = os.getenv('GEMINI_API_KEY', '')
GEMINI_MODEL = os.getenv('GEMINI_MODEL', 'gemini-flash-latest')
AI_PROVIDER = os.getenv('AI_PROVIDER', 'gemini')
DATABASE_URL = os.getenv('DATABASE_URL') or (f"sqlite:///{(BASE_DIR / 'dev.db').as_posix()}" if APP_ENV == 'development' else '')
DATABASE_MIGRATION_URL = os.getenv('DATABASE_MIGRATION_URL', '')
UPLOAD_DIR = Path(os.getenv('UPLOAD_DIR') or str(BASE_DIR / 'uploads'))
TEMPLATES_DIR = BASE_DIR / 'templates'
STATIC_DIR = BASE_DIR / 'static'
SUPABASE_URL = os.getenv('SUPABASE_URL', '').rstrip('/')
SUPABASE_SERVICE_ROLE_KEY = os.getenv('SUPABASE_SERVICE_ROLE_KEY', '')
CORS_ORIGINS = [x.strip() for x in os.getenv('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173').split(',') if x.strip()]
if any('*' in x or not x.startswith(('https://', 'http://')) for x in CORS_ORIGINS):
    raise ValueError('CORS_ORIGINS requires explicit HTTP origins')
MAX_FILE_SIZE = 10 * 1024 * 1024
ALLOWED_EXTENSIONS = {'pdf', 'docx'}

def validate_startup():
    if APP_ENV != 'development':
        missing = [name for name in ('DATABASE_URL', 'GOOGLE_CLIENT_ID', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY') if not globals()[name]]
        if missing:
            raise RuntimeError('Missing configuration: ' + ', '.join(missing))
        if not DATABASE_URL.startswith(('postgresql://', 'postgresql+psycopg2://')):
            raise RuntimeError('DATABASE_URL must use PostgreSQL outside development')
        if not SUPABASE_URL.startswith('https://'):
            raise RuntimeError('SUPABASE_URL must use HTTPS')
        if DEBUG:
            raise RuntimeError('DEBUG must be false outside development')
