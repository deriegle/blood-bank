# Daytona compatibility pilot

This manual pilot checks the official CSV package from Blood v0.0.28 with the Linux x86-64 compiler from that release. The compiler must reject a missing type and accept `csv.Options` in a fresh workspace with no external dependencies. No package tests, binaries, examples or installation scripts run. A pass covers this import only. Third-party inputs are out of scope.

## Review without spending

Use Blood 0.0.28, Bash, jq, shasum and curl. Run from the repository root.

```sh
checks/daytona/run.sh plan
bash tests/daytona.sh
```

CI runs only offline tests with temporary records. No Daytona credential belongs in CI. The tests check cache separation, key changes, invalidation, locking, interrupted attempts, firewall rules and launcher arguments.

## Run one check

```sh
checks/daytona/run.sh live
```

A hit needs no credential. A miss creates at most one billable VM. First use a dedicated Daytona v2 project with no attached secrets or volumes and a disposable project key with sandbox read, write and delete permissions. Store the bare key on one line in `~/.config/blood-bank/daytona.key`, owned by your user with mode 600. Keep automatic top-ups off. Revoke the key after testing.

The request reserves one core and 2 GiB of memory with 10 GiB of ephemeral disk. It asks Daytona to delete after 300 seconds or 120 idle seconds. The client requests deletion on exit and verifies it. These are runtime limits, not a billing guarantee. There is no scheduler, automatic retry, image registration or running pool. The pilot uploads a checksum-pinned SDK to the default Linux guest on each miss. Upload time counts toward the limit. A prebuilt compiler image could reduce this cost for a larger rollout.

Only one local checkout should run paid checks. The lock and pending marker protect that checkout, not multiple machines. After an error inspect Daytona for active VMs before moving `.wrangler/daytona/pending` aside to permit another attempt. If interrupted by a hard kill, check for a live process before removing a stale lock directory. Treat interrupted work files as private as they can contain a temporary sandbox token. Never upload the working directory.

## Cache and invalidation

Blood hashes the typed target including the repository and path in the probe contract, version, commit, archive checksum, compiler version and checksum, platform and test contract. Keep the contract stable across operational changes. Bump it when the test meaning or dependency closure changes. Successful Daytona checks write one atomic JSON file under `checks/daytona/results/`. Commit reviewed records so future checkouts reuse them. No TTL. Missing, damaged or ambiguous evidence never becomes a pass. Damaged records stop the run.

These commands only invalidate entries. Filters combine with AND. The next explicit live run can incur a charge.

```sh
checks/daytona/run.sh invalidate daytona --package csv --compiler 0.0.28 --version v0.0.28
checks/daytona/run.sh invalidate daytona --package csv
checks/daytona/run.sh invalidate daytona --compiler 0.0.28
```

The runner moves matching JSON to ignored local storage. Review the deletion in Git. Restore the tracked file to undo it. The original 0.0.25 pilot and public evidence in `data/checks.json` stay separate. This pilot never schedules those older checks or publishes the new result to the site.

For the official fixture only, `checks/daytona/run.sh docker-check docker` builds the minimal local image and runs with networking disabled. Its ignored cache is independent. Use `invalidate docker` with the same filters to test eviction without spending.

## Isolation

The host uses curl for authenticated HTTPS. The project key stays on the host. Only the per-sandbox access token goes to the validated regional Toolbox endpoint. Sandbox processes receive a clean environment. The host verifies the SDK and source archives before creation and the guest verifies them again before extraction.

Require the [Daytona network policy](https://www.daytona.com/docs/network-limits) to report the expected revision applied, all egress blocked, no proxy and empty allow lists. Also require an ephemeral VM with no exposed ports. A raw TCP probe had an unexpected result with the provider policy alone during development. Treat that policy as one layer.

For every guest command, a fixed privileged launcher creates a new Linux network namespace and drops to UID/GID 65534 with no supplementary groups, no capabilities and no new privileges before starting Bash. Before uploading files and again inside the final namespace, require only loopback, no Docker socket, failed DNS and direct TCP probes and a working timeout. The compiler has a 100-second timeout. Keep this restricted to reviewed, pinned sources. These controls do not prove arbitrary code safe.
