# Optional verification with Marea

[Home](Home.md) · [Español](Aplicacion-de-ejemplo.md)

The full template includes a tiny report service for testing the data path. With Python 3.9+, Node 24 and npm, run `./harbor demo`. Open [localhost](http://127.0.0.1:8080), choose June 2026 and request a report. Expect four rows, 114 vessel calls and 24,800 tonnes. The in-memory demo needs no credentials and discards data at exit.

To exercise the processes separately, stop the demo and use Docker Compose from `apps/marea`. Run `docker compose up --build -d`, wait for the API, run `npm run test:stack` and then `docker compose down`. The stack uses disposable PostgreSQL, Valkey and an S3-compatible emulator. CI repeats this test on a Linux runner.

In App Platform, the API accepts a month and records work in PostgreSQL. The worker claims the request and uploads a CSV. The API checks report state before reading from Valkey or Spaces. The worker runs cleanup hourly, and the post-deploy job runs it once. Anonymous access is intentional for the six synthetic months. Before using real data add authentication, per-object authorization, bounded resource usage and a retention policy.

[Example source](https://github.com/danieljsaldana/goliat-harbor/tree/main/apps/marea) · [Replace Marea](Configuration.md)
