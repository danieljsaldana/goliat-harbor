variable "name" { type = string }
variable "region" { type = string }
variable "tier" { type = string }

# DOCR is account-wide. Multiple apps can promote the same build by tag.
resource "digitalocean_container_registries" "this" {
  name                   = var.name
  region                 = var.region
  subscription_tier_slug = var.tier

  lifecycle {
    prevent_destroy = true
  }
}

output "name" {
  value = digitalocean_container_registries.this.name
}
output "endpoint" {
  value = digitalocean_container_registries.this.endpoint
}
