# Maintenance and publishing

[Home](Home.md) · [Español](Automatizacion.md)

| Workflow | Behavior |
| --- | --- |
| Validate product | Checks both Terraform roots, CLI, website, application and containers. Download `terraform-template` for a standalone ZIP and SHA-256 checksum. |
| Security | Audits runtime packages and runs actionlint and Gitleaks. CodeQL runs for public repositories or when `ENABLE_CODEQL=true` and available. |
| Product website | Packages a private `harbor-website` preview. Publication requires a public repository, GitHub Pages configured for Actions and `ENABLE_GITHUB_PAGES=true`. Each Harbor build embeds a dated star count for offline use. The public website rebuilds daily and checks GitHub when you return from the star link. |
| Synchronize wiki | Publishes `docs/wiki` on main. In a new template create the first wiki page and enable `SYNC_WIKI=true`. Edit the managed pages in the repository. |
| Prepare draft release | Manually verify `VERSION` and generate source, website and Terraform packages with checksums in a draft. |

Dependabot checks npm, the provider, Docker, Compose and Actions weekly. Review changes in both lockfiles. When upgrading the provider, run `terraform providers lock` in each stack for supported platforms and rerun the tests. The optional merge workflow requires `MERGE_DEPENDABOT=true`, an `approved-update` label before validation, an eligible Dependabot PR and successful validation and security runs for the same commit.

Cloud changes are initiated by the operator. Pull requests never need Doppler or DigitalOcean credentials. In a new template, update the repository links, author metadata and monitoring targets and keep copyright notices.
