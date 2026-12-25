terraform {
  required_version = ">= 1.12.0, < 2.0.0"

  required_providers {
    digitalocean = {
      source  = "digitalocean/digitalocean"
      version = "2.114.0"
    }
  }
}

provider "digitalocean" {}
