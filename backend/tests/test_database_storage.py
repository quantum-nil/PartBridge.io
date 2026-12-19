"""Database adapter and local initialization checks using a temporary database."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import database


def test_sqlite_initialization_and_attachment_storage(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_URL", "")
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "partbridge.db")
    database.init_db()
    database.init_db()
    with database.db_session() as conn:
        conn.execute(
            "INSERT INTO attachments (id, entity_type, entity_id, original_filename, stored_filename, content_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            ("test", "test", "test", "sample.txt", "sample.txt", "text/plain", 4, "now"),
        )
        conn.execute("INSERT INTO attachment_contents (attachment_id, content) VALUES (?, ?)", ("test", b"demo"))
    with database.db_session() as conn:
        assert conn.execute("SELECT content FROM attachment_contents WHERE attachment_id = ?", ("test",)).fetchone()["content"] == b"demo"


def test_postgres_adapter_translates_parameters():
    class RecordingConnection:
        def execute(self, sql, params):
            return sql, params

    conn = database.PostgresConnection(RecordingConnection())
    assert conn.execute("SELECT ? WHERE 'abc' LIKE 'a%'", (1,)) == (
        "SELECT %s WHERE 'abc' LIKE 'a%%'", (1,)
    )
