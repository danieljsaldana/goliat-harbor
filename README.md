# Goliat Harbor

**English** · [Español](README.es.md)

A reusable DigitalOcean platform built with Terraform. Deploy a static site, an API, background workers and release jobs on App Platform. Share one container registry and keep Dev and Prod separate.

![Goliat watching container ships in the harbor](site/assets/harbor.webp)

**Marea** is the example application. Request a monthly traffic report, let a worker build the CSV, then download it. PostgreSQL tracks requests, Valkey caches results and a private Space stores the files. The harbor data is fictional.

[Daniel J. Saldaña](https://danieljsaldana.dev/) · [PolyForm Noncommercial 1.0.0](LICENSE) · [Notice](NOTICE)
