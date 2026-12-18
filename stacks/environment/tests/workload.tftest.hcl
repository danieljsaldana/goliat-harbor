mock_provider "digitalocean" {}

variables {
  name          = "demo-dev"
  project_id    = "10000000-0000-4000-8000-000000000001"
  vpc_id        = "10000000-0000-4000-8000-000000000002"
  app_region    = "fra"
  source_repo   = "example-owner/example-project"
  source_dir    = "apps/marea"
  branch        = "main"
  image_name    = "marea"
  bucket_name   = "demo-dev-reports"
  bucket_region = "fra1"
  api_size      = "apps-s-1vcpu-1gb"
  api_instances = 1
  worker_size   = "apps-s-1vcpu-0.5gb"
  job_size      = "apps-s-1vcpu-0.5gb"
}

run "placeholder_has_no_runtime_dependency" {
  command = plan
  module {
    source = "../../modules/workload"
  }
  variables {
    bootstrap = true
    image_tag = null
  }
  assert {
    condition = (
      digitalocean_app.this.spec[0].static_site[0].output_dir == "placeholder" &&
      length(digitalocean_app.this.spec[0].job) == 0 &&
      length(digitalocean_app.this.spec[0].worker) == 0 &&
      length(digitalocean_app.this.spec[0].service) == 0
    )
    error_message = "Creating the app identity must not run a migration, API or worker."
  }
}

run "one_release_for_all_components" {
  command = plan
  module {
    source = "../../modules/workload"
  }
  variables {
    bootstrap = false
    image_tag = "sha-0123456789ab"
  }
  assert {
    condition = (
      digitalocean_app.this.spec[0].vpc[0].id == var.vpc_id &&
      digitalocean_app.this.spec[0].static_site[0].output_dir == "dist" &&
      !digitalocean_app.this.spec[0].static_site[0].github[0].deploy_on_push &&
      digitalocean_app.this.spec[0].service[0].health_check[0].http_path == "/readyz" &&
      digitalocean_app.this.spec[0].service[0].liveness_health_check[0].http_path == "/healthz" &&
      digitalocean_app.this.spec[0].worker[0].liveness_health_check[0].port == 8080
    )
    error_message = "VPC, trusted static build or probe configuration changed."
  }
  assert {
    condition = (
      digitalocean_app.this.spec[0].job[0].kind == "PRE_DEPLOY" &&
      digitalocean_app.this.spec[0].job[0].run_command == "npm run migrate" &&
      digitalocean_app.this.spec[0].job[1].kind == "POST_DEPLOY" &&
      digitalocean_app.this.spec[0].job[1].run_command == "npm run job" &&
      alltrue([for c in concat(
        digitalocean_app.this.spec[0].service,
        digitalocean_app.this.spec[0].worker,
        digitalocean_app.this.spec[0].job
        ) : c.image[0].registry_type == "DOCR" && c.image[0].tag == var.image_tag && c.image[0].repository == var.image_name && !c.image[0].deploy_on_push[0].enabled
      ])
    )
    error_message = "API, worker and deployment jobs must use a single manually promoted image."
  }
  assert {
    condition = (
      length(digitalocean_app.this.spec[0].env) == 0 &&
      alltrue([for component in concat(digitalocean_app.this.spec[0].service, digitalocean_app.this.spec[0].worker, digitalocean_app.this.spec[0].job) :
        alltrue([for setting in component.env : setting.type == "GENERAL" && setting.scope == "RUN_TIME" && contains(["SPACES_BUCKET", "SPACES_REGION", "PORT"], setting.key)])
      ])
    )
    error_message = "Only non-secret component metadata belongs in Terraform."
  }
  assert {
    condition = (
      digitalocean_app.this.spec[0].ingress[0].rule[0].match[0].path[0].prefix == "/api" &&
      digitalocean_app.this.spec[0].ingress[0].rule[0].component[0].preserve_path_prefix &&
      alltrue([for route in digitalocean_app.this.spec[0].ingress[0].rule : contains(["web", "api"], route.component[0].name)])
    )
    error_message = "Expose only the static website and API while preserving API route prefixes."
  }
}

run "custom_image_without_postdeploy" {
  command = plan
  module {
    source = "../../modules/workload"
  }
  variables {
    bootstrap  = false
    image_tag  = "release-42"
    image_name = "orders"
    source_dir = "apps/portal"
    workload = {
      api_prefix           = "/v1"
      api_port             = 9000
      readiness_path       = "/v1/status/ready"
      liveness_path        = "/v1/status/live"
      monitoring_path      = "/status"
      worker_port          = 9100
      worker_liveness_path = "/internal/alive"
      job_enabled          = false
      output_dir           = "build/public"
      commands = {
        web     = "npm ci && npm run export"
        api     = "/app/orders serve"
        worker  = "/app/orders consume"
        migrate = "/app/orders migrate"
      }
    }
  }
  assert {
    condition = (
      digitalocean_app.this.spec[0].static_site[0].source_dir == "apps/portal" &&
      digitalocean_app.this.spec[0].static_site[0].output_dir == "build/public" &&
      digitalocean_app.this.spec[0].static_site[0].build_command == "npm ci && npm run export" &&
      digitalocean_app.this.spec[0].service[0].image[0].repository == "orders" &&
      digitalocean_app.this.spec[0].service[0].run_command == "/app/orders serve" &&
      digitalocean_app.this.spec[0].service[0].http_port == 9000 &&
      digitalocean_app.this.spec[0].service[0].health_check[0].http_path == "/v1/status/ready" &&
      digitalocean_app.this.spec[0].service[0].liveness_health_check[0].http_path == "/v1/status/live" &&
      digitalocean_app.this.spec[0].worker[0].run_command == "/app/orders consume" &&
      digitalocean_app.this.spec[0].worker[0].liveness_health_check[0].port == 9100 &&
      digitalocean_app.this.spec[0].worker[0].liveness_health_check[0].http_path == "/internal/alive" &&
      length(digitalocean_app.this.spec[0].job) == 1 &&
      digitalocean_app.this.spec[0].job[0].run_command == "/app/orders migrate"
    )
    error_message = "The workload contract must allow a different application without editing Terraform."
  }
  assert {
    condition = (
      join(",", [for r in digitalocean_app.this.spec[0].ingress[0].rule : r.match[0].path[0].prefix]) == "/v1,/status,/" &&
      join(",", output.probe_paths) == "/v1/status/live,/status"
    )
    error_message = "Custom API and probe routes must reach the service without duplicate prefixes."
  }
}

run "api_and_web_only" {
  command = plan
  module {
    source = "../../modules/workload"
  }
  variables {
    bootstrap = false
    image_tag = "release-43"
    workload = {
      migration_enabled = false
      worker_enabled    = false
      job_enabled       = false
    }
  }
  assert {
    condition = (
      length(digitalocean_app.this.spec[0].worker) == 0 &&
      length(digitalocean_app.this.spec[0].job) == 0 &&
      length(digitalocean_app.this.spec[0].service) == 1
    )
    error_message = "A web and API installation must not create optional jobs or workers."
  }
}

run "reject_unsafe_routing" {
  command = plan
  module {
    source = "../../modules/workload"
  }
  variables {
    bootstrap = false
    image_tag = "release-43"
    workload  = { api_prefix = "/../admin" }
  }
  expect_failures = [var.workload]
}
