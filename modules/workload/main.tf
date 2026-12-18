variable "name" { type = string }
variable "project_id" { type = string }
variable "vpc_id" { type = string }
variable "app_region" { type = string }
variable "bootstrap" { type = bool }
variable "source_repo" { type = string }
variable "source_dir" { type = string }
variable "branch" { type = string }
variable "bucket_name" { type = string }
variable "bucket_region" { type = string }
variable "registry_name" {
  type        = string
  default     = null
  description = "Specify the registry name only for a team using multiple registries."
}
variable "image_name" { type = string }
variable "image_tag" { type = string }
variable "api_size" { type = string }
variable "api_instances" { type = number }
variable "worker_size" { type = string }
variable "job_size" { type = string }
locals {
  live = var.bootstrap ? [] : [true]
  jobs = var.bootstrap ? [] : concat(
    var.workload.migration_enabled ? [{ name = "migrate", kind = "PRE_DEPLOY", command = var.workload.commands.migrate }] : [],
    var.workload.job_enabled ? [{ name = "maintenance", kind = "POST_DEPLOY", command = var.workload.commands.job }] : []
  )

  # The example exposes an alias under its API prefix. Other contracts default to their readiness endpoint.
  monitoring_path = coalesce(var.workload.monitoring_path,
    var.workload.api_prefix == "/api" && var.workload.readiness_path == "/readyz" ? "/api/readyz" : var.workload.readiness_path
  )
  api_routes = distinct(concat([var.workload.api_prefix], [
    for path in [var.workload.readiness_path, var.workload.liveness_path, local.monitoring_path] :
    path if !startswith(path, "${var.workload.api_prefix}/")
  ]))
  routes = var.bootstrap ? [] : concat(
    [for path in local.api_routes : { path = path, name = "api" }],
    [{ path = "/", name = "web" }]
  )
  # Only non-secret settings belong in component envs. Doppler owns app-level secrets.
  runtime = {
    SPACES_BUCKET = var.bucket_name
    SPACES_REGION = var.bucket_region
  }
}

resource "digitalocean_app" "this" {
  project_id = var.project_id

  spec {
    name   = var.name
    region = var.app_region

    vpc {
      id = var.vpc_id
    }

    static_site {
      name           = "web"
      source_dir     = var.source_dir
      build_command  = var.bootstrap ? "mkdir -p placeholder && printf '<!doctype html><title>Preparing application</title>' > placeholder/index.html" : var.workload.commands.web
      output_dir     = var.bootstrap ? "placeholder" : var.workload.output_dir
      index_document = "index.html"
      github {
        repo           = var.source_repo
        branch         = var.branch
        deploy_on_push = false
      }
    }

    dynamic "service" {
      for_each = local.live
      content {
        name               = "api"
        http_port          = var.workload.api_port
        instance_count     = var.api_instances
        instance_size_slug = var.api_size
        run_command        = var.workload.commands.api

        image {
          registry_type = "DOCR"
          registry      = var.registry_name
          repository    = var.image_name
          tag           = var.image_tag
          deploy_on_push {
            enabled = false
          }
        }

        dynamic "env" {
          for_each = local.runtime
          content {
            key   = env.key
            value = env.value
            type  = "GENERAL"
            scope = "RUN_TIME"
          }
        }

        health_check {
          http_path             = var.workload.readiness_path
          initial_delay_seconds = 10
          period_seconds        = 15
          timeout_seconds       = 5
          success_threshold     = 1
          failure_threshold     = 3
        }

        liveness_health_check {
          http_path             = var.workload.liveness_path
          initial_delay_seconds = 20
          period_seconds        = 30
          timeout_seconds       = 5
          failure_threshold     = 3
        }
      }
    }

    dynamic "worker" {
      for_each = var.workload.worker_enabled ? local.live : []
      content {
        name               = "worker"
        instance_count     = 1
        instance_size_slug = var.worker_size
        run_command        = var.workload.commands.worker

        image {
          registry_type = "DOCR"
          registry      = var.registry_name
          repository    = var.image_name
          tag           = var.image_tag
          deploy_on_push {
            enabled = false
          }
        }

        dynamic "env" {
          for_each = merge(local.runtime, var.workload.worker_probe_enabled ? { PORT = tostring(var.workload.worker_port) } : {})
          content {
            key   = env.key
            value = env.value
            type  = "GENERAL"
            scope = "RUN_TIME"
          }
        }

        dynamic "liveness_health_check" {
          for_each = var.workload.worker_probe_enabled ? [true] : []
          content {
            http_path             = var.workload.worker_liveness_path
            port                  = var.workload.worker_port
            initial_delay_seconds = 20
            period_seconds        = 30
            timeout_seconds       = 5
            failure_threshold     = 3
          }
        }
      }
    }

    dynamic "job" {
      for_each = local.jobs
      content {
        name               = job.value.name
        kind               = job.value.kind
        instance_count     = 1
        instance_size_slug = var.job_size
        run_command        = job.value.command

        image {
          registry_type = "DOCR"
          registry      = var.registry_name
          repository    = var.image_name
          tag           = var.image_tag
          deploy_on_push {
            enabled = false
          }
        }

        dynamic "env" {
          for_each = job.value.kind == "POST_DEPLOY" ? local.runtime : {}
          content {
            key   = env.key
            value = env.value
            type  = "GENERAL"
            scope = "RUN_TIME"
          }
        }
      }
    }

    dynamic "ingress" {
      for_each = local.live
      content {
        dynamic "rule" {
          for_each = local.routes
          content {
            component {
              name                 = rule.value.name
              preserve_path_prefix = true
            }
            match {
              path {
                prefix = rule.value.path
              }
            }
          }
        }
      }
    }
  }

  lifecycle {
    # Preserve values synchronized by Doppler, including during image release changes.
    ignore_changes = [spec[0].env]
    precondition {
      condition     = var.bootstrap || can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$", var.image_tag))
      error_message = "Provide an explicit DOCR image tag before activating workloads."
    }
  }
}

output "app_id" { value = digitalocean_app.this.id }
output "app_url" { value = digitalocean_app.this.default_ingress }

output "monitoring_path" { value = local.monitoring_path }
output "probe_paths" { value = distinct([var.workload.liveness_path, local.monitoring_path]) }
