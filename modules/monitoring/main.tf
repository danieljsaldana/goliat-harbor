variable "monitoring_path" {
  type    = string
  default = "/api/readyz"
}
variable "name" { type = string }
variable "app_url" { type = string }
variable "enabled" { type = bool }
variable "alert_emails" { type = set(string) }

# HTTPS checks are independent of App Platform's readiness and liveness probes.
resource "digitalocean_uptime_check" "readiness" {
  count   = var.enabled ? 1 : 0
  name    = "${var.name}-ready"
  type    = "https"
  target  = "${trimsuffix(var.app_url, "/")}${var.monitoring_path}"
  enabled = true
  regions = ["eu_west", "us_east"]
}

resource "digitalocean_uptime_alert" "unavailable" {
  count      = var.enabled && length(var.alert_emails) > 0 ? 1 : 0
  name       = "${var.name}-down"
  check_id   = digitalocean_uptime_check.readiness[0].id
  type       = "down_global"
  period     = "5m"
  comparison = "less_than"
  threshold  = 1

  notifications {
    email = sort(tolist(var.alert_emails))
  }
}

output "uptime_check_id" {
  value = one(digitalocean_uptime_check.readiness[*].id)
}
