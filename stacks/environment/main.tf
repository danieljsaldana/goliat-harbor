locals {
  name = "${var.common.name}-${var.environment.name}"
}

# Returning a live environment to placeholder mode would remove its workloads.
# The sentinel protects against an accidentally omitted activation override.
resource "terraform_data" "live" {
  count = var.bootstrap ? 0 : 1
  input = var.environment.name
  lifecycle {
    prevent_destroy = true
  }
}

module "network" {
  source      = "../../modules/network"
  name        = local.name
  environment = var.environment.name
  region      = var.common.region
  cidr        = var.environment.cidr
}

module "storage" {
  source          = "../../modules/storage"
  name            = local.name
  project_id      = module.network.project_id
  vpc_id          = module.network.vpc_id
  region          = var.common.region
  allowed_sources = length(var.app_egress_ips) > 0 ? var.app_egress_ips : toset([var.environment.cidr])
  postgres_size   = var.environment.postgres_size
  postgres_nodes  = var.environment.postgres_nodes
  valkey_size     = var.environment.valkey_size
  valkey_nodes    = var.environment.valkey_nodes
}

module "workload" {
  source        = "../../modules/workload"
  workload      = var.workload
  name          = local.name
  project_id    = module.network.project_id
  vpc_id        = module.network.vpc_id
  app_region    = module.network.app_region
  bootstrap     = var.bootstrap
  source_repo   = var.common.repository
  source_dir    = var.common.source_dir
  branch        = var.environment.branch
  registry_name = var.common.multiple_registries ? var.common.registry_name : null
  image_name    = var.common.image_name
  image_tag     = var.image_tag
  bucket_region = var.common.region
  bucket_name   = module.storage.bucket_name
  api_size      = var.environment.api_size
  api_instances = var.environment.api_instances
  worker_size   = var.environment.worker_size
  job_size      = var.environment.job_size

  # Wait for the trusted sources as well as bucket creation before running migrations.
  depends_on = [module.storage]
}

module "monitoring" {
  source          = "../../modules/monitoring"
  name            = local.name
  app_url         = module.workload.app_url
  monitoring_path = module.workload.monitoring_path
  enabled         = var.uptime_enabled && !var.bootstrap
  alert_emails    = var.alert_emails
}
