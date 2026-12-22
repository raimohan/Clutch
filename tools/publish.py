"""Publish this project to raimohan/clutch using your own GitHub CLI login."""

import argparse
import base64
import json
import os
import secrets
import shutil
import subprocess as sp
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
META = json.loads((ROOT / ".github/project.json").read_text(encoding="utf-8"))
REPO = "raimohan/clutch"
URL = "https://github.com/" + REPO
TAG = "v" + META["version"]
NAMES = {"CLUTCH_KEYSTORE", "CLUTCH_STORE_PASSWORD"}


def run(*args, cwd=ROOT, data=None, env=None):
    result = sp.run(args, cwd=cwd, input=data, stdout=sp.PIPE, check=True, env=env)
    return result.stdout.decode("utf-8").strip()


def git(directory, *args):
    return run(
        "git",
        "-c",
        "credential.helper=",
        "-c",
        "credential.helper=!gh auth git-credential",
        "-c",
        "user.name=raimohan",
        "-c",
        "user.email=raimohan@users.noreply.github.com",
        *args,
        cwd=directory,
    )


def apply_about():
    args = ["gh", "repo", "edit", REPO, "--description", META["description"]]
    for topic in META["topics"]:
        args.extend(["--add-topic", topic])
    run(*args)
    print("About and topics updated.")


def repo_access(create):
    user = run("gh", "api", "user", "--jq", ".login")
    if user.lower() != REPO.split("/")[0]:
        raise SystemExit("Sign in to GitHub CLI as the repository owner raimohan.")
    try:
        project = json.loads(run("gh", "api", "repos/" + REPO))
    except sp.CalledProcessError:
        if not create:
            raise SystemExit(
                "Check repository access. Use --create only to create a new public repository."
            )
        # Creating by this fixed name cannot change visibility on an existing repository.
        run(
            "gh",
            "repo",
            "create",
            REPO,
            "--public",
            "--description",
            META["description"],
        )
        project = json.loads(run("gh", "api", "repos/" + REPO))
    if project["full_name"].lower() != REPO or not project["permissions"].get("admin"):
        raise SystemExit("Expected administrative access to " + REPO)
    return project["default_branch"] or "main"


def prepare_signing(existing, initialize):
    required = NAMES - existing
    if not required:
        print("Keeping the existing repository signing secrets.")
        return
    if not initialize:
        raise SystemExit(
            "Configure both signing secrets in docs/RELEASING.md or request --setup-signing."
        )
    store = Path.home() / ".clutch-signing"
    key = store / "clutch.p12"
    password = store / "password.txt"
    if required != NAMES:
        raise SystemExit(
            "Only one signing secret is present. Restore its matching pair manually."
        )
    if not key.exists() and not password.exists():
        if not shutil.which("keytool"):
            raise SystemExit("Install a JDK with keytool to initialize signing.")
        store.mkdir(mode=0o700, exist_ok=True)
        with os.fdopen(
            os.open(password, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w"
        ) as fp:
            fp.write(secrets.token_hex(32))
        run(
            "keytool",
            "-genkeypair",
            "-noprompt",
            "-alias",
            "clutch",
            "-keyalg",
            "RSA",
            "-keysize",
            "3072",
            "-validity",
            "10000",
            "-storetype",
            "PKCS12",
            "-keystore",
            str(key),
            "-storepass:file",
            str(password),
            "-dname",
            "CN=Clutch Android, O=raimohan",
        )
        key.chmod(0o600)
    if not key.is_file() or not password.is_file():
        raise SystemExit("Incomplete local signing backup in " + str(store))
    run(
        "keytool",
        "-list",
        "-alias",
        "clutch",
        "-keystore",
        str(key),
        "-storepass:file",
        str(password),
    )
    print("Keep a private, offline backup of", store)
    run(
        "gh",
        "secret",
        "set",
        "CLUTCH_KEYSTORE",
        "--repo",
        REPO,
        data=base64.b64encode(key.read_bytes()),
    )
    run(
        "gh",
        "secret",
        "set",
        "CLUTCH_STORE_PASSWORD",
        "--repo",
        REPO,
        data=password.read_bytes().strip(),
    )
    print("Saved the signing pair as GitHub Actions secrets.")


def prepare_tree(dest, branch):
    bundle = ROOT.parent / "Clutch.bundle"
    if (ROOT / ".git").exists():
        if git(ROOT, "status", "--porcelain"):
            raise SystemExit(
                "Commit your changes or use the clean, extracted copy first."
            )
        source = ROOT
    elif bundle.is_file():
        source = bundle
    else:
        raise SystemExit(
            "Use a real Git clone or extract the full archive, including Clutch.bundle."
        )
    git(ROOT, "clone", "--quiet", "--no-local", str(source), str(dest))
    if source == bundle:
        for name in git(dest, "ls-files").splitlines():
            local = ROOT / name
            if not local.is_file() or local.read_bytes().replace(b"\r\n", b"\n") != (
                dest / name
            ).read_bytes().replace(b"\r\n", b"\n"):
                raise SystemExit(
                    "This file differs from Clutch.bundle: "
                    + name
                    + ". Commit edits in a clone first."
                )
    git(dest, "remote", "set-url", "origin", URL + ".git")
    refs = git(dest, "ls-remote", "--heads", "--tags", "origin")
    pairs = {line.split()[1]: line.split()[0] for line in refs.splitlines()}
    head = pairs.get("refs/heads/" + branch)
    if not head and pairs:
        raise SystemExit(
            "No matching default branch. Check the remote before publishing."
        )
    if head:
        git(dest, "fetch", "--quiet", "--no-tags", "origin", "refs/heads/" + branch)
        if git(dest, "rev-parse", "HEAD") != head:
            files = set(git(dest, "ls-tree", "--name-only", "-r", head).splitlines())
            if files == {"README.md"} and git(dest, "rev-list", "--count", head) == "1":
                git(
                    dest,
                    "merge",
                    "--allow-unrelated-histories",
                    "-s",
                    "ours",
                    head,
                    "-m",
                    "Preserve the starter commit and install the Clutch README",
                )
            elif sp.run(
                ["git", "merge-base", "--is-ancestor", head, "HEAD"],
                cwd=dest,
                check=False,
            ).returncode:
                raise SystemExit(
                    "The remote has independent work. Merge it in a clone first. Nothing was force-pushed."
                )
    if json.loads((dest / ".github/project.json").read_text(encoding="utf-8")) != META:
        raise SystemExit("Release metadata differs from the commit.")
    return pairs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Push the source and update About and topics.",
    )
    parser.add_argument(
        "--about-only", action="store_true", help="Update About and add topics only."
    )
    parser.add_argument(
        "--create",
        action="store_true",
        help="Allow creation of a new public repository if absent.",
    )
    parser.add_argument(
        "--release",
        action="store_true",
        help="Also push the release tag to start GitHub Actions.",
    )
    parser.add_argument(
        "--setup-signing",
        action="store_true",
        help="If missing, create a private key locally and set GitHub Actions secrets.",
    )
    args = parser.parse_args()
    if META["repository"] != REPO:
        parser.error("Repository metadata mismatch.")
    if args.about_only and (
        args.apply or args.release or args.setup_signing or args.create
    ):
        parser.error("Run --about-only separately.")
    if (args.release or args.create) and not args.apply:
        parser.error("Use --apply for repository changes.")
    if args.setup_signing and not args.release:
        parser.error("--setup-signing requires --release.")
    print(URL, "·", TAG)
    print(META["description"])
    print(" ".join(META["topics"]))
    if not (args.apply or args.about_only):
        print("Preview only. No GitHub changes. See docs/RELEASING.md.")
        return
    if not all(shutil.which(c) for c in ["git", "gh"]):
        raise SystemExit("Install Git and GitHub CLI, then run gh auth login.")
    branch = repo_access(args.create)
    if args.about_only:
        apply_about()
        return
    with tempfile.TemporaryDirectory(prefix="clutch-publish-") as temp:
        work = Path(temp) / "repo"
        refs = prepare_tree(work, branch)
        if args.release:
            if "refs/tags/" + TAG in refs:
                raise SystemExit(
                    "The remote tag already exists. Use the Actions page to retry a failed release."
                )
            existing = set(
                run(
                    "gh",
                    "secret",
                    "list",
                    "--repo",
                    REPO,
                    "--json",
                    "name",
                    "--jq",
                    ".[].name",
                ).splitlines()
            )
            if (
                args.setup_signing
                and not NAMES.issubset(existing)
                and any(x.startswith("refs/tags/") for x in refs)
            ):
                raise SystemExit(
                    "This project has tags. Restore your existing signing secrets manually."
                )
            prepare_signing(existing, args.setup_signing)
        git(work, "push", "origin", "HEAD:refs/heads/" + branch)
        apply_about()
        if args.release:
            if not git(work, "tag", "--list", TAG):
                git(work, "tag", "-a", TAG, "-m", META["releaseTitle"])
            if git(work, "rev-parse", TAG + "^{}") != git(work, "rev-parse", "HEAD"):
                raise SystemExit("Local tag and source differ. No tag was pushed.")
            git(work, "push", "origin", "refs/tags/" + TAG)
            print("Release requested. Check build status at", URL + "/actions")
        print("Source pushed to", URL)


if __name__ == "__main__":
    try:
        main()
    except sp.CalledProcessError as exc:
        raise SystemExit(
            "Command failed. Check the message above before retrying."
        ) from exc
