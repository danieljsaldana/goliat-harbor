mock_provider "digitalocean" {}

variables {
  common = {
    name          = "demo-platform"
    repository    = "example-owner/example-project"
    region        = "fra1"
    registry_name = "demo-images"
  }
}

run "single_image_repository" {
  command = plan
  assert {
    condition     = output.image_repository == "registry.digitalocean.com/demo-images/marea" && output.registry_name == "demo-images"
    error_message = "The publishing path must target the managed registry and a single application repository."
  }
}

run "reject_unknown_region" {
  command = plan
  variables {
    common = { name = "demo-platform", repository = "example-owner/example-project", region = "nyc3", registry_name = "demo-images" }
  }
  expect_failures = [var.common]
}

run "reject_arbitrary_source_path" {
  command = plan
  variables {
    common = { name = "demo-platform", repository = "example-owner/example-project", region = "fra1", registry_name = "demo-images", source_dir = "../other" }
  }
  expect_failures = [var.common]
}
