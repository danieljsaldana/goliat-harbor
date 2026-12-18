mock_provider "digitalocean" {}

variables {
  name            = "demo-platform-dev"
  project_id      = "10000000-0000-4000-8000-000000000001"
  vpc_id          = "10000000-0000-4000-8000-000000000002"
  region          = "fra1"
  allowed_sources = ["10.42.0.10", "10.42.0.11"]
  postgres_size   = "db-s-1vcpu-1gb"
  postgres_nodes  = 1
  valkey_size     = "db-intel-1vcpu-1gb"
  valkey_nodes    = 1
}

run "separate_clusters_trusted_sources_and_private_reports" {
  command = plan
  module {
    source = "../../modules/storage"
  }
  assert {
    condition = (
      digitalocean_database_cluster.this["pg"].engine == "pg" &&
      digitalocean_database_cluster.this["valkey"].engine == "valkey" &&
      alltrue([for db in digitalocean_database_cluster.this : db.private_network_uuid == var.vpc_id && db.project_id == var.project_id]) &&
      length(digitalocean_database_firewall.this) == 2 &&
      alltrue([for fw in digitalocean_database_firewall.this :
        toset([for r in fw.rule : r.value if r.type == "ip_addr"]) == var.allowed_sources
      ])
    )
    error_message = "Both clusters need explicit VPC membership and the same trusted private sources."
  }
  assert {
    condition     = digitalocean_spaces_bucket.reports.acl == "private" && !digitalocean_spaces_bucket.reports.force_destroy
    error_message = "Reports must be private and non-empty buckets protected."
  }
}

run "no_worldwide_access" {
  command = plan
  module {
    source = "../../modules/storage"
  }
  variables {
    allowed_sources = ["0.0.0.0/0"]
  }
  expect_failures = [var.allowed_sources]
}

run "no_empty_firewalls" {
  command = plan
  module {
    source = "../../modules/storage"
  }
  variables {
    allowed_sources = []
  }
  expect_failures = [var.allowed_sources]
}
