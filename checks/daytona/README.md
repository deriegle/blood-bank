# Daytona compatibility pilot

The runner pairs each official release with its matching Linux x86-64 compiler. A pass covers offline type checking only. The guest never runs package tests, binaries, examples or installation scripts.

## Library verification

From the repository root, use `checks/daytona/run.sh verify-libraries --plan` for an offline plan after fetching locked dependencies in the root and in `checks/daytona`. Requires the pinned Blood toolchain and Node 22+ for the catalog audit on macOS or Linux. It checks the merged library classifications and cache keys. An excluded, stale or ineligible allowlisted target stops the batch because other packages may depend on it. Review the allowlist and pinned probes before retrying.

The [planning workflow](../../.github/workflows/verification-plan.yml) runs manually. Setting the repository variable `BANK_VERIFICATION_PLAN=true` also enables it on main input changes and daily at 09:43 UTC. It does not receive Daytona credentials. No hosted job provisions VMs.

**Billable execution is opt-in.** Use a dedicated trusted clone on current main with the [local credential](#run-only-csv), Git push access and an authenticated GitHub CLI. After approving the budgets, run `checks/daytona/run.sh verify-libraries --max-vms N --daily-limit D --pr` with integer limits from 1 to 12 and N ≤ D. Omit `--pr` to review locally. This mode can download and pin already-indexed releases, start isolated VMs and create a results branch and PR. It never merges. It verifies official releases from 0.0.25 and reviewed community libraries from 0.0.29. Compiler and dependency failures are cached per input. Review each pin and evidence diff before merging.

For unattended execution on one trusted machine only, an operator can schedule `scripts/verification-tick.sh N D` locally. It fast-forwards that dedicated clone from origin/main, runs on changed inputs and catches up daily. This trusts merged code with the local runner's permissions. Install no timer until the provider and limits are approved. Use a single checkout because the daily UTC ledger and locks live under its private `.wrangler/daytona` directory. Never publish or share that directory.

Each VM attempt consumes a slot before provisioning. Exit 3 indicates an incomplete run. Resume in place after checking the ledger and cleanup. A pending marker stops further attempts. If interrupted, inspect the marker and repository changes before clearing a stale tick lock. Preserve partial cache maps and pins, and publish only after both exports and `./bank verify` succeed. Unchanged results produce no PR. An existing checks/libraries PR pauses publication.

## Update official releases

Start on a clean, current main branch with the local server and indexer built. Install Git, jq and the tools below. Sign in to GitHub CLI and configure push access to origin for PR mode.

```sh
blood build bank.main -o bank
blood build indexer.main -o bank-index
checks/daytona/run.sh update
```

The last command reads the latest 25 GitHub releases from anomalyco/blood, checks the published Linux SDK digests and lists new stable versions and cached work. It makes no Daytona calls. A response with no overlap with pinned releases requires manual review. For a complete update with an explicit spending limit, run

```sh
checks/daytona/run.sh update --max-vms 3 --pr
```

- Blood processes new versions in numeric order. The existing metadata importer checks the Git tag and reads manifests without checking out or running upstream code. The runner binds the catalog commit to the source archive checksum it observes and the GitHub SDK digest. Review these pins in the PR. Upstream GitHub is trusted for initial discovery.
- Official packages ship together in Blood releases. Each revision is checked with its matching compiler. Community release metadata continues through the existing catalog refresh. The release update command checks official packages only.
- A budget of 0 through 12 applies to the entire invocation. One VM runs at a time with one core, 4 GiB and a five-minute lifetime. Only a clean deadline deferral with progress allows continuation. Failures stop the command. A cache hit costs no VM. No scheduled job has the Daytona credential.
- Omit `--pr` to keep edits local. With `--max-vms 0` the runner may import releases and regenerate the report but cannot start a VM. Exit 3 means more checks are needed. Review local edits and use `--resume-pr` in place of `--pr` on the same main checkout to allow previously generated changes. Each invocation gets its own explicit budget.
- Once all pins have complete evidence, Blood updates the report and runs `./bank verify`. PR mode stages only the catalog, release pins, versioned result maps and public report. It creates a branch named from the main commit, pushes without force and opens a review PR. No changes means no branch or PR. Resolve Git or PR errors on the generated branch before running again.
- The same inputs yield the same target keys, order and report. First observation and check timestamps record actual events. Reusing saved results preserves those timestamps.

## Official releases

The default release is 0.0.28. Pass a pinned compiler such as 0.0.25, 0.0.26, 0.0.27 or 0.0.29 to select another release. Both plans are offline and require no credentials.

```sh
checks/daytona/run.sh plan official
checks/daytona/run.sh plan official 0.0.27
```

After reviewing a plan, use `checks/daytona/run.sh live official 0.0.27` for one potentially billable attempt. Recheck the plan before starting another VM. Append `--batch-4g` to explicitly request 4 GiB for this attempt, or use `--terminal-4g` for the last terminal check.

The plan checks the local result files before accessing credentials. A fully cached run spends nothing. A live miss uses at most one VM and uploads the SDK and archive once. Use the key and resource limits described below. Each group starts with a fresh home directory and workspace in a new network namespace. A failed group stops the run without labeling individual packages incompatible. Completed groups keep their results. After 175 seconds the runner defers any unstarted group, deletes the VM and returns exit code 3. Review the remaining plan before starting another VM. Inspect the pending marker and confirm deletion before resuming.

The website and planner use [the same catalog](../../data/catalog.json). The planner selects `official: true` entries with the requested release tag. It checks repository, package name, path and exact release commit before building the dependency graph from that revision’s `dependencies` and `test_dependencies`. Test dependencies participate in workspace resolution only. Project popularity, user submissions and untagged observations never grant eligibility. Community checks use their own explicit selection below.

The [release pins](releases.json) and [original 0.0.28 fixture](cache.blood) bind the trusted commit and source and compiler checksums independently of the catalog. Review new releases and their catalog metadata together. Each compiler has its own results map. A stock ephemeral VM is sufficient with the verified SDK and source archives uploaded at runtime.

- CSV on 0.0.28 retains its original import check and cache identity. Its fixture must reject a missing type and accept `csv.Options`.
- Other targets run in groups of up to 20 misses plus their transitive workspace dependencies. The UI family and ui.terminal run in separate groups to limit the size of each workspace. The runner restricts member paths to the pinned archive under `pkg/`. It requires an empty external lock, rejection of an invalid control type and a successful full workspace check after correcting the control. No consumer import, linking or runtime compatibility is implied.
- Results are keyed per target. A cached package can still be required as a dependency of a missing target. Only the missing targets receive new records. The package graph, compiler and SDK come from pinned inputs. A change to the probe semantics requires a new contract.

### Large UI workspace

Exit 137 means the compiler was killed. It does not establish a type error or identify the cause of the kill. The optional command `checks/daytona/run.sh live official --terminal-4g` requests a single 4 GiB VM only when the sole remaining target is `ui.terminal`. Use it only after reviewing the cost and confirming the prior VM was deleted. A full cache still exits without provisioning. All default invocations retain 2 GiB and never escalate automatically.

## Website publication

After every successful `live official` run, including a full cache hit or the larger terminal check, the runner validates every matching record and atomically replaces `data/official-checks.json` under the same writer lock. Every pinned release must be complete. The 19 exact passing 0.0.25 pilot rows remain in `data/checks.json` and count toward coverage. Their original evidence stays separate from Daytona results. Partial runs leave the previous snapshot in place. Keep incomplete maps local until the checks finish. Commit the generated report alongside the reviewed cache records. CI runs `export official` offline and compares its output with the committed file. A missing, stale or damaged record blocks that check. No scheduled Daytona access or credential is needed.

The server reads the report at startup alongside the existing 0.0.25 evidence. It joins checks by official package ID and commit. A successful deployment from main updates search, API discovery and package pages. The production image contains the report without the runner or its cache.

The public lock digest covers the pinned source archive hash, commit, member ID and normalized empty external lock. The harness digest identifies the versioned check contract. The runner retains the SDK hash and full contract in the reviewed cache.

## Review without spending

Use the [pinned Blood toolchain](../../README.md#preview), Bash, shasum, split and curl 8.3 or newer. Run from the repository root.

```sh
(cd checks/daytona && blood pkg fetch && blood test)
(cd checks/daytona && blood test --tag model)
checks/daytona/run.sh plan
```

CI fetches the locked verify dependency, then runs tests with in-memory records and checks the local plan. No Daytona credentials are needed. The application does not include the pilot or its test dependency.

The first model covers all eight combinations of cache presence, plan mode and a pending attempt. The second explores 558 lifecycle states for plans of one through nine groups. It exercises the production transitions for partial creation, a deadline before each group, and failure to confirm deletion. It checks that uploads follow isolation, saving follows both controls, and known VMs reach a deletion attempt. These tests model the control flow. Provider behavior and process termination still require integration testing.

## What runs where

The local launcher builds and starts the Blood executable. Blood handles arguments, locking, cache keys, eviction, acquisition of pinned archives, VM lifecycle, resource checks, firewall verification and interpreting guest outcomes. It invokes curl for HTTPS with the project credential read from its file, and uses shasum and split for large archives.

The guest receives shell commands assembled by Blood for Linux isolation and the offline workspace fixtures. Bash handles resource limits and shell redirection. The guest SDK runs only offline dependency resolution and type checks. Blood 0.0.25 accepts `--offline` for locking and rejects it for `check`. Its checks run inside the same isolated network namespace after verifying an empty lock. Later versions also pass `--offline` to `check`. It does not need Clang or a compiled copy of the orchestrator.

## Run only CSV

```sh
checks/daytona/run.sh live
```

A hit needs no credential. A miss creates at most one billable VM. First use a dedicated Daytona v2 project with no attached secrets or volumes and a disposable project key with sandbox read, write and delete permissions. Store the bare key on one line in `~/.config/blood-bank/daytona.key`, owned by your user with mode 600. Keep automatic top-ups off. Revoke the key after testing.

The default request reserves one core and 2 GiB of memory with 10 GiB of ephemeral disk. It asks Daytona to delete after 300 seconds or 120 idle seconds. The client requests and verifies deletion on success or a handled failure with a known ID. A killed process relies on server-side expiry. These are runtime limits, not a billing guarantee. There is no scheduler, automatic retry, image registration or running pool. The pilot uploads a checksum-pinned SDK to the default Linux guest on each miss. Upload time counts toward the limit. A prebuilt compiler image could reduce this cost for a larger rollout.

Only one local checkout should run paid checks. The lock and pending marker protect that checkout, not multiple machines. After an error inspect Daytona for active VMs before moving `.wrangler/daytona/pending` aside to permit another attempt. The OS releases the file lock on exit. Leave its sentinel file in place. Treat interrupted work files as private as they can contain a temporary sandbox token. Never upload the working directory.

## Cache and invalidation

Blood hashes the typed target including the repository and path in the probe contract, version, commit, archive checksum, compiler version and checksum, platform and test contract. Keep the contract stable across operational changes. Bump it when the test meaning or dependency closure changes. Each compiler version has one JSON map, for example [results/0.0.28.results.json](results/0.0.28.results.json). Keys are target hashes. Values retain the readable target object, backend, status and timestamp. Each completed group updates its map atomically under the runner lock. Sorted hashes and one record per line keep future diffs small. Commit the reviewed map and website export together. No TTL. Missing, damaged or ambiguous evidence never becomes a pass. Damaged records stop the run.

These commands only invalidate entries. Filters combine with AND. The next explicit live run can incur a charge.

```sh
checks/daytona/run.sh invalidate daytona --package csv --compiler 0.0.28 --version v0.0.28
checks/daytona/run.sh invalidate daytona --package csv
checks/daytona/run.sh invalidate daytona --compiler 0.0.28
```

The runner saves matching rows in ignored local storage and atomically rewrites only the affected compiler maps. Each backup holds the most recent eviction for that backend and compiler. Review the removed rows in Git before committing. Restoring the tracked map also reverts other local edits to that map. The original 0.0.25 pilot and public evidence in `data/checks.json` stay separate. The runner leaves those older checks unchanged.

For the CSV fixture only, `checks/daytona/run.sh docker-check docker` builds the minimal local image and runs with networking disabled. Its ignored cache is independent. Use `invalidate docker` with the same filters to test eviction without spending.

## Isolation

The Blood host uses curl for authenticated HTTPS. The project key stays on the host. Only the per-sandbox access token goes to the validated regional Toolbox endpoint. Sandbox processes receive a clean environment. The host verifies the SDK and source archives before creation and the guest verifies them again before extraction.

Require the [Daytona network policy](https://www.daytona.com/docs/network-limits) to report the expected revision applied, all egress blocked, no proxy and empty allow lists. Also require an ephemeral VM with no exposed ports. A raw TCP probe had an unexpected result with the provider policy alone during development. Treat that policy as one layer.

For every guest command, a fixed privileged launcher creates a new Linux network namespace and drops to UID/GID 65534 with no supplementary groups, no capabilities and no new privileges before starting Bash. Before uploading files and again inside the final namespace, require only loopback, no Docker socket, failed DNS and direct TCP probes and a working timeout. The compiler has a 100-second timeout. Keep this restricted to reviewed, pinned sources. These controls do not prove arbitrary code safe.

## Community pilot

Run `checks/daytona/run.sh plan community` from the repository root to preview reviewed third-party checks offline. For a single package use

```sh
checks/daytona/run.sh live community gh-1511881673-23fe1c9bc122fc43 --max-vms 0
```

A zero budget returns exit 3 on a miss. Changing 0 to 1 authorizes a single billable attempt for that selection. A hit requires no key and regenerates the public report. No CI job starts sandboxes. At [published hourly prices](https://www.daytona.com/pricing) of $0.0706 for Zen 3 and $0.0113 per GiB, five minutes costs about $0.0078 for 2 GiB or $0.0097 for 4 GiB before any other charges. The estimate is static and billing may change.

The website, indexer and verification runner share [data/catalog.json](../../data/catalog.json). The [allowlist](allowlist.json) contains only exact community package IDs. An empty list disables community checks. A missing ID, duplicate ID, official package or missing review stops planning before provisioning. Author names never grant permission.

To enable another package, review its tagged manifest and archive. Put the codeload tarball SHA-256 in the selected catalog revision’s `probe.archive_sha256` and add its package ID to the allowlist. The planner selects the newest revision with a probe. A new release stays unchecked until it has its own reviewed checksum. Refresh and reindex preserve the probe only for the same tag and commit.

This pilot targets Blood 0.0.29 from the release pins. The earlier 0.0.28 results remain in the versioned cache. For a reviewed repository, a single run can check the allowlisted production libraries at one commit. For example, `checks/daytona/run.sh live community R3DIANCE/blood-physics --max-vms 0` reuses existing results. With a budget of one, misses share the SDK upload in one disposable VM. Each check uses a fresh network namespace and workspace. A clean deadline stop returns 3. Repeat the command to resume from the cache. The runner uses 4 GiB for batches needing bundled Blood source and 2 GiB otherwise.

Set `probe.library` to true only after reviewing the package directory, dependencies and production file patterns. The runner supports root or single-directory packages. It resolves runtime dependencies from the pinned SDK release or allowlisted sources under the same owner. A cross-repository reference must match the reviewed Git URL, tag and directory. The guest rewrites these sources to workspace members, adjusts batch paths, omits test-only declarations and uses the selected compiler in place of the upstream toolchain pin. Package caps remain declarations. The runner performs no native build, linking, tests or application execution. Cache identity includes the production dependency graph, archive digests and compiler. A compiler error in the selected library is recorded as `compiler_failed`. If the compiler reports a type error in another staged community library and none in the selected library, the result is `dependency_failed`. Neither result counts as verified. Unattributed errors stop the batch for inspection.

The original simple workspace probe accepts no runtime dependencies, FFI or capabilities. For workspace checks with `test_dependencies: ["verify"]`, the disposable copy points the test dependency at the matching official source because `.Blood` needs a Git mirror even offline. The check does not verify installation from GitHub.

The host verifies the archive digest without unpacking it. Each invocation uses at most one disposable guest with the same isolation checks as the official runner. The guest restricts extraction to the selected directory, rejects links, checks the offline lock and requires an intentionally invalid workspace to fail before checking the corrected workspace. No package tests or binaries run. The runner caches successful checks and attributable compiler failures on the corrected workspace. Other failures stop the run for inspection without a compatibility verdict.

Review and commit the versioned results map and `data/community-checks.json` together. The site retains older resolution evidence in `previous_checks`. To remove a verdict, use `checks/daytona/run.sh invalidate daytona --package gh-1511881673-23fe1c9bc122fc43 --compiler 0.0.29` and regenerate the public report with `checks/daytona/run.sh export community` into a temporary file before replacing the published file. CI compares the export with the committed report.

### Library checks

For eventemitter v0.3.0, the workspace including tests failed to type-check on 0.0.28 and 0.0.29. The reviewed production batch excludes test and benchmark files. The catalog revision’s `probe.symbol` setting selects a separate library check. In a disposable workspace it confirms those exclusions, moves the excluded files aside, removes test-only manifest entries, and checks a consumer referring to `eventemitter.Stats`. Production source files stay unchanged. A library pass counts for verified search. Package details expose `scope: "library"` and the independent `with_tests_status` when cached. Both checks have distinct cache keys. To repeat the broader check after invalidation, temporarily omit `probe.symbol` from that catalog revision, then restore the library review for publication.
