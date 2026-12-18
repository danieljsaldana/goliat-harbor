# Size the database and app to fit the workload before enabling production.
environment = {
  name           = "prod"
  cidr           = "10.43.0.0/20"
  branch         = "main"
  api_size       = "apps-s-1vcpu-1gb"
  api_instances  = 2
  postgres_size  = "db-s-2vcpu-4gb"
  postgres_nodes = 2
}
