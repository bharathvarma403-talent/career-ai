"""Explicit Postgres-only integration gate. Never accepts remote hosts or existing schemas."""
import os
from pathlib import Path
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from alembic import command
from alembic.config import Config

def main():
    url = os.getenv('TEST_LOCAL_POSTGRES_URL', '')
    if not url:
        print('NOT RUN: TEST_LOCAL_POSTGRES_URL is required (disposable local database only)')
        return 2
    parsed = make_url(url)
    if parsed.host not in ('localhost', '127.0.0.1', '::1') or not (parsed.database or '').startswith('careerai_test_'):
        raise RuntimeError('Only a loopback careerai_test_ database is allowed')
    engine = create_engine(url, hide_parameters=True)
    if inspect(engine).get_table_names():
        raise RuntimeError('Database is not empty; refusing to run')
    os.environ['DATABASE_MIGRATION_URL'] = url
    root = Path(__file__).resolve().parents[1]
    cfg = Config(str(root / 'alembic.ini'))
    cfg.set_main_option('script_location', str(root / 'migrations'))
    try:
        command.upgrade(cfg, 'head')
        with engine.connect() as conn:
            rows = conn.execute(text("SELECT relname, relrowsecurity FROM pg_class JOIN pg_namespace ON pg_namespace.oid=pg_class.relnamespace WHERE nspname='public' AND relkind='r' AND relname <> 'alembic_version'" )).all()
            assert len(rows) == 11 and all(row[1] for row in rows)
            assert conn.execute(text("SELECT count(*) FROM pg_policies WHERE schemaname='public'")).scalar() == 0
        command.downgrade(cfg, 'base')
        assert inspect(engine).get_table_names() == ['alembic_version']
        print('PASS: local PostgreSQL upgrade, RLS, no policies, downgrade')
    finally:
        engine.dispose()
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
