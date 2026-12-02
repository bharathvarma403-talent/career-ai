"""Manual migrations never import the runtime database or load local secrets."""
import os
from alembic import context
from sqlalchemy import create_engine
from sqlalchemy.pool import NullPool
url = os.environ.get('DATABASE_MIGRATION_URL')
if not url:
    raise RuntimeError('DATABASE_MIGRATION_URL is required')
if context.is_offline_mode():
    raise RuntimeError('Use online migrations against an explicitly selected database')
try:
    engine = create_engine(url, poolclass=NullPool, hide_parameters=True)
    with engine.connect() as connection:
        context.configure(connection=connection, render_as_batch=connection.dialect.name == 'sqlite')
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()
except Exception:
    raise RuntimeError('Migration failed; check DATABASE_MIGRATION_URL and schema state') from None
