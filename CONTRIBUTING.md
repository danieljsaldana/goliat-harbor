# Contributing

[Español](CONTRIBUTING.es.md)

Create a branch from main. Run `./harbor check`, inspect `git diff --check` and test both languages. Include the exact command and expected result for a reproduction. Use example identifiers, unprivileged fixtures and synthetic data.

For container changes, run the Compose check in [Marea](apps/marea/README.md). For platform changes, add a mocked plan assertion to the appropriate stack, update both wiki pages and confirm the application and Terraform agree on variable names. Submit a pull request without credentials or plans. Contributions use the [project license](LICENSE).
