variable "environment" {
  description = "Deploy one workspace per environment, with non-overlapping VPC ranges."
  nullable    = false
  type = object({
    name           = string
    cidr           = string
    branch         = string
    api_size       = optional(string, "apps-s-1vcpu-0.5gb")
    api_instances  = optional(number, 1)
    worker_size    = optional(string, "apps-s-1vcpu-0.5gb")
    job_size       = optional(string, "apps-s-1vcpu-0.5gb")
    postgres_size  = optional(string, "db-s-1vcpu-1gb")
    postgres_nodes = optional(number, 1)
    valkey_size    = optional(string, "db-intel-1vcpu-1gb")
    valkey_nodes   = optional(number, 1)
  })
  validation {
    condition     = terraform.workspace == var.environment.name
    error_message = "Select the matching dev or prod workspace. Each environment requires its own state."
  }
  validation {
    condition     = contains(["dev", "prod"], var.environment.name) && can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]*(/[A-Za-z0-9_.-]+)*$", var.environment.branch))
    error_message = "Choose dev or prod and a GitHub branch."
  }
  validation {
    condition = try(
      can(cidrnetmask(var.environment.cidr)) &&
      tonumber(split("/", var.environment.cidr)[1]) >= 16 &&
      tonumber(split("/", var.environment.cidr)[1]) <= 24 &&
      cidrhost(var.environment.cidr, 0) == split("/", var.environment.cidr)[0] &&
      can(regex("^(10\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|192\\.168\\.)", var.environment.cidr)), false
    )
    error_message = "Provide a canonical RFC 1918 IPv4 range from /16 to /24 that is unused in the team."
  }
  validation {
    condition = (alltrue([for n in [var.environment.postgres_nodes, var.environment.valkey_nodes] : contains([1, 2, 3], n)]) &&
      var.environment.api_instances >= 1 && floor(var.environment.api_instances) == var.environment.api_instances &&
    (var.environment.api_instances == 1 || !contains(["apps-s-1vcpu-0.5gb", "apps-s-1vcpu-1gb-fixed"], var.environment.api_size)))
    error_message = "Use 1–3 database nodes and a positive whole API count. Fixed App Platform sizes require one instance."
  }
}

variable "app_egress_ips" {
  type        = set(string)
  default     = []
  nullable    = false
  description = "Optional narrower trusted sources from App Platform's VPC networking panel."
  validation {
    condition = alltrue([for ip in var.app_egress_ips : try(
    cidrhost("${ip}/${split("/", var.environment.cidr)[1]}", 0) == cidrhost(var.environment.cidr, 0), false)])
    error_message = "Each app egress address must be an IPv4 address in this environment's VPC."
  }
}

variable "bootstrap" {
  description = "Deploy a placeholder static site before configuring Doppler and activating workloads."
  type        = bool
  default     = true
  nullable    = false
}

variable "image_tag" {
  description = "Release-specific tag in the shared registry. Use the same image for each container."
  type        = string
  default     = null
  validation {
    condition = var.bootstrap ? var.image_tag == null : (
      can(regex("^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$", var.image_tag)) &&
      !contains(["latest", "main", "dev", "prod"], try(lower(var.image_tag), ""))
    )
    error_message = "Leave image_tag null during bootstrap, then provide an immutable release tag for live mode."
  }
}

variable "uptime_enabled" {
  type     = bool
  default  = false
  nullable = false
}

variable "alert_emails" {
  description = "Optional recipients for sustained external readiness failures."
  type        = set(string)
  default     = []
  nullable    = false
  validation {
    condition     = (length(var.alert_emails) == 0 || var.uptime_enabled) && alltrue([for email in var.alert_emails : can(regex("^[^ @]+@[^ @]+[.][^ @]+$", email))])
    error_message = "Enable Uptime and supply valid alert email addresses."
  }
}
