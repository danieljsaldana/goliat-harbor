"""Build the Pages artifact from a small explicit allowlist."""
from datetime import datetime
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"


def render_index(html, snapshot):
    """Keep both counts available when opening a downloaded preview offline."""
    stars = snapshot["stars"]
    checked = snapshot["checked_at"]
    if (snapshot["repository"] != "danieljsaldana/goliat-harbor" or
            type(stars) is not int or not 0 <= stars <= 2**53 - 1):
        raise ValueError("Invalid repository star count")
    datetime.strptime(checked, "%Y-%m-%dT%H:%M:%SZ")
    if snapshot.get("live") is False:
        html = html.replace('class="preview-note" hidden', 'class="preview-note"')
        html = html.replace("data-star-checked=", 'data-star-live="false" data-star-checked=')
    html = re.sub(r'data-star-checked="[^"]+"', f'data-star-checked="{checked}"', html)
    return re.sub(r"<span data-star-count>[0-9]+</span>", f"<span data-star-count>{stars}</span>", html)


def build():
    if OUT.is_symlink():
        raise ValueError("Refusing to write through a symlink")
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "assets").mkdir(parents=True)
    for name in ("LICENSE", "NOTICE", "LICENSING.md", "VERSION"):
        shutil.copyfile(ROOT / name, OUT / name)
    html = (ROOT / "site/index.html").read_text(encoding="utf-8")
    snapshot = json.loads((ROOT / "site/assets/github.json").read_text(encoding="utf-8"))
    (OUT / "index.html").write_text(render_index(html, snapshot), encoding="utf-8")
    for path in (ROOT / "site/assets").iterdir():
        if (path.is_symlink() or not path.is_file() or path.name.startswith(".") or
                path.suffix not in {".js", ".svg", ".webp", ".png", ".txt", ".woff2", ".css", ".json"}):
            raise ValueError(f"Unexpected asset {path.name}")
        shutil.copyfile(path, OUT / "assets" / path.name)
    (OUT / ".nojekyll").touch()
    print("Product site ready in dist/")


if __name__ == "__main__":
    build()
