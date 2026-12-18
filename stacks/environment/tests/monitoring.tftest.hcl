mock_provider "digitalocean" {}

variables {
  app_url = "https://demo.example.com/"
  name    = "demo-dev"
}

run "external_probe_only" {
  command = plan
  module {
    source = "../../modules/monitoring"
  }
  variables {
    enabled      = true
    alert_emails = []
  }
  assert {
    condition     = digitalocean_uptime_check.readiness[0].target == "https://demo.example.com/api/readyz" && length(digitalocean_uptime_alert.unavailable) == 0
    error_message = "The HTTPS readiness check must be able to run without notifying anyone."
  }
}

run "explicit_recipients" {
  command = plan
  module {
    source = "../../modules/monitoring"
  }
  variables {
    enabled      = true
    alert_emails = ["ops@example.com"]
  }
  assert {
    condition     = digitalocean_uptime_alert.unavailable[0].type == "down_global" && digitalocean_uptime_alert.unavailable[0].period == "5m"
    error_message = "Only sustained global failures should notify opted-in recipients."
  }
}

run "use_application_monitoring_path" {
  command = plan
  module {
    source = "../../modules/monitoring"
  }
  variables {
    enabled         = true
    alert_emails    = []
    monitoring_path = "/v1/status"
  }
  assert {
    condition     = digitalocean_uptime_check.readiness[0].target == "https://demo.example.com/v1/status"
    error_message = "Uptime must follow the configured route."
  }
}
