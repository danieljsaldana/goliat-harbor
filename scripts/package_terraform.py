"""Make a reproducible Terraform-only distribution from committed Git objects."""
import hashlib
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
NAME = "goliat-harbor-terraform"
SOURCE = re.compile(
    r"(?:\.gitignore|\.terraform-version|LICENSE|NOTICE|VERSION|"
    r"modules/[a-z-]+/[\w-]+\.tf|"
    r"stacks/(?:shared|environment)/(?:[\w-]+\.tf|\.terraform\.lock\.hcl|tests/[\w-]+\.tftest\.hcl)|"
    r"stacks/environment/examples/inputs\.tftest\.hcl|"
    r"environments/(?:(?:common|dev|prod)\.tfvars|(?:common|dev|prod)\.auto\.tfvars\.example|"
    r"(?:bootstrap|queue|web-api|workload)\.tfvars\.example|README(?:\.es)?\.md)|docs/wiki/[\w-]+\.md)"
)


def permitted(name):
    return bool(SOURCE.fullmatch(name)) and not name.endswith(("_override.tf", "/override.tf"))


def package(revision="HEAD"):
    refs = subprocess.check_output(["git", "ls-tree", "-r", "-z", revision], cwd=ROOT)
    dest = ROOT / "build"
    dest.mkdir(exist_ok=True)
    artifact = dest / (NAME + ".zip")
    entries = {}
    for entry in refs.decode().rstrip("\x00").split("\x00"):
        info, path = entry.split("\t", 1)
        if not permitted(path):
            continue
        mode, kind, oid = info.split()
        if kind != "blob" or mode != "100644":
            raise ValueError(f"Unexpected mode for {path}")
        entries[path] = subprocess.check_output(["git", "cat-file", "blob", oid], cwd=ROOT)
    for required in ("stacks/shared/main.tf", "stacks/environment/main.tf",
                     "docs/wiki/Terraform.md", "environments/workload.tfvars.example",
                     "environments/bootstrap.tfvars.example", "environments/web-api.tfvars.example",
                     "environments/queue.tfvars.example", "LICENSE"):
        if required not in entries:
            raise ValueError("Missing " + required)
    entries["README.md"] = (
        "# Goliat Harbor · Terraform\n\n"
        "[Deployment guide](docs/wiki/Terraform.md) · "
        "[Despliegue paso a paso](docs/wiki/Despliegue-con-Terraform.md)\n\n"
        "Use your own web repository and container image. This bundle contains only Terraform, "
        "tests and documentation. The optional CLI, product website and Marea example live in "
        "the [full template](https://github.com/danieljsaldana/goliat-harbor).\n\n"
        "Configura tu repositorio y tu imagen. Este paquete incluye la infraestructura, sus pruebas "
        "y la documentación. La plantilla completa incluye la CLI opcional, la web y la aplicación de prueba.\n"
    ).encode()
    with ZipFile(artifact, "w") as archive:
        for path, data in sorted(entries.items()):
            item = ZipInfo(NAME + "/" + path)
            item.external_attr = 0o100644 << 16
            archive.writestr(item, data, compress_type=ZIP_DEFLATED)
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    (dest / "SHA256SUMS").write_text(f"{digest}  {artifact.name}\n")
    print(f"{artifact.name} · {len(entries)} files · {digest}")


if __name__ == "__main__":
    package()
