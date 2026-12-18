# Run with TF_WORKSPACE=dev. No external API or credentials are needed.
mock_provider "digitalocean" {}

variables {
  common      = { name = "demo-platform", region = "fra1", repository = "example-owner/example-project", registry_name = "demo-images" }
  environment = { name = "dev", branch = "main", cidr = "10.42.0.0/20" }
}

run "bootstrap_data_plane" {
  command = plan
  assert {
    condition     = output.bootstrap && output.bucket_name == "demo-platform-dev-reports" && output.postgres_name == "demo-platform-dev-pg" && output.valkey_name == "demo-platform-dev-kv"
    error_message = "Data resources must belong to this environment and use predictable names."
  }
  assert {
    condition     = output.uptime_check_id == null && length(terraform_data.live) == 0
    error_message = "Bootstrap must not create application probes or activate the release sentinel."
  }
}

run "activate_tagged_build" {
  command = plan
  variables {
    bootstrap      = false
    image_tag      = "sha-0123456789ab"
    uptime_enabled = true
    app_egress_ips = ["10.42.0.15"]
  }
  assert {
    condition     = !output.bootstrap && length(terraform_data.live) == 1
    error_message = "Activation must install the downgrade sentinel."
  }
}

run "prevent_state_mixups" {
  command = plan
  variables {
    environment = { name = "prod", branch = "main", cidr = "10.43.0.0/20" }
  }
  expect_failures = [var.environment]
}

run "reject_public_subnet" {
  command = plan
  variables {
    environment = { name = "dev", branch = "main", cidr = "8.8.8.0/24" }
  }
  expect_failures = [var.environment]
}

run "reject_wrong_private_source" {
  command = plan
  variables {
    app_egress_ips = ["10.43.0.2"]
  }
  expect_failures = [var.app_egress_ips]
}

run "reject_unpinned_activation" {
  command = plan
  variables {
    bootstrap = false
    image_tag = "latest"
  }
  expect_failures = [var.image_tag]
}

run "reject_missing_tag" {
  command = plan
  variables {
    bootstrap = false
  }
  expect_failures = [var.image_tag]
}

run "custom_stack_routes" {
  command = plan
  variables {
    bootstrap = false
    image_tag = "release-42"
    workload = {
      api_prefix      = "/v1"
      liveness_path   = "/v1/live"
      readiness_path  = "/v1/ready"
      monitoring_path = "/v1/status"
      job_enabled     = false
    }
  }
  assert {
    condition     = join(",", output.probe_paths) == "/v1/live,/v1/status"
    error_message = "The root must expose custom verification paths through its public interface."
  }
}
