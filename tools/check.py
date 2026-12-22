"""Offline consistency checks for the source, GitHub metadata and local links."""

import hashlib
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]


def require(ok, error):
    if not ok:
        raise SystemExit(error)


def text(path):
    return (ROOT / path).read_text(encoding="utf-8")


def anchors(contents):
    headings = re.findall(r"^#{1,6}\s+(.+?)\s*$", contents, flags=re.MULTILINE)
    return {re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-") for h in headings}


def check_links():
    pages = list(ROOT.glob("*.md")) + list((ROOT / "docs").rglob("*.md"))
    count = 0
    for page in pages:
        for link in re.findall(r'(?:\]\(|(?:src|href)=")([^"\s)]+)', text(page)):
            url = urlsplit(link)
            if url.scheme:
                continue
            dest = (page.parent / url.path).resolve() if url.path else page
            require(
                dest.is_relative_to(ROOT) and dest.exists(),
                f"{page.name} has a broken link to {link}",
            )
            if url.fragment and dest.suffix == ".md":
                require(
                    url.fragment in anchors(text(dest)),
                    f"Missing heading {link} in {page.name}",
                )
            count += 1
    return count


def main():
    p = json.loads(text(".github/project.json"))
    v = p["version"]
    require(re.fullmatch(r"\d+\.\d+\.\d+", v), "Bad release version")
    tag = "v" + v
    if os.environ.get("GITHUB_REF_TYPE") == "tag":
        require(os.environ.get("GITHUB_REF_NAME") == tag, f"Tag must be {tag}")
    require(p["repository"] == "raimohan/clutch", "Check the publishing target")
    require(
        len(p["topics"]) == len(set(p["topics"])) <= 20
        and all(re.fullmatch(r"[a-z0-9-]{1,50}", x) for x in p["topics"]),
        "Bad topics",
    )
    android = ElementTree.parse(ROOT / "app/AndroidManifest.xml").getroot()
    prefix = "{http://schemas.android.com/apk/res/android}"
    require(android.get(prefix + "versionName") == v, "Android version mismatch")
    require(
        android.get("package") == "io.github.raimohan.clutch",
        "Unexpected application ID",
    )
    require(
        android.find("uses-sdk").get(prefix + "minSdkVersion") == "26",
        "Check Android minimum",
    )
    require(
        p["desktopVersion"].removesuffix(".0") in text("desktop/console.html"),
        "Check Desktop version",
    )
    ext = json.loads(text("extension/manifest.json"))
    require(
        ext["version"] == p["tabsVersion"] and ext["manifest_version"] == 3,
        "Check extension version",
    )
    for item in (ext["background"]["service_worker"], ext["action"]["default_popup"]):
        require(
            (ROOT / "extension" / item).is_file(), f"Missing extension resource {item}"
        )
    for line in text("libs/SHA256SUMS").splitlines():
        digest, filename = line.split()
        require(
            hashlib.sha256((ROOT / "libs" / filename).read_bytes()).hexdigest()
            == digest,
            "Check " + filename,
        )
    require(not list((ROOT / "web").glob("*.otf")), "Personal font in public package")
    bundle = text("app/src/com/clutchdeck/remote/MainActivity.java")
    for asset in (ROOT / "web").iterdir():
        if asset.is_file():
            require(
                '"' + asset.name + '"' in bundle, "Missing WebView asset " + asset.name
            )
    files = [
        f"Clutch-Android-{v}.apk",
        f"Clutch-Windows-x64-{p['desktopVersion']}.zip",
        f"Clutch-Tabs-{p['tabsVersion']}.zip",
        "SHA256SUMS.txt",
    ]
    notes = text("docs/releases/" + tag + ".md")
    readme = text("README.md")
    for fname in files:
        require(
            fname in notes
            and f"https://github.com/{p['repository']}/releases/download/{tag}/{fname}"
            in readme,
            "Missing release link " + fname,
        )
    for file in ("android", "windows", "tabs"):
        ElementTree.parse(ROOT / "docs/brand" / (file + ".svg"))
    print(
        f"Clutch {v} · {check_links()} local links, platform versions, dependencies and release names OK"
    )


if __name__ == "__main__":
    main()
