"""Collect released Git blobs for Blood's scanner and export a static catalog."""
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def descriptions(readme):
    section = ""
    entries = {}
    for line in readme.splitlines():
        if line.startswith("## "):
            section = line[3:]
        if section and line.startswith("- `") and ": " in line:
            names, text = line.split(": ", 1)
            for name in re.findall(r"`([\w.-]+)`", names):
                entries[name] = dict(category=section, early="(early)" in names,
                                     description=text.replace("`", ""))
    return entries


def collect(bank, snapshot, mirror):
    def git(*args, stdin=None):
        return subprocess.check_output(["git", "-C", mirror, *args], input=stdin)

    if snapshot["repo"] != "anomalyco/blood":
        raise ValueError("Unexpected repository")
    tags = sorted((t for t in snapshot["tags"] if re.fullmatch(r"v\d+\.\d+\.\d+", t["name"])),
                  key=lambda t: tuple(map(int, t["name"][1:].split("."))), reverse=True)
    releases = {r["tag"]: r["url"] for r in snapshot["releases"] if not r["prerelease"]}
    trees = {}
    for tag in tags:
        sha = tag["sha"]
        if not re.fullmatch("[a-f0-9]{40}", sha):
            raise ValueError("Unexpected Git revision")
        tree = {}
        for row in git("ls-tree", "-r", sha, "pkg").decode().splitlines():
            meta, path = row.split("\t", 1)
            if path.endswith("/package.blood") and meta.startswith("100644 blob "):
                tree[path.removesuffix("/package.blood")] = meta.split()[2]
        if not tree:
            raise ValueError(f"No manifests at {sha}")
        trees[tag["name"]] = tree

    docs = descriptions(git("show", tags[0]["sha"] + ":pkg/README.md").decode())
    objects = sorted({oid for tree in trees.values() for oid in tree.values()})
    # Batch the missing Git objects into one partial-clone round trip.
    # A complete local mirror can also be used offline.
    objects_in = ("\n".join(objects) + "\n").encode()
    inventory = subprocess.check_output(
        ["git", "-C", mirror, "cat-file", "--batch-check"], input=objects_in,
        env={**os.environ, "GIT_NO_LAZY_FETCH": "1"})
    missing = [row.split()[0] for row in inventory.splitlines() if row.endswith(b" missing")]
    if missing:
        git("fetch", "--quiet", "--no-tags", "--no-write-fetch-head", "--stdin", "origin",
            stdin=b"\n".join(missing) + b"\n")
    sources = [git("cat-file", "blob", oid).decode() for oid in objects]
    with tempfile.TemporaryDirectory() as tmp:
        batch = Path(tmp) / "batch.json"
        batch.write_text(json.dumps(sources))
        parsed = json.loads(subprocess.check_output([bank, "--parse", batch]))
    if len(parsed) != len(objects):
        raise ValueError("Manifest parser returned inconsistent count")
    records = dict(zip(objects, parsed))
    packages = {}
    for tag in tags:
        for path, oid in trees[tag["name"]].items():
            record = records[oid]
            name = record["name"]
            if not name:
                raise ValueError(f"Unnamed manifest at {tag['name']}/{path}")
            # Only ship libraries in the official package guide. Drop examples
            # and test-only workspace members even if they have manifests.
            if name not in docs:
                continue
            if tag == tags[0]:
                if name in packages:
                    raise ValueError(f"Duplicate package {name}")
                packages[name] = dict(id=name, name=name, repo=snapshot["repo"], path=path,
                                      stars=snapshot["stars"], official=True, versions=[], **docs[name])
            if name in packages and packages[name]["path"] == path:
                packages[name]["versions"].append(dict(
                    tag=tag["name"], sha=tag["sha"], release_url=releases.get(tag["name"], ""),
                    **{k: v for k, v in record.items() if k != "name"}))
    if set(docs) != set(packages) or not packages:
        raise ValueError(f"Guide and manifests disagree: {set(docs) ^ set(packages)}")
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return dict(generated_at=now, packages=[packages[k] for k in sorted(packages)])


def fetch_manifest(repo, sha, path):
    url = f"https://raw.githubusercontent.com/{repo}/{sha}/{path}/package.blood"
    return subprocess.check_output(
        ["curl", "-q", "-gfsS", "--max-time", "30", "--max-filesize", "262144", url]
    ).decode()


def community(bank, entry, snapshot, fetch=fetch_manifest):
    """Only index explicitly reviewed paths and immutable revisions."""
    repo, path, name = entry["repo"], entry["path"], entry["name"]
    if snapshot["id"] != entry["repository_id"] or snapshot["repo"] != repo:
        raise ValueError("Community repository identity changed")
    if not all(re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._-]*", part)
               for part in [*repo.split("/"), *path.split("/"), name]):
        raise ValueError("Invalid community package path")
    tags = {tag["name"]: tag["sha"] for tag in snapshot["tags"]}
    releases = {r["tag"]: r["url"] for r in snapshot["releases"] if not r["prerelease"]}
    versions = []
    sources = []
    for tag, sha in entry["tags"].items():
        if not re.fullmatch("[0-9a-f]{40}", sha) or tags.get(tag) != sha:
            raise ValueError(f"Missing or moved community tag {repo}@{tag}")
        versions.append(dict(tag=tag, sha=sha, release_url=releases.get(tag, "")))
        sources.append(fetch(repo, sha, path))
    with tempfile.TemporaryDirectory() as tmp:
        batch = Path(tmp) / "community.json"
        batch.write_text(json.dumps(sources))
        parsed = json.loads(subprocess.check_output([bank, "--parse", batch]))
    if len(parsed) != len(versions) or any(record["name"] != name for record in parsed):
        raise ValueError("Community manifest identity changed")
    for version, record in zip(versions, parsed):
        version.update({k: v for k, v in record.items() if k != "name"})
    versions.sort(key=lambda v: tuple(map(int, v["tag"].removeprefix("v").split("."))), reverse=True)
    return dict(id=name, name=name, repo=repo, path=path, stars=snapshot["stars"],
                official=False, versions=versions, description=entry["description"],
                category=entry["category"])


if __name__ == "__main__":
    catalog = collect(sys.argv[1], json.loads(Path(sys.argv[2]).read_text()), sys.argv[3])
    for entry in json.loads(Path("data/community.json").read_text()):
        snapshot = json.loads(subprocess.check_output([sys.argv[1], entry["repo"]]))
        if any(p["id"].lower() == entry["name"].lower() for p in catalog["packages"]):
            raise ValueError("Duplicate catalog ID")
        catalog["packages"].append(community(sys.argv[1], entry, snapshot))
    output = Path("data/catalog.json")
    output.parent.mkdir(exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, mode="w", delete=False) as tmp:
        tmp.write(json.dumps(catalog, separators=(",", ":")) + "\n")
    os.chmod(tmp.name, 0o644)
    os.replace(tmp.name, output)
    print(f"Wrote {len(catalog['packages'])} packages to {output}")
