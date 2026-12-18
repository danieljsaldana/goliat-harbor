variable "name" { type = string }
variable "project_id" { type = string }
variable "vpc_id" { type = string }
variable "region" { type = string }
variable "allowed_sources" {
  type = set(string)
  validation {
    condition = length(var.allowed_sources) > 0 && alltrue([for source in var.allowed_sources :
      try(tonumber(split("/", source)[1]) >= 16, true) &&
      can(regex("^(10\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|192\\.168\\.)", cidrhost(strcontains(source, "/") ? source : "${source}/32", 0)))
    ])
    error_message = "Provide at least one private IPv4 address or private subnet /16 or smaller."
  }
}
variable "postgres_size" { type = string }
variable "postgres_nodes" { type = number }
variable "valkey_size" { type = string }
variable "valkey_nodes" { type = number }

# Managed DB credentials are provider-computed state. Isolate and encrypt state.
resource "digitalocean_database_cluster" "this" {
  for_each = {
    pg     = { version = "18", size = var.postgres_size, nodes = var.postgres_nodes }
    valkey = { version = "8", size = var.valkey_size, nodes = var.valkey_nodes }
  }

  name                 = "${var.name}-${each.key == "pg" ? "pg" : "kv"}"
  engine               = each.key
  version              = each.value.version
  region               = var.region
  size                 = each.value.size
  node_count           = each.value.nodes
  private_network_uuid = var.vpc_id
  project_id           = var.project_id

  lifecycle {
    prevent_destroy = true
  }
}

resource "digitalocean_database_firewall" "this" {
  for_each   = digitalocean_database_cluster.this
  cluster_id = each.value.id

  dynamic "rule" {
    for_each = var.allowed_sources
    content {
      type  = "ip_addr"
      value = rule.value
    }
  }
}

resource "digitalocean_spaces_bucket" "reports" {
  name          = "${var.name}-reports"
  region        = var.region
  acl           = "private"
  force_destroy = false

  lifecycle_rule {
    id                                     = "abort-unfinished-uploads"
    enabled                                = true
    abort_incomplete_multipart_upload_days = 7
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "digitalocean_project_resources" "reports" {
  project   = var.project_id
  resources = [digitalocean_spaces_bucket.reports.urn]
}

output "bucket_name" { value = digitalocean_spaces_bucket.reports.name }
output "postgres_name" { value = digitalocean_database_cluster.this["pg"].name }
output "valkey_name" { value = digitalocean_database_cluster.this["valkey"].name }
