# Goliat Harbor

**English** · [Español](README.es.md) · [Wiki](https://github.com/danieljsaldana/goliat-harbor/wiki) · [Website](https://danieljsaldana.github.io/goliat-harbor/) · [Terraform packages](https://github.com/danieljsaldana/goliat-harbor/actions/workflows/ci.yml) · [Sponsor](https://github.com/sponsors/danieljsaldana)

**A Terraform template for DigitalOcean App Platform.** Build a shared registry and deploy your own static frontend, API, worker, migration and maintenance job. Each environment gets a separate project, VPC, managed PostgreSQL, Valkey and private Spaces bucket. Configure probes, source paths, commands and process roles in tfvars.

[Use this template](https://github.com/danieljsaldana/goliat-harbor/generate) · [Deploy with plain Terraform](docs/wiki/Terraform.md) · [Dev, Prod and application examples](environments/README.md)

![Goliat Harbor architecture with a shared registry and separate Dev and Prod environments](site/assets/social-card-en.png)

## Start with the infrastructure

Use the complete repository or download **terraform-template** from a successful [Validate product](https://github.com/danieljsaldana/goliat-harbor/actions/workflows/ci.yml) run. Extract the inner ZIP. The standalone package contains Terraform, examples, tests and guides. It accepts your own GitHub source and registry image. Install [the pinned Terraform version](.terraform-version). These commands download the provider and run simulated plans without cloud credentials.

```sh
terraform -chdir=stacks/shared init -backend=false -lockfile=readonly
terraform -chdir=stacks/shared test
terraform -chdir=stacks/environment init -backend=false -lockfile=readonly
TF_WORKSPACE=dev terraform -chdir=stacks/environment test
```

1. Copy [common.auto.tfvars.example](environments/common.auto.tfvars.example) to `environments/common.auto.tfvars`. Set globally unique names, repository, source folder, region and image name. Authorize the GitHub source in DigitalOcean.
2. Follow the [deployment guide](docs/wiki/Terraform.md) to review the shared registry and bootstrap Dev. Applying even the first environment plan creates **billable managed resources**. Protect Terraform state before use.
3. Set up [Doppler](docs/wiki/Security.md) for runtime credentials. Push the tested container image. Copy [the activation example](environments/dev.auto.tfvars.example) or the [custom workload example](environments/workload.tfvars.example) to `environments/dev.auto.tfvars`. Set the tag and review the plan with the override.
4. Verify the app URL and probe paths before promoting that image to the separate Prod workspace.

## Replace the workload

For example, keep a consumer and pre-deploy migration, expose an API on port 9000 and omit the post-deploy job. The complete [example](environments/workload.tfvars.example) also overrides the web build and worker probe.

```hcl
workload = {
  api_prefix        = "/v1"
  api_port          = 9000
  readiness_path    = "/v1/status/ready"
  liveness_path     = "/v1/status/live"
  monitoring_path   = "/v1/status/ready"
  migration_enabled = true
  worker_enabled    = true
  job_enabled       = false
  commands = {
    api     = "/app/orders serve"
    worker  = "/app/orders consume"
    migrate = "/app/orders migrate"
  }
}
```

The [shared root](stacks/shared) owns the [registry](modules/registry). The [environment root](stacks/environment) composes [network](modules/network), [storage](modules/storage), [workload](modules/workload) and [monitoring](modules/monitoring). Review the [configuration reference](environments/README.md) for existing registries, sizing, firewall rules and primary ownership.

[View the architecture SVG](site/assets/architecture.svg) · Open `site/index.html` to compare Dev and Prod, inspect the modules and download each view.

```mermaid
flowchart LR
  Browser --> Route[HTTPS / App Platform]
  GitHub --> Web[Static site]
  Route -->|/| Web
  Route -->|/api| API
  DOCR[Shared registry] -.-> API
  DOCR -.-> Worker
  DOCR -.-> Jobs[Pre / post deploy]
  Doppler --> App[Runtime secrets]
  App -.-> API
  App -.-> Worker
  App -.-> Jobs
  subgraph VPC
    PG[(PostgreSQL)]
    KV[(Valkey)]
  end
  API --> PG
  API --> KV
  Worker --> PG
  Jobs --> PG
  Worker --> Files[Private Space]
  API --> Files
  Jobs --> Files
  Uptime -.->|HTTPS| Route
```

## Optional tools and example

The full checkout includes a Python 3.9+ helper. `./harbor init` generates local installation values. `./harbor check infra` runs Terraform checks. Use `./harbor plan dev` and `./harbor apply dev` only after configuring credentials and state. Apply requires a matching saved plan under one hour old and interactive confirmation. `./harbor drift dev` returns 2 on differences. `./harbor verify dev` checks the live routes.

[Marea](apps/marea/README.md) is a disposable application for testing the infrastructure. Run `./harbor demo` with Node 24 and npm, then open [localhost](http://127.0.0.1:8080) to request a synthetic CSV. The product website is a separate static presentation. Open `site/index.html` or run `./harbor site` to package it.

[Operations](docs/wiki/Operations.md) · [Updates and releases](docs/wiki/Automation.md) · [Contribution guide](CONTRIBUTING.md) · [Security](SECURITY.md) · [Daniel J. Saldaña](https://danieljsaldana.dev/)

Distributed under [PolyForm Noncommercial 1.0.0](LICENSE). See [licensing](LICENSING.md) and [required notice](NOTICE).
