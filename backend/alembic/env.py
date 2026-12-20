"""Alembic environment configuration for PartBridge.io.

Reads DATABASE_URL from environment (or falls back to local SQLite partbridge.db).
Never embeds credentials in alembic.ini.
"""

from __future__ import annotations

import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

import config as pb_config  # noqa: F401 - loads .env safely

alembic_cfg = context.config
if alembic_cfg.config_file_name is not None:
    fileConfig(alembic_cfg.config_file_name)


def get_database_url() -> str:
    url = os.environ.get("DATABASE_URL", "").strip()
    if url:
        return url
    db_path = os.environ.get("PARTBRIDGE_DB", os.path.join(os.path.dirname(__file__), "..", "partbridge.db"))
    return f"sqlite:///{os.path.abspath(db_path)}"


def run_migrations_offline() -> None:
    context.configure(url=get_database_url(), literal_binds=True, dialect_opts={"paramstyle": "named"})
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    section = alembic_cfg.get_section(alembic_cfg.config_ini_section, {})
    section["sqlalchemy.url"] = get_database_url()
    connectable = engine_from_config(section, prefix="sqlalchemy.", poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
