import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from sqlalchemy.pool import NullPool
from backend.config import DATABASE_URL, BASE_DIR, APP_ENV, validate_startup

logger = logging.getLogger(__name__)
effective_db_url = DATABASE_URL.replace('postgresql://', 'postgresql+psycopg2://', 1)
try:
    validate_startup()
    engine = create_engine(effective_db_url, poolclass=NullPool,
        connect_args={'check_same_thread': False} if effective_db_url.startswith('sqlite:') else {'connect_timeout': 5},
        echo=False, hide_parameters=True)
    with engine.connect():
        pass
except Exception:
    if APP_ENV != 'development':
        raise RuntimeError('Database startup failed; check DATABASE_URL and required configuration') from None
    logger.warning('Database connection failed; using development SQLite fallback')
    engine = create_engine('sqlite:///' + (BASE_DIR / 'dev.db').as_posix(),
                           connect_args={'check_same_thread': False}, echo=False, hide_parameters=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def init_db():
    if APP_ENV == 'development':
        Base.metadata.create_all(bind=engine)
