# Security policy

Blood Bank accepts security reports for [blood-bank.org](https://blood-bank.org), the public API, the agent skill, and the code and workflows on `main`. Fixes target `main` and the current deployment.

## Report a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/deriegle/blood-bank/security/advisories/new) when available. If the form is unavailable, [open an issue](https://github.com/deriegle/blood-bank/issues/new) asking @deriegle for a private reporting channel. Keep all vulnerability details private.

Include the affected URL or commit, the impact, and minimal steps to reproduce with synthetic data. Redact credentials, personal information, and project submissions. If you exposed a credential you control, revoke or rotate it promptly.

Use a local copy for testing. Please avoid accessing other people's data, disrupting production, or triggering paid infrastructure. If you encounter private data, stop and report the exposure without copying the data.

## Package reports

Report vulnerabilities in a listed package to its upstream maintainer privately. Please also contact Blood Bank if a listing misdirects users, exposes private data, or shows incorrect compatibility evidence.

A passing check means a specific package revision passed the reported compiler check. It does not establish runtime safety. Review source, dependencies, and requested capabilities before installing a package.
