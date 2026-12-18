# Environment reference

**English** · [Español](README.es.md)

The [shared root](../stacks/shared/) manages the team registry. Each [environment root](../stacks/environment/) owns a separate project, VPC, PostgreSQL and Valkey clusters, private bucket and App Platform app. The sample uses the same source branch in both environments. Choose a protected branch for the static site in each one. The branch and the DOCR image tag are separate release inputs.

## Which file to edit

| Setting | Dev | Prod |
| --- | --- | --- |
| Network, branch and capacity | [dev.tfvars](dev.tfvars) | [prod.tfvars](prod.tfvars) |
| VPC | `10.42.0.0/20` | `10.43.0.0/20` |
| API | 1 × 0.5 GB | 2 × 1 GB |
| PostgreSQL 18 | 1 × 1 GB | 2 × 4 GB |
| Valkey 8 | 1 × 1 GB | 1 × 1 GB |
| Worker and jobs, per active process | 0.5 GB | 0.5 GB |

Choose sizes and node counts per environment. The [storage module](../modules/storage/main.tf) pins engine versions. [common.auto.tfvars.example](common.auto.tfvars.example) lists the shared region, registry, GitHub repository, static source directory and image name. Copy it to `common.auto.tfvars` or run `./harbor init`.

## Pick an application example

| Example | Processes and probes |
| --- | --- |
| [First deployment](bootstrap.tfvars.example) | Placeholder site without an image. This is the default when the activation file is absent. |
| Marea in [Dev](dev.auto.tfvars.example) or [Prod](prod.auto.tfvars.example) | Static site, API on 8080, worker with HTTP probe, pre-deploy migration and post-deploy job. |
| [Web and API](web-api.tfvars.example) | API on 8080 with `/api/live` and `/api/ready`. No worker, migration or post-deploy job. |
| [Orders](workload.tfvars.example) | API on 9000 under `/v1`, worker probe on 9100 and pre-deploy migration. |
| [Catalog with a queue](queue.tfvars.example) | Worker without an HTTP listener and post-deploy cache warmup. Uptime checks the API without email alerts. Review its cost before using it. |

**All examples retain PostgreSQL, Valkey and Spaces**, including bootstrap. The last three require your own source and image. Marea needs its worker and migration to generate reports. Store connection credentials in [Doppler](../docs/wiki/Security.md).

Files ending in `.example` stay inactive until you copy them. After bootstrap, choose **one** activation example, copy it to `dev.auto.tfvars` or `prod.auto.tfvars` and replace `image_tag`. Run `./harbor check infra` in the full repository to test the examples without credentials.

For Dev, the CLI loads [common.tfvars](common.tfvars), `common.auto.tfvars`, [dev.tfvars](dev.tfvars) and, when present, `dev.auto.tfvars`, in that order. A later assignment replaces an entire object, including its omitted optional fields. Keep the two `common.tf` contracts in sync. The CLI selects the default workspace for shared state and a matching `dev` or `prod` workspace for environment state. Use an encrypted, access-controlled backend with workspace and locking support for a team. Managed database credentials can exist in Terraform state and saved plans even when absent from outputs.

## Adapt the template

1. Pick globally unique names for the registry and both generated buckets. The bucket name is `<name>-<environment>-reports`. Check [regional availability](https://docs.digitalocean.com/products/app-platform/how-to/enable-vpc/) for every service, choose non-overlapping VPC ranges and review costs. Bootstrap creates **billable data resources**.
2. Keep the same registry across all environments. For an existing registry, import it into the shared root under `module.registry.digitalocean_container_registries.this` after reviewing ownership. If another stack manages it, keep that stack as its only owner. Use `multiple_registries = true` in the common object for a team that requires an explicit registry selector. Review the [App Platform spec](https://docs.digitalocean.com/products/app-platform/reference/app-spec/) first.
3. Bootstrap creates a placeholder site. Configure [Doppler Direct Sync](https://docs.doppler.com/docs/digitalocean-app-platform) separately for each app. Set private TLS connection strings `DATABASE_URL` and `VALKEY_URL`, PEM certificate authorities as needed, and bucket-scoped runtime credentials. Restrict access to trusted builds and verify the effective variable scopes. Terraform sets `SPACES_REGION` and `SPACES_BUCKET`. Never use the Terraform provisioning key as an application key.
4. Both database firewalls initially trust their environment's dedicated private CIDR. To narrow that boundary, supply all of the app's private VPC egress addresses in `app_egress_ips`. Recheck them when the app or VPC changes.
5. After pushing the image, copy the matching activation example to `dev.auto.tfvars` or `prod.auto.tfvars` and replace the example tag. Keep the override through subsequent plans. Terraform blocks a return to bootstrap and protects the registry, databases and buckets from destruction while their resources remain in configuration. Roll back by selecting a compatible previous image and static source revision.
6. Use [workload.tfvars.example](workload.tfvars.example) as your activation file to replace the demonstration with your own app. Set `source_dir` for the static build and `image_name` for the container repository inside `common.auto.tfvars`. Refresh the shared outputs after changing the image repository. Push your release image to that path with your normal CI or `./harbor image dev --context apps/orders` for a committed Docker context.

## Workload contract

The [workload module](../modules/workload/) reads `workload` from the environment override. Set `commands.web` and `output_dir` for the static build. The API, optional worker and jobs use separate commands in a single release image. Set `worker_enabled`, `migration_enabled` and `job_enabled` independently to include only the processes you need. The migration runs before deployment and the maintenance job runs after deployment. The small test application also schedules maintenance hourly inside its worker.

Configure `api_port`, `api_prefix`, `liveness_path` and `readiness_path` for your service. Ingress preserves every prefix. Keep probes free of sensitive data because the API and its probe paths are public. The worker has no public ingress. Set `worker_probe_enabled = false` for a consumer without an HTTP listener or configure its internal port and path. Set `monitoring_path` to a public endpoint for external verification. With `uptime_enabled = true`, DigitalOcean Uptime also checks that path over HTTPS. Adding `alert_emails` enables a five-minute global outage alert.

## Plan using Terraform directly

From the repository root, copy `common.auto.tfvars.example` to `common.auto.tfvars` under `environments/` and edit the values. The shared stack uses the default workspace. Review its plan and provision the registry before publishing an image. Each environment requires its own workspace. The following commands only initialize, select workspaces and plan.

```bash
terraform -chdir=stacks/shared init -lockfile=readonly
terraform -chdir=stacks/shared workspace select default
terraform -chdir=stacks/shared plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars

terraform -chdir=stacks/environment init -lockfile=readonly
terraform -chdir=stacks/environment workspace select -or-create dev
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file=../../environments/dev.tfvars
```

After bootstrap, include `-var-file=../../environments/dev.auto.tfvars` as the **last** argument for every subsequent plan. Use `prod` for both the workspace and filenames in production. Keep the same backend throughout the lifecycle.
