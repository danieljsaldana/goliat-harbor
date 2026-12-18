"""Build the Pages artifact from a small explicit allowlist."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"


def build():
    if OUT.is_symlink():
        raise ValueError("Refusing to write through a symlink")
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "assets").mkdir(parents=True)
    for name in ("LICENSE", "NOTICE", "LICENSING.md", "VERSION"):
        shutil.copyfile(ROOT / name, OUT / name)
    shutil.copyfile(ROOT / "site/index.html", OUT / "index.html")
    for path in (ROOT / "site/assets").iterdir():
        if (path.is_symlink() or not path.is_file() or path.name.startswith(".") or
                path.suffix not in {".js", ".svg", ".webp", ".png", ".txt", ".woff2", ".css", ".json"}):
            raise ValueError(f"Unexpected asset {path.name}")
        shutil.copyfile(path, OUT / "assets" / path.name)
    (OUT / ".nojekyll").touch()
    print("Product site ready in dist/")


if __name__ == "__main__":
    build()
