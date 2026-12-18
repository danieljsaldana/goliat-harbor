variable "workload" {
  description = "Web build, API routing, container commands and optional processes."
  nullable    = false
  default     = {}
  type = object({
    api_port             = optional(number, 8080)
    api_prefix           = optional(string, "/api")
    readiness_path       = optional(string, "/readyz")
    liveness_path        = optional(string, "/healthz")
    monitoring_path      = optional(string)
    output_dir           = optional(string, "dist")
    worker_enabled       = optional(bool, true)
    worker_probe_enabled = optional(bool, true)
    worker_port          = optional(number, 8080)
    worker_liveness_path = optional(string, "/healthz")
    migration_enabled    = optional(bool, true)
    job_enabled          = optional(bool, true)
    commands = optional(object({
      web     = optional(string, "npm ci --ignore-scripts && npm run build:web")
      api     = optional(string, "npm run start:api")
      worker  = optional(string, "npm run start:worker")
      migrate = optional(string, "npm run migrate")
      job     = optional(string, "npm run job")
    }), {})
  })

  validation {
    condition = alltrue([for port in [var.workload.api_port, var.workload.worker_port] :
      port == floor(port) && port > 0 && port <= 65535
    ])
    error_message = "Use integer API and worker ports from 1 to 65535."
  }
  validation {
    condition = alltrue([for path in [
      var.workload.api_prefix, var.workload.readiness_path,
      var.workload.liveness_path, var.workload.worker_liveness_path,
      coalesce(var.workload.monitoring_path, var.workload.readiness_path)
      ] : can(regex("^(/[a-zA-Z0-9._~-]+)+$", path)) &&
      !contains(split("/", path), "..") && !contains(split("/", path), ".")
    ])
    error_message = "Use absolute HTTP paths without queries or traversal. Reserve the root path for the website."
  }
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*$", var.workload.output_dir)) && !contains(split("/", var.workload.output_dir), "..") && !contains(split("/", var.workload.output_dir), ".")
    error_message = "Use a dedicated relative web build directory such as dist or build/public."
  }
}
