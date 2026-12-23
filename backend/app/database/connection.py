"""Database configuration shared by the API, tests and migration runner."""

import json
import os
from pathlib import Path

from sqlalchemy import URL, create_engine

ROLES = Path(__file__).resolve().parents[3] / ".local" / "roles.json"


def connect(*, owner=False, test=False):
    variable = "MIGRATION_DATABASE_URL" if owner else "DATABASE_URL"
    target = None if test else os.getenv(variable)
    if not target:
        role = "dl_owner" if owner else "dl_app"
        password = json.loads(ROLES.read_text())[role]
        target = URL.create(
            "postgresql+psycopg",
            username=role,
            password=password,
            host="127.0.0.1",
            port=55432,
            database="devlens_test" if test else "devlens",
        )
    return create_engine(
        target,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": 3},
    )
