import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from shortlist.domain import Problem
from shortlist.storage import command, initialize, read

POST = {
    "company": "Ripple",
    "title": "Analyst",
    "url": "https://jobs.example/r/4?utm_source=test",
    "description": "SQL",
}


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "dev.sqlite"
        initialize(self.path)

    def save(self, revision=0, **fields):
        return command(self.path, {"action": "save", "role": POST | fields, "revision": revision})

    def test_reject_tracking_variants_and_conflicting_ids(self):
        self.save(code="CB-1")
        for other in (
            {"url": "https://JOBS.example/r/4/", "company": "Other"},
            {"url": "", "title": " ANALYST ", "company": "RIPPLE "},
            {"url": "", "code": "cb-1", "title": "Other"},
        ):
            with self.assertRaises(Problem) as caught:
                self.save(1, **other)
            self.assertEqual(caught.exception.duplicate, 1)
        self.save(1, url="", code="cb-2")
        self.assertEqual(len(read(self.path)["roles"]), 2)

    def test_invalid_salary_date_and_unsafe_link_never_commit(self):
        for fields in (
            {"base_min": 500, "base_max": 400},
            {"variable": -1},
            {"base_min": True},
            {"due": "2026-02-29", "action": "Send"},
            {"due": "2027-01-01"},
            {"url": "javascript:alert(1)"},
            {"url": "https://a:b@example.org"},
            {"url": "https://[x"},
            {"stage": "deleted"},
            {"title": "\u0000"},
        ):
            with self.assertRaises(Problem):
                self.save(**fields)
        self.assertEqual(read(self.path)["revision"], 0)

    def test_atomic_revision_conflict(self):
        def try_save(name):
            try:
                self.save(url="", company=name)
                return "ok"
            except Problem as e:
                return e.status

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(try_save, ["A", "B"]), ["ok", 409])
        self.assertEqual(len(read(self.path)["roles"]), 1)

    def test_history_backup_restore_and_delete(self):
        self.save()
        command(self.path, {"action": "save", "revision": 1, "id": 1, "role": POST | {"stage": "Applied"}})
        data = read(self.path, backup=True)
        self.assertEqual([e["stage"] for e in data["roles"][0]["history"]], ["Saved", "Applied"])
        with self.assertRaises(Problem):
            command(self.path, {"action": "restore", "revision": 2, "backup": data})
        command(self.path, {"action": "delete", "id": 1, "revision": 2})
        command(self.path, {"action": "restore", "revision": 3, "backup": data})
        self.assertEqual(data, read(self.path, backup=True))

    def test_bad_import_rolls_back_profile_and_earlier_rows(self):
        demo = self.path.with_name("demo.sqlite")
        initialize(demo, demo=True)
        backup = read(demo, backup=True)
        backup["roles"][-1]["currency"] = "BAD"
        original = read(self.path)
        with self.assertRaises(Problem):
            command(self.path, {"action": "restore", "revision": 0, "backup": backup})
        self.assertEqual(read(self.path), original)

    def test_archived_jobs_do_not_shift_scores(self):
        self.save(description="SQL and AWS")
        command(self.path, {"action": "profile", "profile": {"skills": ["SQL", "sql"]}, "revision": 1})
        self.save(2, company="Other", url="", stage="Closed")
        view = read(self.path)
        self.assertEqual(view["roles"][0]["match"]["score"], 50)
        self.assertEqual(view["profile"]["skills"], ["SQL"])
