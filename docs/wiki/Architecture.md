# Architecture

[Home](Home.md) · [Español](Arquitectura.md)

The deployable unit is the environment stack. Reuse it for Dev and Prod with separate Terraform workspaces. Only the registry belongs in the shared stack. In this example both environments belong to one DigitalOcean team.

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

| Module | Responsibility |
| --- | --- |
| `registry` | Team container registry and image destination |
| `network` | Project, private IPv4 range and mapping to the App Platform region |
| `storage` | PostgreSQL, Valkey, firewall rules and a private Space |
| `workload` | Ingress, static build, API, worker, probes and two deployment jobs |
| `monitoring` | Optional external HTTPS check and outage notification |

The API is public behind HTTPS. Containers reach databases over the environment VPC. Database firewall rules initially accept the environment CIDR. A private Space uses authenticated S3 requests. The VPC alone does not grant access to objects.

A release shares an image tag across container roles. The static component builds from a GitHub branch. Promote the front end and image separately and verify compatibility. App Platform executes the migration before deploying and runs optional maintenance afterwards. Marea's worker also expires old reports hourly. The Terraform API exposes startup commands, paths and component switches for alternative applications.

[Use your own workload](Configuration.md) · [DigitalOcean VPC](https://docs.digitalocean.com/products/app-platform/how-to/enable-vpc/) · [Deployment jobs](https://docs.digitalocean.com/products/app-platform/how-to/manage-jobs/)
