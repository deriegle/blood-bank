"""Offline integration test for Git history, the Blood parser and the guide."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True

from index import collect, descriptions, community


class CatalogTest(unittest.TestCase):
    def test_grouped_descriptions(self):
        docs = descriptions("## Data\n- `sql`, `sql.pg` (early): Pool and `SQL` support")
        self.assertEqual(docs["sql"], docs["sql.pg"])
        self.assertTrue(docs["sql.pg"]["early"])
        self.assertEqual(docs["sql"]["category"], "Data")
        self.assertEqual(docs["sql"]["description"], "Pool and SQL support")

    def test_community_rejects_changed_tag_before_fetch(self):
        entry = dict(repo="vendor/example", repository_id=2, path="lib", name="example",
                     tags={"v1.0.0": "a" * 40})
        snapshot = dict(repo=entry["repo"], id=2, releases=[],
                        tags=[dict(name="v1.0.0", sha="b" * 40)])
        with self.assertRaisesRegex(ValueError, "moved"):
            community(None, entry, snapshot, lambda *args: self.fail("unexpected fetch"))

    def test_history(self):
        with tempfile.TemporaryDirectory() as tmp:
            mirror = Path(tmp) / "repo"
            bank = Path(tmp) / "bank"
            subprocess.run(["blood", "build", "-o", bank], check=True,
                           cwd=Path(__file__).resolve().parents[1])
            subprocess.run(["git", "init", "-q", mirror], check=True)

            def git(*args):
                return subprocess.check_output(
                    ["git", "-C", mirror, "-c", "user.name=Fixture",
                     "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgSign=false",
                     "-c", "core.hooksPath=/dev/null", *args]).decode().strip()

            def save(path, text):
                target = mirror / "pkg" / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(text)

            def revision(tag):
                git("add", "pkg")
                git("commit", "-qm", tag)
                return dict(name=tag, sha=git("rev-parse", "HEAD"))

            save("a/package.blood", 'Package { name: "a", caps: [] }')
            save("a/tests/package.blood", 'Package { name: "tests" }')
            old = revision("v0.0.9")
            save("a/package.blood", 'Package { name: "a", caps: [.Fs] }')
            save("b/package.blood", 'Package { name: "b", deps: [Dep {name: "a"}] }')
            save("README.md", "## Data\n- `a`: First\n- `b`: Second")
            latest = revision("v0.0.10")
            metadata = dict(repo="anomalyco/blood", stars=11, tags=[old, latest],
                            releases=[dict(tag="v0.0.10", prerelease=False, url="example")])
            output = collect(bank, metadata, mirror)
            self.assertEqual([p["id"] for p in output["packages"]], ["a", "b"])
            a, b = output["packages"]
            self.assertEqual([v["tag"] for v in a["versions"]], ["v0.0.10", "v0.0.9"])
            self.assertEqual([v["capabilities"] for v in a["versions"]], [["Fs"], []])
            self.assertEqual([v["release_url"] for v in a["versions"]], ["example", ""])
            self.assertEqual(len(b["versions"]), 1)
            self.assertEqual(b["versions"][0]["dependencies"], ["a"])
            self.assertEqual(b["versions"][0]["sha"], latest["sha"])


if __name__ == "__main__":
    unittest.main()
