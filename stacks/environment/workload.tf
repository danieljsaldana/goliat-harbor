variable "workload" {
  description = "Application contract independent of the selected image, GitHub source and infrastructure sizing. Omitted values use the example conventions."
  nullable    = false
  default     = {}
  type = object({
    api_port             = optional(number)
    api_prefix           = optional(string)
    readiness_path       = optional(string)
    liveness_path        = optional(string)
    monitoring_path      = optional(string)
    output_dir           = optional(string)
    worker_enabled       = optional(bool)
    worker_probe_enabled = optional(bool)
    worker_port          = optional(number)
    worker_liveness_path = optional(string)
    migration_enabled    = optional(bool)
    job_enabled          = optional(bool)
    commands = optional(object({
      web     = optional(string)
      api     = optional(string)
      worker  = optional(string)
      migrate = optional(string)
      job     = optional(string)
    }))
  })
}
