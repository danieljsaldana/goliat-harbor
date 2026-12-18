# Publishing an image and operating the environment

[Home](Home.md) · [Español](Operacion.md)

## Build once

Start in a clean checkout after the shared stack exists. Authenticate doctl with a dedicated identity. The optional CLI uses `./harbor image dev --context apps/marea` with `DIGITALOCEAN_TOKEN`. It builds from the committed directory. For your own pipeline you can use [short-lived registry credentials](https://docs.digitalocean.com/reference/doctl/reference/registries/docker-config/) in a temporary directory. Replace the build context with your Dockerfile directory. The Terraform-only package expects your external source and CI.

```sh
# Bash
set -euo pipefail
umask 077
AUTH="$(mktemp -d)"
trap 'rm -f "$AUTH/config.json"; rmdir "$AUTH" 2>/dev/null || true' EXIT
REGISTRY=$(terraform -chdir=stacks/shared output -raw registry_name)
IMAGE=$(terraform -chdir=stacks/shared output -raw image_repository)
TAG="sha-$(git rev-parse --short=12 HEAD)"
doctl registries docker-config "$REGISTRY" --read-write --expiry-seconds=900 > "$AUTH/config.json"
docker --config "$AUTH" build --platform linux/amd64 -t "$IMAGE:$TAG" apps/marea
docker --config "$AUTH" push "$IMAGE:$TAG"
printf '%s\n' "$IMAGE:$TAG"
```

Record the digest and release tag. Prevent overwriting tags in your process and promote the same tested artifact to Prod. Check the static branch separately. Use the [Terraform runbook](Terraform.md) to activate.

## Verify and diagnose

- Check the app URL and public probes. `/healthz` reports process liveness and `/api/readyz` indicates readiness. A response containing the web page at a probe path suggests the routing prefix is wrong.
- If deployment stalls before switching revisions, inspect the migration logs, the database user's permissions, private routing and TLS certificates. Retry only after resolving the error.
- If CSV requests remain queued, verify the worker, database locks and Spaces key. Check cache health independently. A process being alive does not prove file delivery.
- To roll back, plan the prior tag and compatible static branch. Retain the activation settings. Schema changes must remain compatible with both versions or have a separate recovery procedure.

## Costs and retirement

Check [DigitalOcean pricing](https://www.digitalocean.com/pricing) before applying. Budget for both databases in each environment, compute instances, jobs, storage, network transfer and registry tier. A placeholder app still has billable data resources. Back up the data, test restoration and check ownership before retirement. The template guards stateful resources with `prevent_destroy` while their definitions remain in configuration. Avoid removing a module to bypass the guard. There is no automatic teardown.
