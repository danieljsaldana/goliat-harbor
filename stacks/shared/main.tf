module "registry" {
  source = "../../modules/registry"
  name   = var.common.registry_name
  region = var.common.region
  tier   = var.common.registry_tier
}

output "registry_name" {
  value = module.registry.name
}

output "registry_endpoint" {
  value = module.registry.endpoint
}

output "image_repository" {
  description = "Push one multi-command container image and promote the same revision between environments."
  value       = "registry.digitalocean.com/${module.registry.name}/${var.common.image_name}"
}
