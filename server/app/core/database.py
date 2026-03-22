import sqlite3
from pathlib import Path

from app.core.settings import settings

_write_conn: sqlite3.Connection | None = None
_db_path: Path = Path(settings.db_path)


def get_write_connection() -> sqlite3.Connection:
    global _write_conn
    if _write_conn is None:
        _write_conn = sqlite3.connect(str(_db_path))
        _write_conn.execute("PRAGMA journal_mode=WAL")
    return _write_conn


def get_read_connection() -> sqlite3.Connection:
    uri = f"file:{_db_path}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def close_connections():
    global _write_conn
    if _write_conn:
        _write_conn.close()
        _write_conn = None
