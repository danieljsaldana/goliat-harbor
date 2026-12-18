# Change the application through tfvars

[Home](Home.md) · [Español](Configuracion.md)

`common` describes the installation. Edit `environments/common.auto.tfvars` with your GitHub project and globally unique names. Use this example as a starting point for an order-processing service.

```hcl
common = {
  name          = "quay-742"
  region        = "fra1"
  registry_name = "quay-742-images"
  repository    = "example-team/orders"
  source_dir    = "apps/portal"
  image_name    = "orders"
}
```

`environment` defines the branch, VPC, database sizes, node counts and API replicas. Dev and Prod have separate files. The sample uses `10.42.0.0/20` and `10.43.0.0/20` and the main branch. Choose unused ranges in your team and protect the branch that provides the static source. Reassigning an object replaces it completely. Review sizes in `environments/dev.tfvars` and `environments/prod.tfvars`. The `modules/storage` module pins PostgreSQL 18 and Valkey 8.

The [examples guide](https://github.com/danieljsaldana/goliat-harbor/blob/main/environments/README.md) compares bootstrap, Marea, a static site with an API, an order service and a catalog with a queue. Bootstrap provisions data services. To activate an application, pick a single profile and replace the image tag.

After [bootstrap](Terraform.md), adapt `environments/workload.tfvars.example` as `environments/dev.auto.tfvars`. It demonstrates a web build into `build/public`, an API on port 9000 under `/v1`, a worker probe on 9100, a migration and a disabled post-deploy job. Customize `commands` for your image. Change the toggles independently.

| Variable | Effect |
| --- | --- |
| `worker_enabled`, `worker_probe_enabled` | Start a consumer and optionally probe its HTTP listener |
| `migration_enabled`, `job_enabled` | Run a pre-deploy migration or post-deploy job |
| `readiness_path`, `liveness_path` | Check internal API readiness and liveness |
| `monitoring_path`, `uptime_enabled` | Check a publicly routed HTTPS path |
| `alert_emails` | Explicit recipients for a sustained outage |

## Existing registry

Check who owns your registry before planning. Import an existing registry into the shared root only if this installation should manage it. The address is `module.registry.digitalocean_container_registries.this`. Review a plan immediately after import. For an externally managed registry, skip the shared root, set the correct `registry_name` in the environment inputs and use your existing image pipeline. If the team has several registries set `multiple_registries = true` to select one explicitly.

[App Platform specification](https://docs.digitalocean.com/products/app-platform/reference/app-spec/) · [Health checks](https://docs.digitalocean.com/products/app-platform/how-to/manage-health-checks/)
