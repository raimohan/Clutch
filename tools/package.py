"""Build release archives from local source. Always verify the Android package first."""

import argparse
import json
import os
import shutil
import subprocess
import tempfile
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
PROJECT = json.loads((ROOT / ".github/project.json").read_text(encoding="utf-8"))
VERSION = PROJECT["version"]
TABS = PROJECT["tabsVersion"]
DESKTOP = PROJECT["desktopVersion"]
EXTENSION = ["manifest.json", "options.js", "options.html", "worker.js"]


def write_archive(destination, entries):
    with ZipFile(destination, "w") as archive:
        for name, origin in sorted(entries.items()):
            info = ZipInfo(name, date_time=(2024, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            data = origin.read_bytes() if isinstance(origin, Path) else origin.encode()
            archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=8)
    with ZipFile(destination) as archive:
        if archive.testzip() or set(archive.namelist()) != set(entries):
            raise RuntimeError(f"Archive validation failed for {destination.name}")


def verify_android(path, preview):
    bt = Path(
        os.getenv("BT") or Path(os.environ["ANDROID_HOME"]) / "build-tools/35.0.0"
    )
    subprocess.run([bt / "apksigner", "verify", "--verbose", path], check=True)
    subprocess.run([bt / "zipalign", "-c", "-p", "4", path], check=True)
    package = "io.github.raimohan.clutch" + (".preview" if preview else "")
    info = subprocess.check_output([bt / "aapt", "dump", "badging", path], text=True)
    if not all(
        label in info
        for label in [
            f"package: name='{package}'",
            f"versionName='{VERSION}'",
            "sdkVersion:'26'",
            "launchable-activity: name='com.clutchdeck.remote.MainActivity'",
        ]
    ):
        raise ValueError("Unexpected APK identity, version, SDK or launcher")
    with ZipFile(path) as apk:
        files = {p.name: p for p in (ROOT / "web").iterdir() if p.is_file()}
        if {n[7:] for n in apk.namelist() if n.startswith("assets/")} != set(files):
            raise ValueError("Packaged asset list differs from web/")
        for filename, origin in files.items():
            if apk.read("assets/" + filename) != origin.read_bytes():
                raise ValueError(f"Stale asset {filename}")
        for notice in (ROOT / "notices").glob("*.txt"):
            if apk.read("notices/" + notice.name) != notice.read_bytes():
                raise ValueError(f"Missing notice {notice.name}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--preview",
        action="store_true",
        help="Use the separately signed preview build.",
    )
    args = parser.parse_args()
    apk_name = f"Clutch-{'Preview' if args.preview else 'Android'}-{VERSION}.apk"
    apk = ROOT / "build" / apk_name
    verify_android(apk, args.preview)
    out = ROOT / "dist" / ("preview" if args.preview else "release")
    out.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        stage = Path(tmp) / "output"
        stage.mkdir()
        shutil.copyfile(apk, stage / apk_name)
        exe = Path(tmp) / "Clutch-Desktop.exe"
        env = dict(
            os.environ, GOOS="windows", GOARCH="amd64", CGO_ENABLED="0", GOAMD64="v1"
        )
        subprocess.run(
            [
                "go",
                "build",
                "-mod=vendor",
                "-trimpath",
                "-buildvcs=false",
                "-ldflags=-s -w",
                "-o",
                exe,
                ".",
            ],
            cwd=ROOT / "desktop",
            env=env,
            check=True,
        )
        if exe.read_bytes()[:2] != b"MZ":
            raise ValueError("Windows executable header missing")
        tabs = {f"Clutch-Tabs/{p}": ROOT / "extension" / p for p in EXTENSION}
        tabs["BROWSER-TABS.txt"] = ROOT / "docs/BROWSER-TABS.txt"
        write_archive(stage / f"Clutch-Tabs-{TABS}.zip", tabs)
        pc = dict(tabs)
        pc["Clutch-Desktop.exe"] = exe
        pc["START-HERE.txt"] = ROOT / "docs/WINDOWS.txt"
        pc.update(
            {"Notices/" + n.name: n for n in (ROOT / "desktop/notices").glob("*.txt")}
        )
        write_archive(stage / f"Clutch-Windows-x64-{DESKTOP}.zip", pc)
        digests = [
            f"{sha256(f.read_bytes()).hexdigest()}  {f.name}\n"
            for f in sorted(stage.iterdir())
        ]
        (stage / "SHA256SUMS.txt").write_text("".join(digests), encoding="ascii")
        out.mkdir(exist_ok=True)
        previous = {entry.name for entry in out.iterdir()}
        expected = {entry.name for entry in stage.iterdir()}
        if previous - expected:
            raise RuntimeError(f"Move older artifacts out of {out} before packaging")
        for file in stage.iterdir():
            file.replace(out / file.name)
        print("Verified files in", out.relative_to(ROOT))
        print("".join(digests), end="")


if __name__ == "__main__":
    main()
