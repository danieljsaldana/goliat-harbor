# Maintenance and publishing

[Home](Home.md) · [Español](Automatizacion.md)

| Workflow | Behavior |
| --- | --- |
| Validate product | Checks both Terraform roots, CLI, website, application and containers. Download `terraform-template` for a standalone ZIP and SHA-256 checksum. |
| Security | Audits runtime packages and runs actionlint and Gitleaks. CodeQL runs for public repositories or when `ENABLE_CODEQL=true` and available. |
| Product website | Packages a private `harbor-website` preview. Publishing requires GitHub Pages configured for Actions and `ENABLE_GITHUB_PAGES=true`. Only the original Harbor project may also publish `dist/` from a private repository. The website is public. GitHub access controls still apply to source, releases and the wiki. Private builds embed a star count. Public repositories also rebuild daily and the official site refreshes the count from GitHub. |
| Synchronize wiki | Publishes `docs/wiki` on main. In a new template create the first wiki page and enable `SYNC_WIKI=true`. Edit the managed pages in the repository. |
| Prepare draft release | Manually verify `VERSION` and generate source, website and Terraform packages with checksums in a draft. |

Dependabot checks npm, the provider, Docker, Compose and Actions weekly. Review changes in both lockfiles. When upgrading the provider, run `terraform providers lock` in each stack for supported platforms and rerun the tests.

Signed Dependabot updates to `main` merge automatically when every change is a patch or minor update and both Validate product and Security pass on the same commit. If `update-type` is missing, a read-only job compares both revisions of `package-lock.json`. Major updates, ambiguous changes and PRs with extra commits require manual review. Use `no-automerge` to hold one PR or set the repository variable `DEPENDABOT_AUTO_MERGE` to `false` to pause automatic merges.

Cloud changes are initiated by the operator. Pull requests never need Doppler or DigitalOcean credentials. In a new template, update the repository links, author metadata and monitoring targets and keep copyright notices.
