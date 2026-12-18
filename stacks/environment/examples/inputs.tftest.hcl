# The CLI passes the actual environment files with -var-file. Only the expected
# profile belongs to this test, so no test-level variables replace their values.
mock_provider "digitalocean" {}

variable "profile" {
  type = string
}

run "example" {
  command = plan

  assert {
    condition = (
      output.bucket_name == "${var.common.name}-${var.environment.name}-reports" &&
      output.bootstrap == (var.profile == "bootstrap") &&
      length(terraform_data.live) == (var.profile == "bootstrap" ? 0 : 1)
    )
    error_message = "The example must plan its own data store and the expected bootstrap or live mode."
  }

  assert {
    condition = var.profile == "bootstrap" ? var.image_tag == null : (
      var.workload.worker_enabled == (var.profile != "web-api") &&
      var.workload.worker_probe_enabled == contains(["marea", "workload"], var.profile) &&
      var.workload.migration_enabled == contains(["marea", "workload"], var.profile) &&
      var.workload.job_enabled == contains(["marea", "queue"], var.profile)
    )
    error_message = "The example must enable exactly the intended worker, migration and maintenance tasks."
  }

  assert {
    condition     = var.uptime_enabled == (var.profile == "queue") && length(var.alert_emails) == 0
    error_message = "Only the queue example enables external Uptime, and no example sends alerts."
  }

  assert {
    condition = var.profile == "bootstrap" ? true : (
      var.workload.api_port == (var.profile == "workload" ? 9000 : 8080) &&
      join(",", output.probe_paths) == {
        marea    = "/healthz,/api/readyz"
        web-api  = "/api/live,/api/ready"
        queue    = "/api/live,/api/ready"
        workload = "/v1/status/live,/v1/status/ready"
      }[var.profile]
    )
    error_message = "Public probes must match the selected application."
  }
}
