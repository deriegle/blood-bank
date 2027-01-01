# Cloudflare preview and releases

The request path is browser → Wrangler on 127.0.0.1:8787 → Worker → named container → Blood on port 8080. Only the container command binds all interfaces. Keep that command inside Docker. The normal `./bank serve` preview still uses loopback on port 4173.

## Try it locally

Use the [pinned Blood toolchain](../README.md#preview), curl, Node 24, Docker with Buildx, and Linux AMD64 support. On Apple silicon, enable AMD64 emulation in your Docker engine. From the repository root run these commands.

```sh
blood pkg fetch
blood build tools.main -o bank-tools
npm ci --ignore-scripts
npx playwright install chromium
npm run check:cloudflare
npm run dev:cloudflare
```

Open [the preview](http://127.0.0.1:8787/). In a second terminal run `npm run test:cloudflare`. Stop Wrangler with Ctrl+C. Restart it after changing files inside the image. The first build downloads Ubuntu packages, the verified Linux Blood SDK and the dependencies pinned in package.lock. Docker caches those layers for subsequent builds.

If the Docker socket is outside the default location, export `DOCKER_HOST` before running Wrangler. On the original development Mac, `source .wrangler/local-env.sh` selects the existing Colima github-actions profile and project-local Buildx plugin for that shell. This optional file is local to that Mac.

The dry run builds the container and bundles the Worker. The browser tests exercise the running local stack. Neither requires Cloudflare sign-in. Local tests cannot verify Cloudflare account permissions, registry uploads, public TLS, edge latency, billing or real rollout behavior.

## What ships

The Docker build copies an allowlist of inputs. The runtime runs as an unprivileged user and reads the committed catalog, census and endpoint metadata. A new snapshot requires another image build. The separate catalog workflow does not publish changes. The standalone server and default local Wrangler configuration validate and discard suggestions. The production workflow requires the submission bindings below. The application does not log their contents.

The Worker routes every request for a given Worker version to the same named Durable Object. It starts a lite container with outbound Internet access disabled and sets a five-minute inactivity timeout. Each release requests a fresh container for its snapshot. Old and new versions may briefly overlap. Expect startup latency after idle time. These settings are not a spending cap. The Worker and container ship together.

### Release verification

The Blood CLI writes the checked-out commit SHA to `web/release.txt` before Wrangler builds the image. The Blood server exposes it at [the release check](https://blood-bank.org/__release) through the same Durable Object as the site. The Worker adds its expected SHA and version ID as `X-Bank-Commit` and `X-Bank-Version` headers. Run `curl -i https://blood-bank.org/__release` to compare the image SHA in the body with the Worker header. The response is uncached.

After three consecutive mismatches from the same Worker version expecting the current commit, CI runs Wrangler deploy once more. Both uploads use the same commit, so CI ignores responses from the first version during the retry. If a replacement version never appears, the check times out. It leaves D1 migrations alone. A persistent mismatch fails the job. Old Worker versions, network errors and failed uploads cannot trigger redeployment. The existing public smoke checks still verify the actual catalog and pages after the release check passes. A failed check does not roll back traffic.

## Blood deployment tools

The standalone [Blood package](package.blood) in this directory builds a CLI for CI. It stays out of the website image. Run its tests from the repository root with `(cd cloudflare && blood test --offline)`. The tests use simulated Cloudflare API responses and read the checked-in Wrangler configuration.

Build with `(cd cloudflare && blood build edge.main --offline -o ../bank-cloudflare)`. Run these commands from the repository root.

- `./bank-cloudflare stamp` verifies that `GITHUB_SHA` matches the checkout and writes the image fingerprint for local CI integration checks.
- `./bank-cloudflare deploy` stamps the image, runs Wrangler against the generated production configuration and verifies the release with curl. A 404 from the expected Worker counts as a missing fingerprint for images built before this endpoint existed.
- `./bank-cloudflare release` reads `PROJECTS_DATABASE_ID` and `TURNSTILE_SITE_KEY`, removes local configuration and writes `wrangler.release.json`. This command does not deploy.
- `./bank-cloudflare check-access` uses `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` for read-only API requests. Blood invokes curl 8.3+ for HTTPS with the token imported from the environment. Only fixed diagnostics and bounded numeric codes reach the log.

The Worker still uses JavaScript for Cloudflare bindings, container startup, Turnstile and outbound webhook requests. The Blood origin validates submissions and prepares the notification. Neither the website nor its container needs deployment credentials.

## Routine deployment token

The [Wrangler config](../wrangler.jsonc) targets the existing `blood-bank` Worker. Cloudflare keeps its existing `blood-bank.org` custom domain and TLS certificate. Keep routes out of this config so routine releases do not write domain settings. Public workers.dev and version URLs stay disabled.

1. Create a replacement [Cloudflare API token](https://dash.cloudflare.com/profile/api-tokens) using **Start from scratch**. Grant [Workers Editor](https://developers.cloudflare.com/workers/authorization/workers/) for the individual Worker `blood-bank` and [Containers Write](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) (also called Edit) only in the hosting account. The Containers grant covers the account. Omit zone, DNS, user and Workers Admin permissions.
2. Use a [GitHub production environment](https://github.com/deriegle/blood-bank/settings/environments) restricted to main. Update only `CLOUDFLARE_API_TOKEN`, keeping `CLOUDFLARE_ACCOUNT_ID` unchanged. Remove any redundant repository-level token after migration.
3. Keep the original token available until the replacement passes a full deployment from the current main branch. Revoke it in Cloudflare immediately after verification. Avoid rerunning an older workflow that still manages the custom domain.
4. To diagnose account access, open [CI](https://github.com/deriegle/blood-bank/actions/workflows/ci.yml) on main and select **Check Cloudflare access only**. This runs a read-only Containers account check, skips deployment even if both boxes are checked, and never prints API bodies. It does not verify write permissions.
5. To deploy, open [CI](https://github.com/deriegle/blood-bank/actions/workflows/ci.yml), select **Run workflow** on **main**, check **Deploy to blood-bank.org**, and run. The default unchecked option only runs tests. Both checks must pass before deployment.
6. The final step checks the homepage, discovery, search, skill and private file restrictions over HTTPS. DNS and certificate provisioning can take time on the first deployment. A failed smoke test does not roll back a published Worker. Recheck with `BANK_URL=https://blood-bank.org ./bank-tools smoke`.

## One-time setup or domain recovery

For a new installation, confirm Workers Paid, Containers access and an active zone. Creating a Worker requires Workers product Admin on the account. To attach the domain separately, use the Cloudflare dashboard under **Workers & Pages → blood-bank → Settings → Domains & Routes → Add → Custom Domain**. Enter `blood-bank.org`. Domain changes require Workers Routes Write for the zone and Worker access at product scope. Keep these permissions outside routine CI. See [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).

## Subsequent releases

Every push to `main` deploys to production after the Blood and Wrangler/browser checks pass. This includes documentation and workflow changes. Pull requests and merge queue checks cannot deploy.

If a release fails, rerun it or deploy manually from `main`. To roll back, revert the change on `main` and let CI deploy the revert.

Pull requests run an isolated local Wrangler preview inside the CI runner. There is no public PR URL. Cloudflare's [Containers FAQ](https://developers.cloudflare.com/containers/faq/) explains the Durable Object limitation. A future hosted preview would need a separate Worker, container application and hostname with cleanup when the PR closes.

See [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [container scheduling](https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/), [pricing](https://developers.cloudflare.com/containers/platform/pricing/) and [GitHub Actions authentication](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

## Local project submissions

Use the [pinned Blood toolchain](../README.md#preview), curl, Node 24, Docker and the dependencies in **Try it locally**. On the original Mac run `source .wrangler/local-env.sh` first. From the repository root start the isolated environment.

```sh
npm run projects:dev
```

Open [Suggest a project](http://127.0.0.1:8790/projects) and enter sample details. The widget uses [Cloudflare's public dummy keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Internet access is required for the widget and Siteverify. Those calls use the browser and Worker. The Blood container keeps public internet access disabled. No Cloudflare login, personal keys or remote database are needed.

Use a second terminal for these commands.

```sh
npm run projects:list
npm run projects:test
```

The list prints up to 50 local suggestions to your terminal. Keep this out of CI logs. The test uses Chromium, submits a unique example.org URL, retries it, and checks the pending row in local D1. It leaves the sample for inspection. The state under `.wrangler/state` survives restarts. After editing Blood or website files, restart the dev server to rebuild the image. Ports 4173 and 8787 still run validation-only previews.

### Data flow

- The form reads `GET /api/v1/projects/config` for the mode and public site key. It posts the three JSON fields to `/api/v1/projects` with the token in `X-Turnstile-Token`.
- The Worker applies a per-IP rate limit (10 attempts per minute locally), calls [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), strips control headers supplied by the caller, and requests normalized fields from the private Blood origin.
- Blood validates the media type, size, name, HTTPS URL and description. Blood returns the normalized submission and a ready-to-send Discord message to the Worker. Only the three submission fields go into the fixed D1 insert. The Worker sends the message only when D1 inserts a row and a webhook is configured. The container has no internet access and never sees the webhook URL. The browser receives HTTP 202 and `stored: true` once the pending URL exists. Repeating an exact pending URL leaves the original row intact. A failed write returns 503.
- Review rows locally in D1. Marking a row approved or rejected should also set `reviewed_at = CURRENT_TIMESTAMP`. Featured projects are still curated separately in `web/projects.js`. There is no public read or moderation endpoint.

### Production submissions

Complete these steps before merging a change that enables live submissions. The settings below belong to the production environment only.

1. In [GitHub → Settings → Environments → production](https://github.com/deriegle/blood-bank/settings/environments), add environment secrets `PROJECTS_DATABASE_ID` (production D1 UUID) and `TURNSTILE_SITE_KEY` (the public site key). Using secrets masks the values in Actions logs. The browser receives the site key by design.
2. Configure a managed [Turnstile widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) for `blood-bank.org`. Store its private key as the encrypted Worker secret `TURNSTILE_SECRET` on `blood-bank`. Keep it out of GitHub, local configuration and the browser.
3. Grant [D1 Edit](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) in the hosting account. Prefer a dedicated token in the GitHub production environment secret `CLOUDFLARE_D1_API_TOKEN`. Only the migration step uses it. Alternatively add D1 Edit to `CLOUDFLARE_API_TOKEN` and leave the dedicated secret unset.
4. Deploy using CI from main. After the Containers access check, Wrangler applies pending [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) to the production database before publishing the Worker. A migration failure stops publication. The production job generates an ignored `wrangler.release.json` for each run, excludes the local bindings and dummy keys, and binds `SUBMISSIONS` and `PROJECT_LIMIT`. Missing or malformed GitHub values stop deployment. Plain `wrangler deploy` uses the preview configuration and would disable storage.
5. CI checks that the public configuration reports live mode. Submit a sample from the website and verify a pending row in D1. Only this last step checks the real widget, secret, and database together. Review the data retention policy before announcing submissions.


### Optional Discord notifications

Create an [incoming webhook](https://support.discord.com/hc/en-us/articles/228383668-Intro-to-Webhooks) in Discord under **Server Settings → Integrations → Webhooks**. Choose a private review channel and copy the webhook URL. In Cloudflare, open **Workers & Pages → blood-bank → Settings → Variables and Secrets**. Add `DISCORD_WEBHOOK_URL` as a **Secret**, paste the entire URL and deploy the change. The URL contains a token. Keep it out of Git, logs and client code. Remove the secret to disable notifications.

Submit a new URL and check for the name and description in Discord. These appear as literal text with mentions and link previews disabled. The project URL stays in D1. Retrying a pending URL should produce no second message. Production limits attempts to 10 per IP per minute and checks Turnstile before storage. The Worker sends one background request per new row and requests confirmation from Discord. Search Worker logs for `Discord project notification` to check the outcome. Delivery failures, including Discord rate limits, are logged without the payload and are not retried. D1 remains the review queue.

### Schema changes

Add a new numbered SQL file in `migrations/` for each change. Never edit an applied migration. SQL-only pushes to main qualify for the same automatic deployment as application changes. CI applies migrations twice against fresh local D1 state without production credentials. Run `bash tests/migrations.sh` to reproduce this locally.

Production deployments are serialized. Wrangler tracks applied migrations, so retries skip completed files. The migration step suppresses raw provider output. If deployment fails after a successful migration, the schema stays updated. Keep migrations compatible with the previous Worker and remove obsolete columns in a later release.
