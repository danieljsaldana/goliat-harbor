import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import harbor as cli
from scripts.build_site import render_index
from scripts.package_terraform import permitted
from scripts.sync_wiki import render


class TemplateTests(unittest.TestCase):
    def test_offline_star_snapshot(self):
        html = (cli.ROOT / "site/index.html").read_text(encoding="utf-8")
        data = {"repository": "danieljsaldana/goliat-harbor", "stars": 1234, "checked_at": "2026-01-02T03:04:05Z"}
        page = render_index(html, data)
        self.assertEqual(page.count("<span data-star-count>1234</span>"), 2)
        self.assertIn('data-star-checked="2026-01-02T03:04:05Z"', page)
        self.assertIn('class="preview-note" hidden', page)
        preview = render_index(html, {**data, "live": False})
        self.assertNotIn('class="preview-note" hidden', preview)
        self.assertIn('data-star-live="false"', preview)
        for invalid in ({"stars": -1}, {"stars": True}, {"stars": "1"}, {"checked_at": "invalid"},
                        {"repository": "other/repo"}):
            with self.assertRaises(ValueError):
                render_index(html, {**data, **invalid})

    def test_isolation(self):
        with patch.dict("os.environ", {"TF_WORKSPACE": "prod", "TF_CLI_ARGS": "-destroy",
                                       "DIGITALOCEAN_TOKEN": "fixture-only", "DOPPLER_TOKEN": "unused"}):
            check = cli.terraform_env("dev", check=True)
            cloud = cli.terraform_env("dev")
            self.assertNotIn("DIGITALOCEAN_TOKEN", check)
            self.assertEqual(cloud["DIGITALOCEAN_TOKEN"], "fixture-only")
            self.assertNotIn("TF_WORKSPACE", cloud)
            self.assertNotIn("TF_CLI_ARGS", cloud)
            self.assertNotIn("DOPPLER_TOKEN", cloud)
            self.assertNotEqual(cli.terraform_env("prod")["TF_DATA_DIR"], cloud["TF_DATA_DIR"])
            self.assertNotEqual(check["TF_DATA_DIR"], cloud["TF_DATA_DIR"])

    def test_init(self):
        with tempfile.TemporaryDirectory() as d:
            config = Path(d)
            f = "common.auto.tfvars.example"
            (config / f).write_bytes((cli.CONFIG / f).read_bytes())
            with patch.object(cli, "CONFIG", config), patch.object(cli, "ROOT", config):
                with self.assertRaises(SystemExit):
                    cli.init_config("river", "bad/repo\\ninjected", "fra1", None)
                cli.init_config("river", "sample-org/sailing", "nyc1", None)
                text = (config / "common.auto.tfvars").read_text()
                for value in ("river-registry", "sample-org/sailing", "nyc1"):
                    self.assertIn(value, text)
                with self.assertRaises(SystemExit):
                    cli.init_config("river", "sample-org/sailing", "nyc1", None)

    def test_apply_requires_matching_receipt(self):
        with tempfile.TemporaryDirectory() as d, patch.object(cli, "LOCAL", Path(d)):
            path, receipt = cli.plan_paths("dev")
            path.write_bytes(b"fixture")
            info = {"sha256": cli.digest(path), "time": cli.time.time(),
                    "target": "dev", "inputs": cli.inputs("dev")}
            receipt.write_text(json.dumps(info))
            self.assertEqual(cli.reviewed("dev"), info)
            with self.assertRaises(SystemExit):
                cli.reviewed("prod")
            with patch.object(cli.time, "time", return_value=info["time"] + 3601):
                with self.assertRaises(SystemExit):
                    cli.reviewed("dev")
            path.write_bytes(b"tampered")
            with self.assertRaises(SystemExit):
                cli.reviewed("dev")

    def test_distribution_excludes_local_material(self):
        for name in ("stacks/shared/.terraform.lock.hcl", "environments/dev.tfvars", "modules/network/main.tf",
                     "stacks/environment/examples/inputs.tftest.hcl", "environments/prod.auto.tfvars.example",
                     "environments/bootstrap.tfvars.example", "environments/queue.tfvars.example",
                     "environments/web-api.tfvars.example"):
            self.assertTrue(permitted(name))
        for name in ("site/index.html", "apps/marea/package.json", ".env", "environments/dev.auto.tfvars",
                     "environments/web-api.tfvars", "environments/local.tfvars.example", "environments/prod.auto.tfvars",
                     "stacks/shared/terraform.tfstate", "stacks/environment/backend_override.tf",
                     ".harbor/prod.tfplan", "modules/registry/override.tf"):
            self.assertFalse(permitted(name), name)

    def test_wiki(self):
        rendered = dict(render("sample-org/sailing"))
        self.assertIn("https://github.com/sample-org/sailing/wiki/Terraform", rendered["Home.md"])
        self.assertGreaterEqual(len(rendered), 15)
        self.assertFalse(any("](./" in body for body in rendered.values()))

    def test_two_roots_share_identity_and_lock(self):
        for path in ["common.tf", ".terraform.lock.hcl"]:
            self.assertEqual((cli.stack_path("shared") / path).read_bytes(),
                             (cli.stack_path("dev") / path).read_bytes())

    def test_container_context_validation_before_registry_access(self):
        for context in ("../app", "/app", "HEAD:apps", "outside path"):
            with self.assertRaises(SystemExit):
                cli.publish_image("dev", context)
