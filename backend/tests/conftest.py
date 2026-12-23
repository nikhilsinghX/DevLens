"""Route tests use only devlens_test, never the application's database."""

import pytest

from app.database import snapshots
from app.database.connection import connect


@pytest.fixture
def test_db(monkeypatch):
    db = connect(test=True)
    assert db.url.database == "devlens_test"
    monkeypatch.setattr(snapshots, "engine", lambda: db)
    try:
        yield db
    finally:
        db.dispose()
