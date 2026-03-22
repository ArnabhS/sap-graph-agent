import json
import logging
import sqlite3
from pathlib import Path

from app.core.settings import settings

logger = logging.getLogger(__name__)

FOLDER_TO_TABLE = {
    "journal_entry_items_accounts_receivable": "journal_entry_items",
    "payments_accounts_receivable": "payments",
}


def _infer_sql_type(value) -> str:
    if value is None:
        return "TEXT"
    if isinstance(value, bool):
        return "INTEGER"
    if isinstance(value, int):
        return "INTEGER"
    if isinstance(value, float):
        return "REAL"
    return "TEXT"


def _serialize_value(value):
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    if isinstance(value, bool):
        return int(value)
    return value


def _load_entity(conn: sqlite3.Connection, entity_dir: Path, table_name: str):
    jsonl_files = sorted(entity_dir.glob("*.jsonl"))
    if not jsonl_files:
        logger.warning("No JSONL files in %s, skipping", entity_dir.name)
        return

    first_record = None
    for jf in jsonl_files:
        with open(jf) as f:
            line = f.readline().strip()
            if line:
                first_record = json.loads(line)
                break

    if not first_record:
        logger.warning("Empty JSONL data in %s, skipping", entity_dir.name)
        return

    columns = list(first_record.keys())
    col_defs = ", ".join(
        f'"{col}" {_infer_sql_type(first_record[col])}' for col in columns
    )
    conn.execute(f'CREATE TABLE IF NOT EXISTS "{table_name}" ({col_defs})')

    placeholders = ", ".join("?" for _ in columns)
    insert_sql = f'INSERT INTO "{table_name}" ({", ".join(columns)}) VALUES ({placeholders})'

    batch = []
    for jf in jsonl_files:
        with open(jf) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                record = json.loads(line)
                row = tuple(_serialize_value(record.get(col)) for col in columns)
                batch.append(row)
                if len(batch) >= 1000:
                    conn.executemany(insert_sql, batch)
                    batch.clear()

    if batch:
        conn.executemany(insert_sql, batch)

    conn.commit()
    logger.info("Loaded %s → table '%s'", entity_dir.name, table_name)


def ingest_all(conn: sqlite3.Connection):
    data_dir = Path(settings.data_dir)
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Data directory not found: {data_dir}")

    # Skip ingestion if database already has tables (prevents duplication on restart)
    cur = conn.execute("SELECT count(*) FROM sqlite_master WHERE type='table'")
    if cur.fetchone()[0] > 0:
        logger.info("Database already populated, skipping ingestion")
        return

    for entity_dir in sorted(data_dir.iterdir()):
        if not entity_dir.is_dir():
            continue
        table_name = FOLDER_TO_TABLE.get(entity_dir.name, entity_dir.name)
        _load_entity(conn, entity_dir, table_name)

    logger.info("Ingestion complete")
