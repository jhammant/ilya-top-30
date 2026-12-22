"""Checks on the links in the project README."""

from pathlib import Path
import re

README = (Path(__file__).parent.parent / "README.md").read_text(encoding="utf-8")
LINKS = re.findall(r"\]\(([^)\s]*)\)", README)


def test_no_placeholder_or_local_links():
    dead = [link for link in LINKS if link in ("", "#") or "//localhost" in link]

    assert dead == []


def test_live_demo_opens_the_published_site():
    domain = (Path(__file__).parent.parent / "web/public/CNAME").read_text().strip()

    assert f"[**Live Demo**](https://{domain}/)" in README


def test_linked_files_exist():
    root = Path(__file__).parent.parent
    local = [link for link in LINKS if not link.startswith(("http", "#"))]

    assert [link for link in local if not (root / link).exists()] == []
