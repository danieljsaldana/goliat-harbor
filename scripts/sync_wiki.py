"""Convert relative Markdown links for the GitHub wiki, preserving unrelated pages."""
from pathlib import Path
import re
import sys

SOURCE = Path(__file__).resolve().parents[1] / "docs" / "wiki"
LINK = re.compile(r"\]\(([\w-]+)\.md(#[^)]*)?\)")


def render(repository):
    if not re.fullmatch(r"[a-zA-Z0-9-]+/[a-zA-Z0-9_.-]+", repository):
        raise ValueError("Invalid owner/repo")
    base = "https://github.com/" + repository
    files = {f.name: f.read_text() for f in SOURCE.glob("*.md")}
    for name in ("Home.md", "_Sidebar.md", "_Footer.md"):
        if name not in files:
            raise ValueError("Missing " + name)
    for name, body in files.items():
        def link(match):
            target = match[1]
            if target + ".md" not in files:
                raise ValueError(f"{name} links to missing page {target}")
            return "](" + base + "/wiki/" + target + (match[2] or "") + ")"

        body = body.replace("https://github.com/danieljsaldana/goliat-harbor", base)
        yield name, LINK.sub(link, body)


if __name__ == "__main__":
    destination = Path(sys.argv[1]).resolve()
    if not (destination / ".git").is_dir():
        sys.exit("Pass a clone of the wiki repository.")
    for page, text in list(render(sys.argv[2])):
        target = destination / page
        if target.is_symlink():
            sys.exit("Invalid wiki target")
        target.write_text(text)
