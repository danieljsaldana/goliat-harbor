# Deploy with Terraform

[Home](Home.md) · [Español](Despliegue-con-Terraform.md)

This guide works from the repository root or the extracted Terraform package. The infrastructure requires neither Node nor the Harbor CLI. Supply a GitHub repository for the static build and a Linux amd64 image for your containers. The full template includes Marea if you want to test the default commands.

## 1. Check without credentials

Install the Terraform version recorded in `.terraform-version`. Initialization downloads the provider. Tests use simulated providers. Run these checks on a clean copy before configuring a remote backend.

```sh
terraform fmt -check -recursive modules
terraform fmt -check -recursive stacks
terraform -chdir=stacks/shared init -backend=false -lockfile=readonly
terraform -chdir=stacks/shared validate
terraform -chdir=stacks/shared test
terraform -chdir=stacks/environment init -backend=false -lockfile=readonly
terraform -chdir=stacks/environment validate
TF_WORKSPACE=dev terraform -chdir=stacks/environment test
```

## 2. Choose your installation

```sh
umask 077
cp -n environments/common.auto.tfvars.example environments/common.auto.tfvars
```

Edit `environments/common.auto.tfvars`. Set a unique name, registry name, region and `repository = "owner/repository"`. The example web source is `apps/marea`. Set `source_dir` and `image_name` for your own code. Review the branch and non-overlapping CIDRs in the two environment files. Authorize the DigitalOcean GitHub integration only for the chosen repository.

Read [Security and Doppler](Security.md) before the next step. Use a protected state backend with locking for a team. For an individual trial the default backend stores sensitive state inside the two stack directories. Set provisioning credentials in your shell using your secrets manager. Never place secrets in tfvars.

## 3. Shared registry

```sh
terraform -chdir=stacks/shared init -lockfile=readonly
terraform -chdir=stacks/shared workspace select default
terraform -chdir=stacks/shared plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -out=shared.tfplan
terraform -chdir=stacks/shared show shared.tfplan
```

Review the proposed registry, subscription tier and region. If a registry already exists, [resolve ownership](Configuration.md) first. Applying the reviewed plan creates resources that can incur charges.

```sh
terraform -chdir=stacks/shared apply shared.tfplan
terraform -chdir=stacks/shared output -raw image_repository
```

## 4. Bootstrap an environment

```sh
TARGET=dev
terraform -chdir=stacks/environment init -lockfile=readonly
terraform -chdir=stacks/environment workspace select -or-create "$TARGET"
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file="../../environments/$TARGET.tfvars" \
  -out="$TARGET.tfplan"
terraform -chdir=stacks/environment show "$TARGET.tfplan"
```

Check every resource and its cost before running the following command. The first deployment includes a placeholder site, project, VPC, managed PostgreSQL and Valkey, firewall rules and a private Space. The database clusters start billing at this stage.

```sh
terraform -chdir=stacks/environment apply "$TARGET.tfplan"
terraform -chdir=stacks/environment output
```

## 5. Connect runtime secrets and activate the release

Configure [Doppler](Security.md) against the new app. Publish a tested image to the repository returned by `image_repository`. Use an existing pipeline or the [image example](Operations.md). Wait for the Doppler redeployment to finish.

```sh
cp -n "environments/$TARGET.auto.tfvars.example" "environments/$TARGET.auto.tfvars"
```

Replace the example tag with the exact published tag in the new file. Set `bootstrap = false`. For a different application, adapt `environments/workload.tfvars.example` in the same override, keeping a single assignment per variable.

```sh
terraform -chdir=stacks/environment workspace select "$TARGET"
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file="../../environments/$TARGET.tfvars" \
  -var-file="../../environments/$TARGET.auto.tfvars" \
  -out="$TARGET.tfplan"
terraform -chdir=stacks/environment show "$TARGET.tfplan"
```

Check the image, static branch, migration and probe settings. After approval, apply **this saved plan**.

```sh
terraform -chdir=stacks/environment apply "$TARGET.tfplan"
terraform -chdir=stacks/environment output
```

Inspect the deployment and check the returned `app_url` and `probe_paths`. For future releases keep the activation file, update the tag and repeat step 5. Never reuse an earlier saved plan. For Prod repeat steps 4 and 5 with `TARGET=prod`, its own secrets and the tested image. Retain the state. Remove old plan files after use.
