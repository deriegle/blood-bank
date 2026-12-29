# Cloudflare preview and releases

The request path is browser → Wrangler on 127.0.0.1:8787 → Worker → named container → Blood on port 8080. Only the container command binds all interfaces. Keep that command inside Docker. The normal `./bank serve` preview still uses loopback on port 4173.

## Try it locally

Use Node 24, Docker with Buildx, and Linux AMD64 support. On Apple silicon, enable AMD64 emulation in your Docker engine. From the repository root run these commands.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run check:cloudflare
npm run dev:cloudflare
```

Open [the preview](http://127.0.0.1:8787/). In a second terminal run `npm run test:cloudflare`. Stop Wrangler with Ctrl+C. Restart it after changing files inside the image. The first build downloads Ubuntu packages, the verified Linux Blood SDK and the dependencies pinned in package.lock. Docker caches those layers for subsequent builds.

If the Docker socket is outside the default location, export `DOCKER_HOST` before running Wrangler. On the original development Mac, `source .wrangler/local-env.sh` selects the existing Colima github-actions profile and project-local Buildx plugin for that shell. This optional file is local to that Mac.

The dry run builds the container and bundles the Worker. The browser tests exercise the running local stack. Neither requires Cloudflare sign-in. Local tests cannot verify Cloudflare account permissions, registry uploads, public TLS, edge latency, billing or real rollout behavior.

## What ships

The Docker build copies an allowlist of inputs. The runtime runs as an unprivileged user and reads the committed catalog, census and endpoint metadata. A new snapshot requires another image build. The separate catalog workflow does not publish changes. The server logs only a fixed acceptance message and discards suggestion contents.

The Worker routes every request for a given Worker version to the same named Durable Object. It starts a lite container with outbound Internet access disabled and sets a five-minute inactivity timeout. A new release gets a fresh container so it can see the new snapshot. Old and new versions may briefly overlap. Expect startup latency after idle time. These settings are not a spending cap. The Worker and container ship together.

## Routine deployment token

The [Wrangler config](../wrangler.jsonc) targets the existing `blood-bank` Worker. Cloudflare keeps its existing `blood-bank.org` custom domain and TLS certificate. Keep routes out of this config so routine releases do not write domain settings. Public workers.dev and version URLs stay disabled.

1. Create a replacement [Cloudflare API token](https://dash.cloudflare.com/profile/api-tokens) using **Start from scratch**. Grant [Workers Editor](https://developers.cloudflare.com/workers/authorization/workers/) for the individual Worker `blood-bank` and [Containers Write](https://developers.cloudflare.com/fundamentals/api/reference/permissions/) (also called Edit) only in the hosting account. The Containers grant covers the account. Omit zone, DNS, user and Workers Admin permissions.
2. Use a [GitHub production environment](https://github.com/deriegle/blood-bank/settings/environments) restricted to main. Update only `CLOUDFLARE_API_TOKEN`, keeping `CLOUDFLARE_ACCOUNT_ID` unchanged. Remove any redundant repository-level token after migration.
3. Keep the original token available until the replacement passes a full deployment from the current main branch. Revoke it in Cloudflare immediately after verification. Avoid rerunning an older workflow that still manages the custom domain.
4. To diagnose account access, open [CI](https://github.com/deriegle/blood-bank/actions/workflows/ci.yml) on main and select **Check Cloudflare access only**. This runs a read-only Containers account check, skips deployment even if both boxes are checked, and never prints API bodies. It does not verify write permissions.
5. To deploy, open [CI](https://github.com/deriegle/blood-bank/actions/workflows/ci.yml), select **Run workflow** on **main**, check **Deploy to blood-bank.org**, and run. The default unchecked option only runs tests. Both checks must pass before deployment.
6. The final step checks the homepage, discovery, search, skill and private file restrictions over HTTPS. DNS and certificate provisioning can take time on the first deployment. A failed smoke test does not roll back a published Worker. Recheck with `BANK_URL=https://blood-bank.org node tests/cloudflare.mjs`.

## One-time setup or domain recovery

For a new installation, confirm Workers Paid, Containers access and an active zone. Creating a Worker requires Workers product Admin on the account. To attach the domain separately, use the Cloudflare dashboard under **Workers & Pages → blood-bank → Settings → Domains & Routes → Add → Custom Domain**. Enter `blood-bank.org`. Domain changes require Workers Routes Write for the zone and Worker access at product scope. Keep these permissions outside routine CI. See [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).

## Subsequent releases

For automatic deployment after successful CI on main, set the [repository variable](https://github.com/deriegle/blood-bank/settings/variables/actions) `BANK_CLOUDFLARE_ENABLED` to `true`. Unset it to stop future automatic deployments. Manual deployments from main remain available. To revert, revert the commit on main and deploy the resulting version.

See [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [container scheduling](https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/), [pricing](https://developers.cloudflare.com/containers/platform/pricing/) and [GitHub Actions authentication](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).

## Hosted PR previews

Every PR gets a local Wrangler test in CI. Cloudflare [doesn't provide native preview URLs for this container setup](https://developers.cloudflare.com/containers/guides/deploy/). The optional PR preview workflow deploys a separate Worker and Blood container for each eligible PR. The website and API are public, even for a private repository.

1. Use a dedicated Cloudflare account with Workers Paid, Containers access and a workers.dev subdomain. This adds a [paid subscription and usage charges](https://developers.cloudflare.com/containers/platform/pricing/). Creating and deleting Workers requires broad access. Keep production in its own account.
2. Create a token limited to the preview account with Workers product Admin and Containers Write. Leave out zone and DNS permissions. Keep the production token unchanged.
3. Create the [GitHub environment](https://github.com/deriegle/blood-bank/settings/environments) `previews`, restrict deployment branches to `main`, and add environment secrets `PREVIEW_CLOUDFLARE_ACCOUNT_ID` and `PREVIEW_CLOUDFLARE_API_TOKEN`. The publishing and cleanup workflows run from main.
4. Set [repository variables](https://github.com/deriegle/blood-bank/settings/variables/actions) `PREVIEW_WORKERS_SUBDOMAIN` to the subdomain label alone (e.g. `bank-lab`) and then `BANK_PREVIEWS_ENABLED` to `true`. Production uses a separate switch.
5. Open or update a same-repository PR against main as `deriegle`. Only trusted branches should be used. The preview builds the PR's Dockerfile and Worker with deployment tooling from main. The PR creator and CI actor must both be `deriegle`. Forks, stale commits and failed checks are skipped.

After CI passes, open **Actions → PR preview → Open PR preview** in the run summary. For PR 17 the example URL is `https://blood-bank-pr-17.bank-lab.workers.dev`. Subsequent successful builds update that URL. A failed CI run leaves the previous preview in place.

Close or merge each PR before disabling previews. Check that the cleanup job succeeds. If cleanup fails, rerun it or remove the exact preview Worker (e.g. `blood-bank-pr-17`) and container application (`blood-bank-pr-17-origin`) in the preview account. Registry images may remain. Unset `BANK_PREVIEWS_ENABLED` to stop both publishing and cleanup.
