# Offline compatibility pilot

See the [Daytona runner](daytona/README.md) for the catalog-driven official package checks and durable cache.

The pilot checks one exported type from each eligible package in a clean workspace. It pins Blood 0.0.25 on Linux x86-64 and uses reviewed source revisions. A pass means this workspace type-checked. It gives no assurance about network installation, other platforms, runtime behavior or safety.

## Reproduce

Use the [pinned Blood toolchain](../README.md#preview) on the host, Bash, Docker with Linux amd64 support, jq 1.6 or newer, curl and shasum. Run from the repository root.

```sh
blood pkg fetch
blood build tools.main -o bank-tools
bash tests/compatibility.sh
checks/plan.sh changed
checks/run.sh prepare
checks/run.sh isolation
checks/run.sh csv negative
checks/run.sh csv
checks/review.sh .wrangler/checks/results/csv.json > .wrangler/checks/candidate.json
diff -u data/checks.json .wrangler/checks/candidate.json
```

The negative control succeeds only when an intentionally missing CSV type fails to compile. The isolation test checks the process identity, read-only SDK, lack of Docker socket, loopback-only networking, Linux capabilities, privilege escalation restrictions and timeout. Review the candidate before replacing the previous report. Redirecting directly into `data/checks.json` would erase the input.

To repeat the pilot locally, warm both immutable archives with a single run of `csv` and `eventemitter` before parallel work. Run only these reviewed fixtures. Use hosted VMs for additional untrusted sources.

```sh
checks/run.sh gh-1511881673-23fe1c9bc122fc43
checks/plan.sh full | jq -r '.[]' | xargs -n 1 -P 2 checks/run.sh
checks/review.sh .wrangler/checks/results/*.json > .wrangler/checks/candidate.json
```

## What gets checked

- The fixture list has 25 entries. Each row names a reviewed package and an exported type. A dash explicitly skips packages that need extra grants or transitive inputs. Branch-only observations without a pinned commit are ineligible and receive no verdict.
- The host validates the package ID, path, repository and commit against the catalog. It stages public, size-limited, digest-verified source archives and a checksum-pinned compiler. Archive bytes enter the container through stdin. A changed archive digest stops the job for review.
- A non-root process extracts the selected directory into empty scratch space. Its original path is important for package-relative source batches. The generated app imports the type via a path dependency with zero grants. The fixture runs `blood pkg lock --offline` and `blood check`. No packages are installed globally. No tests, hooks, binaries or examples run.
- A resolution failure can mean a missing test-only dependency in the isolated workspace. A compiler failure can mean that the fixture selected an unavailable symbol. Neither failure establishes that a library is broken. Report a timeout or infrastructure error separately and treat unavailable evidence as unchecked.
- Blood omits local workspace sources from its package lock. The pilot requires an empty external dependency list. The fixture lock digest covers the repository, SHA, path, archive digest, package name, public symbol and normalized empty external lock. The harness digest covers the Dockerfile, shell runner, [Blood planner and classifier](../tools/compatibility.blood) and in-container probe. Changing any of them schedules previously cached eligible fixtures for a new run. The Docker guest still uses the pinned Blood 0.0.25 compiler. The planner skips identical passes and compiler failures. Resolution failures, timeouts and infrastructure issues can be retried manually. No result carries forward to a different commit.
- Revisit the pins and review each symbol before adopting a new toolchain. Recompute the trusted baseline in a fresh VM after changing a pin. Preserve prior results separately when expanding beyond this one-target pilot.

## Hosted checks

Run the **Package compatibility pilot** workflow manually from protected main. Select `changed` for the incremental queue or `full` for a repeat. Each invocation is bounded to 25 cases, two concurrent hosted Ubuntu VMs and five minutes per case. There is no automatic schedule or daily reset. Avoid overlapping manual batches. Each VM receives a read-only checkout without persisted Git credentials. The restricted container has no host mounts, network, added capabilities or shared cache, a read-only root, 512 MiB of non-executable scratch space, one CPU, 1.5 GiB of memory, 64 processes and a 100-second timeout. See the [Docker runtime controls](https://docs.docker.com/reference/cli/docker/container/run/).

The workflow emits one small JSON artifact per case for three days. No deployment credentials, raw compiler diagnostics or arbitrary archive contents enter the report. Download reviewed result files to a scratch directory and pass them to `checks/review.sh` to validate and merge into a new candidate. The script verifies schema, IDs, pins, status values, sizes and fingerprints. Review the source workflow and run before accepting a result. A valid schema cannot establish the truth of a verdict. Publish through a reviewed data change.
