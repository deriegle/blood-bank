"""Offline fixture coverage for the community discovery CLI."""
import contextlib
import io
import os
import sys
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
import discover


def hit(path="pkg/queue/package.blood", **fields):
    repo = {"id": 17, "full_name": "sample/tools", "private": False, **fields}
    return {"repository": repo, "path": path}


class DiscoveryTest(unittest.TestCase):
    def test_public_results_only(self):
        def fake(query, page):
            self.assertIn("is:public", query)
            items = [hit(), hit(), hit(private=True), hit(private=None),
                     hit(visibility="internal"), hit(full_name="anomalyco/blood"),
                     hit("workspace.blood"), hit("../package.blood"),
                     hit("wrongpackage.blood"), hit(full_name="a/../b")]
            return dict(items=items, total_count=len(items), incomplete_results=False)

        result = discover.discover(fake, pause=lambda seconds: None)
        self.assertTrue(result["review_required"])
        self.assertEqual([x["path"] for x in result["candidates"]],
                         ["pkg/queue/package.blood", "workspace.blood"])
        self.assertTrue(all(x["repo"] == "sample/tools" for x in result["candidates"]))

    def test_search_limits_and_partial_coverage(self):
        calls = []
        waits = []

        def fake(query, page):
            calls.append(page)
            return dict(items=[hit()] * 100, total_count=300, incomplete_results=page == 1)

        result = discover.discover(fake, pages=2, pause=waits.append)
        self.assertEqual(calls, [1, 2, 1, 2])
        self.assertEqual(waits, [7, 7, 7])
        self.assertEqual(len(result["candidates"]), 1)
        self.assertTrue(all(s["incomplete"] and s["truncated"] for s in result["searches"]))

    def test_redirects_fail_without_output_or_secret(self):
        with patch.dict(os.environ, {"GITHUB_TOKEN": "fixture_only"}), \
                patch.object(sys, "argv", ["discover.py"]), \
                patch("http.client.HTTPSConnection") as connection, \
                contextlib.redirect_stdout(io.StringIO()) as out, \
                contextlib.redirect_stderr(io.StringIO()) as err:
            connection.return_value.getresponse.return_value.status = 302
            with self.assertRaises(SystemExit):
                discover.main()
            connection.assert_called_once_with("api.github.com", timeout=30)
            self.assertEqual(out.getvalue(), "")
            self.assertIn("302", err.getvalue())
            self.assertNotIn("fixture_only", err.getvalue())


if __name__ == "__main__":
    unittest.main()
