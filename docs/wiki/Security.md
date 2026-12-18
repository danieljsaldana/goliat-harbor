# Doppler and security

[Home](Home.md) · [Español](Seguridad.md)

## Provisioning credentials

Create separate Doppler projects for infrastructure and application secrets, with separate Dev and Prod configurations. For Terraform, supply `DIGITALOCEAN_TOKEN` with permissions for the managed resources and a provisioning pair `SPACES_ACCESS_KEY_ID` and `SPACES_SECRET_ACCESS_KEY` for bucket administration. Set only the credentials needed for each root. The [Doppler CLI](https://docs.doppler.com/docs/cli) can inject them into a single process.

```sh
doppler run --project harbor-infra --config dev -- ./harbor plan dev
```

Replace the example project and config. For plain Terraform, put the same prefix before each command requiring credentials. Review each plan in a private terminal. [State and saved plans](https://developer.hashicorp.com/terraform/language/state/sensitive-data) can contain database passwords even when they are absent from outputs. Keep them out of source, logs and CI artifacts. Restrict backend access and test restores.

## Application credentials

After bootstrap, provision a dedicated database user and scoped object credentials for this app. Set the private endpoints, ports and credentials in the application configuration. URL-encode password components. Supply the certificate authority when required for TLS trust.

| Doppler | Dev / Prod |
| --- | --- |
| `DATABASE_URL` | `postgresql://…` |
| `DATABASE_CA_CERT` | PEM |
| `VALKEY_URL` | `rediss://…` |
| `VALKEY_CA_CERT` | PEM |
| `SPACES_ACCESS_KEY_ID` | S3 |
| `SPACES_SECRET_ACCESS_KEY` | S3 |

1. Limit the application key to reading, writing and deleting report objects in this environment's bucket. Never copy the provisioning key.
2. In [Doppler's DigitalOcean integration](https://docs.doppler.com/docs/digitalocean-app-platform) connect the runtime config to the correct app. Saving triggers synchronization and a redeployment. Wait for it before changing the Terraform spec.
3. Review variable visibility. Doppler owns app-level variables and Terraform ignores changes to that collection. App-level secrets may be visible to multiple components. Trust only reviewed source and build scripts. Keep secrets out of public build output. Terraform sets `SPACES_BUCKET` and `SPACES_REGION` at component level.
4. Verify the app, rotate one credential at a time and revoke the old key after checking readiness and a sample download. Keep `MAREA_COMPOSE` unset in cloud environments.

To restrict database access further, supply the application's private VPC egress addresses in `app_egress_ips`. Recheck them after network changes.
