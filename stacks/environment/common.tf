# Keep this contract identical in both roots. .auto.tfvars files replace the whole object.
variable "common" {
  description = "Installation identity, GitHub source and account-level registry settings."
  nullable    = false
  type = object({
    name                = string
    repository          = string
    region              = string
    registry_name       = string
    registry_tier       = optional(string, "starter")
    image_name          = optional(string, "marea")
    source_dir          = optional(string, "apps/marea")
    multiple_registries = optional(bool, false)
  })

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,18}[a-z0-9]$", var.common.name)) && can(regex("^[a-z][a-z0-9-]{1,38}[a-z0-9]$", var.common.registry_name))
    error_message = "Use globally unique lowercase slugs, 3–20 characters for name and 3–40 for registry_name."
  }
  validation {
    condition     = can(regex("^[A-Za-z0-9-]+/[A-Za-z0-9_.-]+$", var.common.repository)) && can(regex("^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$", var.common.source_dir))
    error_message = "Use a GitHub owner/repository and a relative source directory without traversal."
  }
  validation {
    condition     = contains(["ams3", "fra1", "nyc1", "sfo3", "sgp1"], var.common.region)
    error_message = "Select one of the tested region mappings ams3, fra1, nyc1, sfo3 or sgp1. Confirm account availability before provisioning."
  }
  validation {
    condition     = contains(["starter", "basic", "professional"], var.common.registry_tier) && can(regex("^[a-z0-9]+([._-][a-z0-9]+)*$", var.common.image_name))
    error_message = "Select starter, basic or professional and a lowercase DOCR repository name."
  }
}
