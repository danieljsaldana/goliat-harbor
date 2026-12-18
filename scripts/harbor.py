#!/usr/bin/env python3
"""Developer entrypoint for Goliat Harbor. No cloud calls in init, check, site or demo."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlparse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "environments"
LOCAL = ROOT / ".harbor"
APP = ROOT / "apps" / "marea"
TARGETS = ("shared", "dev", "prod")
ENVIRONMENTS = TARGETS[1:]


def fail(message):
    raise SystemExit(message)


def run(*args, cwd=ROOT, env=None, capture=False, **kwargs):
    result = subprocess.run(
        args, check=True, cwd=cwd, env=env,
        stdout=subprocess.PIPE if capture else kwargs.pop("stdout", None), **kwargs
    )
    return result.stdout.decode().strip() if capture else None


def local_env():
    # Build tools and tests never need application or provider credentials.
    allowed = {"PATH", "HOME", "USER", "TMPDIR", "LANG", "LC_ALL", "TERM",
               "SYSTEMROOT", "TF_PLUGIN_CACHE_DIR", "SSL_CERT_FILE", "CI"}
    return {k: v for k, v in os.environ.items() if k in allowed}


def init_config(name, repository, region, registry):
    dest = CONFIG / "common.auto.tfvars"
    if dest.exists():
        fail(f"{dest.name} already exists. Edit it directly.")
    if not repository:
        url = run("git", "remote", "get-url", "origin", capture=True)
        match = re.fullmatch(r"(?:git@github\.com:|https://github\.com/)([^/]+/[^/]+?)(?:\.git)?", url)
        if not match:
            fail("Use --repository owner/repository with your GitHub source.")
        repository = match.group(1)
    if not re.fullmatch(r"[a-zA-Z0-9-]+/[a-zA-Z0-9_.-]+", repository) or repository.endswith("/.."):
        fail("Expected --repository owner/repository.")
    if repository == "example-owner/example-project":
        fail("Expected --repository owner/repository.")
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,18}[a-z0-9]", name):
        fail("Choose 3 to 20 lower-case letters, digits or internal hyphens.")
    registry = registry or name + "-registry"
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,38}[a-z0-9]", registry) or not re.fullmatch(r"[a-z]{3}\d+", region):
        fail("Check --registry or --region.")
    template = (CONFIG / "common.auto.tfvars.example").read_text()
    values = {"harbor-demo-registry": registry, "harbor-demo": name,
              "example-owner/example-project": repository, "fra1": region}
    rendered = re.sub(r'"([^"]+)"', lambda m: json.dumps(values.get(m[1], m[1])), template)
    with dest.open("x") as f:
        f.write(rendered)
    print(f"Created {dest.relative_to(ROOT)}. Review names, source and region before planning.")


def config_paths(target):
    names = ["common"] + ([target] if target != "shared" else [])
    files = []
    for name in names:
        files.append(CONFIG / f"{name}.tfvars")
        override = CONFIG / f"{name}.auto.tfvars"
        if override.exists():
            files.append(override)
    return files


def stack_path(target):
    return ROOT / "stacks" / ("shared" if target == "shared" else "environment")


def terraform_env(target, check=False):
    env = local_env()
    # Do not inherit workspaces, TF_CLI_ARGS or arbitrary TF_VAR_* injection.
    if not check:
        for key, value in os.environ.items():
            if key in {"DIGITALOCEAN_TOKEN", "SPACES_ACCESS_KEY_ID", "SPACES_SECRET_ACCESS_KEY"} or key.startswith(
                ("AWS_", "TF_HTTP_", "TF_TOKEN_", "TF_CLOUD_")
            ):
                env[key] = value
    env["TF_DATA_DIR"] = str(LOCAL / ("check" if check else "terraform") / target)
    env["TF_IN_AUTOMATION"] = "true"
    return env


def terraform(target, *args, check=False, capture=False):
    directory = stack_path(target)
    return run("terraform", *args, cwd=directory, env=terraform_env(target, check), capture=capture)


def select(target, create):
    if not (CONFIG / "common.auto.tfvars").exists():
        fail("Configure your own names and GitHub source with ./harbor init first.")
    terraform(target, "init", "-input=false", "-lockfile=readonly")
    workspace = "default" if target == "shared" else target
    flag = ["-or-create"] if create else []
    terraform(target, "workspace", "select", *flag, workspace)
    if terraform(target, "workspace", "show", capture=True) != workspace:
        fail("Unexpected Terraform workspace.")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inputs(target):
    files = config_paths(target) + list(stack_path(target).glob("*.tf"))
    files.extend([stack_path(target) / ".terraform.lock.hcl", ROOT / ".terraform-version"])
    files.extend((ROOT / "modules").rglob("*.tf"))
    return {str(p.relative_to(ROOT)): digest(p) for p in sorted(files)}


def plan_paths(target):
    return LOCAL / f"{target}.tfplan", LOCAL / f"{target}.review.json"


def plan(target, drift=False):
    select(target, create=not drift)
    opts = ["plan", "-input=false", "-lock-timeout=60s"]
    opts.extend("-var-file=" + str(p) for p in config_paths(target))
    if drift:
        terraform(target, *opts, "-detailed-exitcode")
        return
    path, receipt = plan_paths(target)
    receipt.unlink(missing_ok=True)
    path.unlink(missing_ok=True)
    before = inputs(target)
    terraform(target, *opts, "-out=" + str(path))
    if before != inputs(target):
        fail("Configuration changed while planning. Plan again.")
    info = {"target": target, "inputs": before, "sha256": digest(path), "time": time.time()}
    receipt.write_text(json.dumps(info))
    print("Review the plan above. Fingerprint", info["sha256"][:12])


def reviewed(target):
    path, receipt = plan_paths(target)
    if not path.is_file() or not receipt.is_file():
        fail("Plan this target before applying.")
    info = json.loads(receipt.read_text())
    if (info["target"] != target or info["sha256"] != digest(path)
            or not 0 <= time.time() - info["time"] <= 3600 or info["inputs"] != inputs(target)):
        fail("Plan expired or inputs changed. Plan again.")
    return info


def apply(target):
    info = reviewed(target)
    select(target, create=False)
    path, receipt = plan_paths(target)
    terraform(target, "show", str(path))
    phrase = f"apply {target} {info['sha256'][:12]}"
    if not sys.stdin.isatty() or input(f"Type '{phrase}' to apply billable changes: ") != phrase:
        fail("Cancelled.")
    if reviewed(target) != info:
        fail("Plan changed. Cancelled.")
    receipt.unlink()
    terraform(target, "apply", "-input=false", "-lock-timeout=60s", str(path))
    path.unlink()


def publish_image(target, context):
    if not re.fullmatch(r"[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*", context):
        fail("Use a repository-relative Docker build directory.")
    if not (ROOT / context / "Dockerfile").is_file():
        fail("Missing Dockerfile in image context.")
    select("shared", create=False)
    repository = terraform("shared", "output", "-raw", "image_repository", capture=True)
    match = re.fullmatch(r"registry\.digitalocean\.com/([a-z0-9-]+)/[a-z0-9._/-]+", repository)
    if not match:
        fail("Invalid registry output.")
    token = os.environ.get("DIGITALOCEAN_TOKEN")
    if not token:
        fail("Run with a registry-scoped DIGITALOCEAN_TOKEN.")
    revision = run("git", "rev-parse", "HEAD", capture=True)
    tag = "sha-" + revision[:12]
    image = repository + ":" + tag
    print("Publishing", context, "from Git for", target, "as", image, flush=True)
    archive = subprocess.check_output(["git", "archive", "--format=tar", revision + ":" + context], cwd=ROOT)
    with tempfile.TemporaryDirectory() as tmp:
        with (Path(tmp) / "config.json").open("xb") as auth:
            run("doctl", "registries", "docker-config", match[1], "--read-write", "--expiry-seconds=900",
                env={**local_env(), "DIGITALOCEAN_ACCESS_TOKEN": token}, stdout=auth)
        run("docker", "--config", tmp, "build", "--platform=linux/amd64", "--tag", image, "-",
            input=archive, env=local_env())
        run("docker", "--config", tmp, "push", image, env=local_env())
    print(f'After Doppler sync, set image_tag = "{tag}" in environments/{target}.auto.tfvars.')


def verify(target):
    select(target, create=False)
    url = terraform(target, "output", "-raw", "app_url", capture=True).rstrip("/")
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        fail("Expected an HTTPS app_url.")
    if terraform(target, "output", "-raw", "bootstrap", capture=True) != "false":
        fail("Activate an image before checking runtime probes.")
    endpoints = json.loads(terraform(target, "output", "-json", "probe_paths", capture=True))
    for path in ["/", *endpoints]:
        if not path.startswith("/") or path.startswith("//"):
            fail("Invalid probe path")
        with urllib.request.urlopen(url + path, timeout=15) as result:
            if not 200 <= result.status < 300 or result.geturl() != url + path:
                fail("Unexpected response from " + path)
            if path != "/" and result.headers.get_content_type() == "text/html":
                fail("Probe returned HTML. Check the ingress path.")
            print(result.status, path)


def check_examples():
    # Both workspaces use the same initialized environment root. Only test
    # shipped inputs, never the operator's .auto.tfvars or live backend.
    for target in ENVIRONMENTS:
        env = terraform_env("dev", check=True)
        env["TF_WORKSPACE"] = target
        base = ["common.tfvars", f"{target}.tfvars"]
        for profile, override in (
            ("bootstrap", None),
            ("bootstrap", "common.auto.tfvars.example"),
            ("bootstrap", "bootstrap.tfvars.example"),
            ("marea", f"{target}.auto.tfvars.example"),
            ("web-api", "web-api.tfvars.example"),
            ("workload", "workload.tfvars.example"),
            ("queue", "queue.tfvars.example"),
        ):
            files = base + ([override] if override else [])
            print(f"Testing {target}: " + " + ".join(files), flush=True)
            run("terraform", "test", "-no-color", "-test-directory=examples",
                "-filter=examples/inputs.tftest.hcl", f"-var=profile={profile}",
                *(f"-var-file={CONFIG / name}" for name in files), cwd=stack_path(target), env=env)


def check_infra():
    env = local_env()
    for folder in ("environments", "stacks", "modules"):
        run("terraform", "fmt", "-check", "-recursive", folder, env=env)
    for target in ("shared", "dev"):
        terraform(target, "init", "-backend=false", "-input=false", "-lockfile=readonly", check=True)
        terraform(target, "validate", check=True)
        test_env = terraform_env(target, check=True)
        if target == "dev":
            test_env["TF_WORKSPACE"] = "dev"
        run("terraform", "test", "-no-color", cwd=stack_path(target), env=test_env)
    check_examples()


def check_app(demo=False):
    env = local_env()
    run("npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund", cwd=APP, env=env)
    run("npm", "run", "build:web", cwd=APP, env=env)
    run("npm", "run", "demo" if demo else "test", cwd=APP, env=env)


def build_site():
    run(sys.executable, "scripts/build_site.py", env=local_env())


def check_product():
    env = local_env()
    run(sys.executable, "-m", "unittest", "discover", "-s", "tests", env=env)
    tests = sorted((ROOT / "site" / "tests").glob("*.test.mjs"))
    if not tests:
        fail("No site tests found.")
    run("node", "--test", *tests, env=env)
    build_site()


def main():
    parser = argparse.ArgumentParser(prog="./harbor", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    init = sub.add_parser("init", help="write a local installation config without contacting providers")
    init.add_argument("--name", default="harbor-" + os.urandom(3).hex())
    init.add_argument("--region", choices=["ams3", "fra1", "nyc1", "sfo3", "sgp1"], default="fra1")
    init.add_argument("--repository", help="owner/repo, defaults to the current GitHub origin")
    init.add_argument("--registry", help="unique DOCR registry name, defaults to NAME-registry")
    for cmd, description in {
        "demo": "run Marea locally with synthetic data",
        "site": "package the static product site in dist/",
    }.items():
        sub.add_parser(cmd, help=description)
    check = sub.add_parser("check", help="test without accessing cloud accounts")
    check.add_argument("suite", nargs="?", choices=("infra", "app", "product", "all"), default="all")
    for cmd, desc in {
        "plan": "save a reviewable Terraform plan",
        "drift": "read-only Terraform comparison, exit 2 on differences",
        "apply": "interactively apply the reviewed, unexpired plan",
        "image": "build a committed container and push to the shared registry",
        "verify": "check the deployed site and configured probes",
    }.items():
        choices = ENVIRONMENTS if cmd in ("image", "verify") else TARGETS
        command = sub.add_parser(cmd, help=desc)
        command.add_argument("target", choices=choices)
        if cmd == "image":
            command.add_argument("--context", default="apps/marea", help="committed image source directory")
    a = parser.parse_args()
    os.umask(0o077)
    LOCAL.mkdir(exist_ok=True)
    if a.command == "init":
        init_config(a.name, a.repository, a.region, a.registry)
    elif a.command == "site":
        build_site()
    elif a.command == "demo":
        check_app(demo=True)
    elif a.command == "check":
        for name, fn in (("infra", check_infra), ("app", check_app), ("product", check_product)):
            if a.suite in (name, "all"):
                fn()
    elif a.command == "image":
        publish_image(a.target, a.context)
    elif a.command == "drift":
        plan(a.target, drift=True)
    else:
        {"apply": apply, "verify": verify, "plan": plan}[a.command](a.target)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as e:
        sys.exit(e.returncode)
    except (OSError, ValueError) as e:
        fail(str(e))
    except KeyboardInterrupt:
        fail("Cancelled.")
