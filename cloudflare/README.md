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

The Docker build copies an allowlist of inputs. The runtime runs as an unprivileged user and reads the committed catalog, census and endpoint metadata. A new snapshot requires another image build. The separate catalog workflow does not publish changes. Project suggestions still go to logs only. Do not include tokens in suggestions.

The Worker routes every request for a given Worker version to the same named Durable Object. It starts a lite container with outbound Internet access disabled and sets a five-minute inactivity timeout. A new release gets a fresh container so it can see the new snapshot. Old and new versions may briefly overlap. Expect startup latency after idle time. These settings are not a spending cap. The Worker and container share a release, with no custom domain or DNS changes configured.

## Enable GitHub deployment later

1. Connect the repository to GitHub. Run the **Cloudflare** workflow manually for a preview-only check on GitHub's Ubuntu runner. Manual runs never deploy.
2. Prepare a Cloudflare account with Workers Paid, Containers access and a workers.dev subdomain. Create a scoped token for Worker, container and image registry deployment. Keep it out of the repository and the Blood process.
3. In the GitHub **production** environment, set secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. Limit the environment to main and consider requiring a reviewer for the first rollout.
4. When ready to publish, set the **repository variable** `BANK_CLOUDFLARE_ENABLED` to `true`. Subsequent pushes to main run the dry run and local tests first. Only the deploy step receives the secrets. A successful deployment may expose a public workers.dev URL. Verify it before connecting blood-bank.org.
5. To stop future automatic deployments, unset the variable. This leaves any already deployed service running. To revert a release, revert the commit on main and run the same pipeline.

See [container scheduling](https://developers.cloudflare.com/containers/guides/migrate-to-durable-object-scheduling-policy/), [local development](https://developers.cloudflare.com/containers/guides/local-dev/), [pricing](https://developers.cloudflare.com/containers/platform/pricing/) and [GitHub Actions authentication](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/).
