variable "name" { type = string }
variable "environment" { type = string }
variable "region" { type = string }
variable "cidr" { type = string }

resource "digitalocean_project" "this" {
  name        = var.name
  description = "Isolated application and data services for ${var.name}"
  environment = var.environment == "prod" ? "Production" : "Development"
  purpose     = "Web Application"
}

resource "digitalocean_vpc" "this" {
  name     = var.name
  region   = var.region
  ip_range = var.cidr
}

output "project_id" { value = digitalocean_project.this.id }
output "vpc_id" { value = digitalocean_vpc.this.id }
output "app_region" {
  value = {
    ams3 = "ams", fra1 = "fra", nyc1 = "nyc", sfo3 = "sfo", sgp1 = "sgp"
  }[var.region]
}
