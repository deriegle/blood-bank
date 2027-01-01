# <img src="web/logo.svg" width="28" alt=""> Blood Bank

Find packages for the [Blood programming language](https://blood-lang.org), see which revisions passed a type check with your compiler, and explore projects people have built with Blood.

**[Search packages](https://blood-bank.org/search)** · [Browse projects](https://blood-bank.org/projects) · [Explore the API](https://blood-bank.org/api/discovery) · [Use the agent skill](skills/blood-bank/SKILL.md)

## Find a package

Try [Redis](https://blood-bank.org/package/redis). Pick a version to see its dependencies, which packages depend on it, the capabilities it requests, and the exact source manifest. The install instructions follow the selected version.

Use **Verified for** in [search](https://blood-bank.org/search?verifiedFor=0.0.29) to find revisions checked with your Blood compiler. The newest passing revision can be older than the latest release.

> **What does a passing check mean?** The listed revision passed an offline type check in a Linux x86-64 sandbox. Check the package page for the scope, which may cover only the library. Runtime behavior and safety remain untested. Review the source and requested capabilities before installing.

Looking for inspiration? [Spin the centrifuge](https://blood-bank.org/) to draw a random package.

## Preview

Use the [Blood release](https://github.com/anomalyco/blood/releases) pinned in [workspace.blood](workspace.blood) and its native build tools. On macOS and Linux arm64, use Apple Clang 17+ or upstream Clang 18+. The repository includes a catalog snapshot, so you can run the site without GitHub credentials, Cloudflare, Docker, or a sandbox account.

```sh
git clone https://github.com/deriegle/blood-bank.git
cd blood-bank
blood toolchain install "$(awk -F'"' '/toolchain:/ {print $2}' workspace.blood)"
blood pkg fetch
blood build bank.main -o bank
./bank verify
./bank serve
```

Open [localhost on port 4173](http://127.0.0.1:4173/) and press `/` to search. Use `./bank serve 8080` to change the port. Restart the server after editing assets or data. Rebuild it after editing Blood code.

## API

The website and API share the same catalog snapshot. Try this query against the local preview to find Redis packages verified for Blood 0.0.29.

```sh
curl -fsS 'http://127.0.0.1:4173/api/v1/search?q=redis&verifiedFor=0.0.29'
```

Use the returned `id` and `verified_tag` to [inspect that revision](https://blood-bank.org/api/v1/packages/redis.json?version=v0.0.29). Package names can repeat. [API discovery](https://blood-bank.org/api/discovery) lists supported compilers, filters, and limits. The [API guide](DEVELOPMENT.md#api) covers pagination and revision history.

## How it works

Blood renders the website and serves searches from local files. A separate indexer reads manifests from GitHub without executing package code. Tagged releases take precedence over default-branch observations for the same repository and package path.

| If you want to… | Start here |
| --- | --- |
| Change a page or component | [Website guide](DEVELOPMENT.md#website) and [shared components](components.blood) |
| Understand how packages get listed | [Catalog review](CATALOG_REVIEW.md) and [incremental indexing](CENSUS.md) |
| Explore compatibility checks | [Verification runner](checks/daytona/README.md) and [package allowlist](checks/daytona/allowlist.json) |
| Test a project submission locally | [Cloudflare guide](cloudflare/README.md#local-project-submissions) |

## Contributing

[Open an issue](https://github.com/deriegle/blood-bank/issues/new) to report a bug, flag an incorrect listing, or propose a change. For a catalog issue, include the package URL, revision, and what you expected to see. Pull requests are currently limited to collaborators.

To suggest a project for the showcase, use **Suggest a project** on the [Projects page](https://blood-bank.org/projects). The standalone local preview validates submissions and discards them.

Run `blood test` from the repository root. To explore how Blood checks search filters, interrupted refreshes, and publication recovery, run `blood test --tag model`. The [development guide](DEVELOPMENT.md#verification) covers the models, browser tests, and CI.

Report vulnerabilities privately using the [security policy](SECURITY.md). Keep sensitive details out of public issues.

## License

Blood Bank’s original code and documentation use the [MIT License](LICENSE). [Inter](web/inter-license.txt), [htmx](web/vendor/htmx-license.txt), [Three.js](web/vendor/three/LICENSE.txt), and listed packages and projects retain their respective licenses.
