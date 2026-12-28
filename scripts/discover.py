"""Find public Blood manifests for manual review. No catalog changes."""
import argparse
import http.client
import json
import os
from pathlib import PurePosixPath
import re
import sys
import time
from urllib.parse import urlencode


SEARCHES = {"package.blood": "Package", "workspace.blood": "Workspace"}
PAGE_SIZE = 100


def search(token, query, page):
    """Use one fixed HTTPS host. Never follow redirects or log response bodies."""
    params = urlencode(dict(q=query, per_page=PAGE_SIZE, page=page))
    connection = http.client.HTTPSConnection("api.github.com", timeout=30)
    try:
        connection.request("GET", "/search/code?" + params, headers={
            "User-Agent": "blood-bank-community-discovery",
            "Accept": "application/vnd.github+json",
            "Authorization": "Bearer " + token,
        })
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"GitHub code search returned HTTP {response.status}. "
                               "Check authentication and API quota before retrying.")
        return json.load(response)
    finally:
        connection.close()


def candidate(item, expected):
    repo = item.get("repository", {})
    # Fail closed even when the credential can see private or internal data.
    if repo.get("private") is not False or repo.get("visibility", "public") != "public":
        return None
    name = repo.get("full_name", "")
    identifier = repo.get("id")
    if (type(identifier) is not int or identifier <= 0
            or not re.fullmatch(r"[\w-]+/[\w.-]+", name, flags=re.ASCII)
            or name.split("/")[1] in {".", ".."}
            or name.lower() == "anomalyco/blood"):
        return None
    path = item.get("path", "")
    if (PurePosixPath(path).name != expected or path.startswith("/")
            or any(part in {"", ".", ".."} for part in path.split("/"))
            or "\\" in path or not path.isprintable()):
        return None
    return dict(repository_id=identifier, repo=name, path=path, fork=repo.get("fork"),
                repository_url="https://github.com/" + name)


def discover(fetch, pages=1, pause=time.sleep):
    reports = []
    candidates = {}
    requests = 0
    for filename, keyword in SEARCHES.items():
        query = f"{keyword} filename:{filename} is:public"
        seen = 0
        incomplete = False
        for page in range(1, pages + 1):
            if requests:
                pause(7)  # Stay below GitHub's ten code searches per minute.
            result = fetch(query, page)
            requests += 1
            seen += len(result["items"])
            incomplete |= result["incomplete_results"]
            for item in result["items"]:
                hit = candidate(item, filename)
                if hit:
                    candidates[hit["repository_id"], hit["path"]] = hit
            if len(result["items"]) < PAGE_SIZE or seen >= result["total_count"]:
                break
        reports.append(dict(query=query, pages=page, incomplete=incomplete,
                            truncated=seen < result["total_count"]))
    ordered = sorted(candidates.values(), key=lambda hit: (hit["repo"].lower(), hit["path"]))
    return dict(review_required=True, searches=reports, candidates=ordered)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pages", type=int, default=1, choices=range(1, 11),
                        help="Maximum pages per search (100 results per page)")
    args = parser.parse_args()
    token = os.environ.get("GITHUB_TOKEN", "")
    if not re.fullmatch(r"[\w.-]+", token, flags=re.ASCII):
        parser.error("Set GITHUB_TOKEN to a GitHub token with public read access.")
    try:
        result = discover(lambda query, page: search(token, query, page), args.pages)
    except RuntimeError as error:
        parser.exit(1, str(error) + "\n")
    except (OSError, http.client.HTTPException, KeyError, TypeError, ValueError, AttributeError):
        parser.exit(1, "GitHub search failed or returned an unexpected response.\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
