"""SQLite persistence. Each command commits data and its revision increment together."""

import json
import sqlite3
from contextlib import contextmanager
from datetime import UTC, date, datetime
from pathlib import Path

from . import seed
from .domain import (
    MAX_ROLES,
    SCHEMA,
    STAGES,
    Problem,
    normalized,
    obj,
    profile_data,
    role_data,
    title_key,
    url_key,
)
from .model import rank

DDL = """
CREATE TABLE IF NOT EXISTS workspace (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  profile TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  company TEXT NOT NULL,
  code TEXT NOT NULL,
  link TEXT NOT NULL,
  payload TEXT NOT NULL,
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS link_key ON roles(link) WHERE link <> '';
CREATE UNIQUE INDEX IF NOT EXISTS code_key ON roles(company, code) WHERE code <> '';
CREATE INDEX IF NOT EXISTS label_key ON roles(label);
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  changed TEXT NOT NULL
);
"""


def stamp():
    return datetime.now(UTC).isoformat(timespec="seconds")


@contextmanager
def connection(path: Path, *, write=False):
    db = sqlite3.connect(path, timeout=8, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def initialize(path: Path, demo=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    with connection(path, write=True) as db:
        # Keep schema creation and the first seed atomic, including parallel starts.
        for statement in DDL.split(";"):
            if statement.strip():
                db.execute(statement)
        if db.execute("SELECT 1 FROM workspace").fetchone():
            return
        profile = profile_data(seed.PROFILE if demo else {})
        db.execute("INSERT INTO workspace(id,profile) VALUES(1,?)", (json.dumps(profile),))
        if demo:
            for item in seed.jobs(date.today()):
                _save(db, role_data(item))


def _state(db):
    state = db.execute("SELECT revision,profile FROM workspace").fetchone()
    return state["revision"], json.loads(state["profile"])


def read(path: Path, *, backup=False) -> dict:
    with connection(path) as db:
        revision, profile = _state(db)
        roles = [
            dict(
                json.loads(row["payload"]),
                id=row["id"],
                created=row["created"],
                updated=row["updated"],
                history=[],
            )
            for row in db.execute("SELECT * FROM roles ORDER BY id")
        ]
        lookup = {r["id"]: r for r in roles}
        for row in db.execute("SELECT * FROM history ORDER BY id"):
            lookup[row["role_id"]]["history"].append({"stage": row["stage"], "at": row["changed"]})
    if backup:
        for role in roles:
            del role["id"]
        return {"schema": SCHEMA, "profile": profile, "roles": roles}
    # Archived documents should not move the active ranking.
    for archived in (False, True):
        subset = [r for r in roles if (r["stage"] == "Closed") == archived]
        scores = rank([r["description"] for r in subset], profile["skills"])
        for role, score in zip(subset, scores, strict=False):
            role["match"] = score
    return {"revision": revision, "profile": profile, "roles": roles}


def _save(db, role, ident=None, *, previous=None) -> int:
    old = None
    now = stamp()
    if ident is not None:
        existing = db.execute("SELECT payload,updated FROM roles WHERE id=?", (ident,)).fetchone()
        if existing is None:
            raise Problem("That role no longer exists.", status=404)
        old = json.loads(existing["payload"])
        # Keep later exports restorable even after a clock adjustment or import.
        if _time(existing["updated"]) > _time(now):
            now = existing["updated"]
    label = title_key(role)
    company, code = normalized(role["company"]), normalized(role["code"])
    link = url_key(role["url"])
    # Distinct requisitions for the same title are allowed only with distinct IDs.
    row = db.execute(
        """SELECT id FROM roles WHERE id <> ? AND (
            (link <> '' AND link = ?) OR
            (company = ? AND code <> '' AND code = ?) OR
            (label = ? AND (code = '' OR ? = ''))
        ) ORDER BY id LIMIT 1""",
        (ident or 0, link, company, code, label, code),
    ).fetchone()
    if link and not row:
        # Workspaces from earlier versions may still index tracked posting URLs.
        # Recheck those keys without rewriting existing or conflicting records.
        legacy = db.execute(
            "SELECT id, link FROM roles WHERE id <> ? "
            "AND (instr(lower(link),'gh_src=') OR instr(lower(link),'lever-source='))",
            (ident or 0,),
        )
        row = next((item for item in legacy if url_key(item["link"]) == link), None)
    if row:
        raise Problem(
            "This role is already tracked. Check its URL, company, title and posting ID.",
            status=409,
            duplicate=row["id"],
        )
    values = (label, company, code, link, json.dumps(role, ensure_ascii=False))
    if old is None:
        if db.execute("SELECT COUNT(*) FROM roles").fetchone()[0] >= MAX_ROLES:
            raise Problem(f"This workspace can hold {MAX_ROLES} roles.")
        created, updated = (previous["created"], previous["updated"]) if previous else (now, now)
        ident = db.execute(
            "INSERT INTO roles(label,company,code,link,payload,created,updated) VALUES(?,?,?,?,?,?,?)",
            (*values, created, updated),
        ).lastrowid
    else:
        db.execute(
            "UPDATE roles SET label=?,company=?,code=?,link=?,payload=?,updated=? WHERE id=?",
            (*values, now, ident),
        )
    if previous:
        events = [(ident, evt["stage"], evt["at"]) for evt in previous["history"]]
    elif not old or old["stage"] != role["stage"]:
        events = [(ident, role["stage"], now)]
    else:
        events = []
    db.executemany("INSERT INTO history(role_id,stage,changed) VALUES(?,?,?)", events)
    return ident


def _time(value):
    try:
        if not isinstance(value, str) or len(value) > 40:
            raise ValueError
        when = datetime.fromisoformat(value)
        if when.tzinfo is None:
            raise ValueError
        return when.astimezone(UTC)
    except (ValueError, OverflowError):
        raise Problem("Invalid backup timestamp.") from None


def _restore(db, backup):
    """Restore only an empty workspace. One rejected row rolls back the full import."""
    if obj(backup).get("schema") != SCHEMA:
        raise Problem("Choose a Shortlist Lab v1 backup.")
    if db.execute("SELECT 1 FROM roles LIMIT 1").fetchone() or _state(db)[1] != profile_data({}):
        raise Problem("Restore needs an empty workspace with a blank profile. Existing data was kept.")
    roles = backup.get("roles")
    if not isinstance(roles, list) or len(roles) > MAX_ROLES:
        raise Problem("Check the number of roles in the backup.")
    _update_profile(db, backup.get("profile"))
    for record in roles:
        role = role_data(record)
        logs = record.get("history")
        if not isinstance(logs, list) or not logs or len(logs) > 2000:
            raise Problem("Invalid or missing stage history.")
        created, updated = _time(record.get("created")), _time(record.get("updated"))
        last_change = created
        history = []
        for entry in logs:
            if obj(entry).get("stage") not in STAGES:
                raise Problem("Invalid stage history.")
            changed = _time(entry.get("at"))
            if not last_change <= changed <= updated:
                raise Problem("Backup stage history is out of chronological order.")
            history.append({"stage": entry["stage"], "at": changed.isoformat()})
            last_change = changed
        if history[-1]["stage"] != role["stage"]:
            raise Problem("Backup history and current stage disagree.")
        previous = {
            "created": created.isoformat(),
            "updated": updated.isoformat(),
            "history": history,
        }
        _save(db, role, previous=previous)


def _update_profile(db, input_data):
    db.execute("UPDATE workspace SET profile=?", (json.dumps(profile_data(input_data)),))


def command(path: Path, body) -> dict:
    """A client sends the revision it edited. Stale clients cannot silently overwrite."""
    body = obj(body)
    with connection(path, write=True) as db:
        revision, _ = _state(db)
        if type(body.get("revision")) is not int or revision != body["revision"]:
            raise Problem("Another tab saved changes. Reload this page before editing again.", status=409)
        action, ident = body.get("action"), body.get("id")
        if ident is not None and (type(ident) is not int or not 0 < ident < 2**63):
            raise Problem("Invalid role ID.")
        if action == "save":
            ident = _save(db, role_data(body.get("role")), ident)
        elif action == "profile":
            _update_profile(db, body.get("profile"))
        elif action == "delete" and ident is not None:
            if not db.execute("DELETE FROM roles WHERE id=?", (ident,)).rowcount:
                raise Problem("That role no longer exists.", status=404)
        elif action == "restore":
            _restore(db, body.get("backup"))
        else:
            raise Problem("Unknown action.")
        db.execute("UPDATE workspace SET revision=revision+1")
    return {"id": ident, "revision": revision + 1}
