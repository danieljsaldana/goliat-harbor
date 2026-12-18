# Use the matching Terraform workspace and a dedicated, non-overlapping VPC.
environment = {
  name   = "dev"
  cidr   = "10.42.0.0/20"
  branch = "main"

  # Each enabled worker or deployment job uses one instance of its chosen size.
  api_size      = "apps-s-1vcpu-0.5gb"
  api_instances = 1
  worker_size   = "apps-s-1vcpu-0.5gb"
  job_size      = "apps-s-1vcpu-0.5gb"

  # modules/storage pins PostgreSQL 18 and Valkey 8. Sizes are per node.
  postgres_size  = "db-s-1vcpu-1gb"
  postgres_nodes = 1
  valkey_size    = "db-intel-1vcpu-1gb"
  valkey_nodes   = 1
}
