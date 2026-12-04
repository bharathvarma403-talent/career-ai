import logging
import re
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from sqlalchemy.pool import NullPool
from backend.config import DATABASE_URL, BASE_DIR, APP_ENV, validate_startup

logger = logging.getLogger(__name__)


def database_error_reason(error):
    # Driver messages can contain credentials, hostnames, SQL and user input.
    driver = getattr(error, 'orig', error)
    message = str(driver).lower()
    reasons = (
        'password authentication failed', 'tenant or user not found',
        'could not translate host name', 'network is unreachable',
        'connection refused', 'timeout', 'certificate verify failed',
        'too many connections', 'max clients reached', 'permission denied',
    )
    reason = next((item for item in reasons if item in message), 'database operation failed')
    code = getattr(driver, 'pgcode', None)
    if code and re.fullmatch(r'[A-Z0-9]{5}', code):
        return f'{reason} (SQLSTATE {code})'
    return reason


def build_engine():
    validate_startup()
    try:
        url = make_url(DATABASE_URL)
        if url.get_backend_name() == 'sqlite':
            options = {'check_same_thread': False}
        else:
            if url.drivername == 'postgresql':
                url = url.set(drivername='postgresql+psycopg2')
            options = {'connect_timeout': 5}
            if APP_ENV != 'development' and url.query.get('sslmode') not in ('verify-ca', 'verify-full'):
                options['sslmode'] = 'require'
        database = create_engine(url, poolclass=NullPool, connect_args=options, hide_parameters=True)
        if APP_ENV == 'development':
            with database.connect():
                pass
        return database
    except Exception as error:
        if APP_ENV != 'development':
            raise RuntimeError('Cannot configure PostgreSQL. Check DATABASE_URL.') from None
        logger.warning('Using local SQLite after %s', database_error_reason(error))
        return create_engine('sqlite:///' + (BASE_DIR / 'dev.db').as_posix(),
                             connect_args={'check_same_thread': False}, hide_parameters=True)


engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def init_db():
    if APP_ENV == 'development':
        Base.metadata.create_all(bind=engine)
