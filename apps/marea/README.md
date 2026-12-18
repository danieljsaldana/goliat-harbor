# Marea

**English** · [Español](README.es.md) · [Goliat Harbor](../../README.md)

Marea exports one CSV per month for a fictional port. Select June 2026, generate the report and download four rows totaling 114 calls and 24,800 tonnes. Two people can request the same month and share one result. All six periods are public synthetic fixtures.

## Try it locally

Run these commands from this folder with Node.js 24 or 26 and npm. The container uses Node.js 26 LTS.

```sh
npm ci --ignore-scripts
npm test
npm run build:web
npm run demo
```

Open [Marea](http://127.0.0.1:8080). Select ES or EN to change language. The demo binds to loopback, uses an in-memory queue and files, and loses its state on restart. It needs no credentials. `PORT` overrides 8080. The SQL tests use an embedded PostgreSQL engine through PGlite, with local fakes for the cache and object store.

## Exercise the separate processes

Use Docker Compose v2 with the demo stopped. This starts PostgreSQL 18, Valkey 9, an S3Mock emulator, a local bucket initializer, the migration, the API, a worker and a maintenance job. The API also serves the static client in Compose.

```sh
docker compose up --build -d
docker compose ps -a
npm run test:stack
docker compose logs worker job
docker compose down
```

The default Compose stack uses Valkey 9. To test against Valkey 8 as provisioned by Terraform, add `-f compose.yaml -f test/valkey8.yaml` after `docker compose` in each command above. CI runs both configurations and checks that the CSV reaches the cache.

Wait for the API to be healthy before running the stack test. Only port 8080 on the loopback interface is published. The disposable network uses trust authentication for the development database and plaintext connections to local service names. Keep `MAREA_COMPOSE` unset outside this test network. Recreate all services together, since the emulator and database have independent lifetimes.

## App Platform

Set the source directory to `apps/marea`. Run `npm ci --ignore-scripts && npm run build:web` and publish `dist` as a static site. The build copies only four client assets. It reads no runtime configuration. Route the original `/api` prefix to the API on the same origin. Build a single container from the Dockerfile here for all four roles.

| Command | Responsibility |
| --- | --- |
| `npm run migrate` | Run the idempotent table migration before deployment. |
| `npm run start:api` | Listen on port 8080 and serve the JSON endpoints and CSV downloads. |
| `npm run start:worker` | Poll the queue every two seconds when idle, generate files and perform hourly cleanup. |
| `npm run job` | Perform the same cleanup once after deployment and exit. |

### Runtime configuration

In the [Harbor deployment](../../README.md), Terraform sets both public Spaces settings on the appropriate components. Configure credentials separately for each environment in Doppler and sync them as **runtime secrets**. Keep the static build, Git history, container layers, CI logs and Terraform input files free of application credentials.

| Name | Source and format |
| --- | --- |
| `DATABASE_URL` | Doppler. Private PostgreSQL URI for the target database. The migration needs schema creation rights. The other roles read and update report rows. |
| `DATABASE_CA_CERT` | Doppler. Cluster CA in PEM format if the trust chain is private. |
| `VALKEY_URL` | Doppler. The API connects to the private [Valkey endpoint](https://docs.digitalocean.com/products/databases/valkey/how-to/connect/) over `rediss://`. |
| `VALKEY_CA_CERT` | Doppler. Optional PEM CA for Valkey if required by the trust chain. |
| `SPACES_BUCKET`, `SPACES_REGION` | Terraform. A private bucket dedicated to this environment and its region slug. |
| `SPACES_ACCESS_KEY_ID`, `SPACES_SECRET_ACCESS_KEY` | Doppler. Use a [limited key](https://docs.digitalocean.com/products/spaces/how-to/manage-access/) restricted to that bucket with Read/Write/Delete. |

Use private hostnames matching the certificates and percent-encode credentials in the URIs. The clients verify the server identity and require TLS 1.2 or newer in managed mode. PEM values can use line breaks or literal `\n`. The app specifies connection options directly, ignoring URI query overrides such as `sslmode`. The [S3 client](https://docs.digitalocean.com/products/spaces/reference/aws-sdks/) addresses the regional Spaces endpoint. The signing setting `us-east-1` is independent of the bucket location.

Only the migration needs schema creation rights. With shared app-level sync every component may receive the same credentials. If you need strict per-role access, isolate the deployments or use separate runtime credential scopes. Give the API read access to report objects, the worker write and delete access, and maintenance delete access. Keep migration credentials separate in that arrangement.

### Trace one request

```sh
curl -fsS http://127.0.0.1:8080/api/readyz
curl -fsS -H 'Content-Type: application/json' \
  -d '{"month":"2026-06"}' http://127.0.0.1:8080/api/reports
curl -fsS http://127.0.0.1:8080/api/reports
```

Poll the list until the report is `ready`. Then open [the CSV](http://127.0.0.1:8080/api/reports/2026-06.csv). A premature download returns 409. The API answers `/healthz` and `/api/healthz` when running. The readiness check at `/readyz` and `/api/readyz` queries the report table. The worker exposes liveness only. Check an actual export to verify the whole pipeline.

PostgreSQL owns the queue. A primary key deduplicates submissions. The worker locks a single row with `FOR UPDATE SKIP LOCKED` during the time-limited upload. A retry writes the same object key. Three failed attempts spaced 30 seconds apart mark a report as failed. Cleanup removes completed and failed exports older than 24 hours, deleting the object before its row. Failed cleanup rolls back the database operation. A cache miss or Valkey outage falls back to Spaces. A cached CSV remains valid for up to five minutes, and each download first checks the row in PostgreSQL.

## Adapt the sample

Replace the fixtures in [reports.mjs](src/reports.mjs), update [the schema](src/migration.sql) with a versioned migration and change [the UI](web/app.js) and its tests. For larger tasks, use a short database lease and stream the output. For customer data add authentication, tenant and object authorization, rate limits, CSV formula protection and retention controls. Anyone with access to this sample can request or download any of its six fictional reports. The private bucket prevents direct anonymous storage access.

[License](LICENSE) · [Notice](NOTICE)
