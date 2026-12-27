# Publishing Clutch

[About settings](../.github/project.json) · [Release notes](releases/v2.1.0.md) · [Workflow](../.github/workflows/clutch.yml) · [Social preview](brand/social-preview.png)

## Current release

[Clutch 2.1.0](https://github.com/raimohan/Clutch/releases/tag/v2.1.0) uses a locally signed APK. Keep the original key for every update. The public release signing certificate has SHA-256 fingerprint `527ca0304fe27a98bd94ca084e3436a14ca51b425909790e5b0b6332ad793632`.

For manual releases, follow the [local build instructions](BUILD.md), test the packages, then attach the four files in `dist/release` to a new GitHub release. Never attach the private keystore.

For automatic signing, configure the two matching secrets below and set the repository Actions variable `CLUTCH_AUTO_RELEASE` to `true` before pushing a new version tag. With the variable unset, the workflow only runs checks and builds an isolated preview. Never generate a new key for an update.

## First publication from the original kit

The publisher targets [raimohan/clutch](https://github.com/raimohan/clutch). Use Python 3.10+, Git, the GitHub CLI (`gh`) and a JDK with `keytool` on your PATH. No Android SDK is needed on the publishing computer when using GitHub Actions.

Extract the entire kit, enter the `clutch` directory and review the source. The included `Clutch.bundle` supplies Git history for a clean extraction. If you edited the project, first clone the bundle, apply and commit your edits there, then run the publisher in that clone.

1. Sign in with `gh auth login`. Select GitHub.com and HTTPS. Use the repository owner's account with permission to update workflows, repository settings and Actions secrets.
2. Run `python tools/publish.py` to preview the target, description and topics. This command makes no changes.
3. Review the signing section below. For the first public release, run the following from the project directory.

```sh
python tools/publish.py --apply --create --setup-signing --release
```

`--create` allows creation of a **public** repository if the target does not exist. Omit it to require an existing repository. The publisher leaves an existing repository’s visibility unchanged. It pushes to the default branch without force. If the only previous commit is a starter README, it keeps that commit in history and replaces the page. Independent changes require a merge before publishing.

The publisher sets the About description, adds topics and pushes the tag. **Check the [Actions run](https://github.com/raimohan/clutch/actions) before sharing downloads.** With automatic signing enabled, the tag starts the release workflow. A successful push alone does not confirm publication.

## Signing and updates

`--setup-signing` creates a private Android signing pair under `~/.clutch-signing/` on this computer when both repository secrets are absent. It stores the keystore in `clutch.p12` and its random password in `password.txt`. The publisher sends them through GitHub CLI to the repository’s Actions secrets. Existing configured secrets are reused.

Keep a secure offline backup of both files and restrict access to the folder. Never commit or send them to contributors. Review the workflow before running it and restrict who can push release tags. Existing GitHub APK installations need the same key to receive upgrades.

If signing is already set up, omit `--setup-signing`. To configure an existing release key manually, use **Settings → Secrets and variables → Actions** and add these two repository secrets.

| Secret | Value |
| --- | --- |
| `CLUTCH_KEYSTORE` | Base64 encoding of a single-entry Android keystore |
| `CLUTCH_STORE_PASSWORD` | Its password, also used for the key |

If setup stops after only one secret is created, restore its matching pair manually. A partial pair is never overwritten. The private edition and disposable preview have separate application IDs.

## Other commands

| Goal | Command |
| --- | --- |
| Push source with About, without signing or a tag | `python tools/publish.py --apply` |
| Refresh About only | `python tools/publish.py --about-only` |
| Publish a new version with existing signing secrets | `python tools/publish.py --apply --release` |

For the social card, upload [social-preview.png](brand/social-preview.png) under **Settings → General → Social preview**. The README cover appears automatically.

## Release checklist

1. Change the manifest version name and increase its version code. Update [.github/project.json](../.github/project.json), the README download links, current guides and the release notes under `docs/releases/`. Update the Desktop and Tabs numbers only when those components change.
2. Run the [build checks](BUILD.md). Test the phone, camera, tethering, Windows mixer and optional tabs on devices. Use a local test recording.
3. Commit on the default branch. Run the publisher with the release flag or push an annotated tag that exactly matches the version, such as `v2.1.0`.
4. With automatic signing enabled, the tag workflow runs the checks, signs the APK, builds the Windows and extension ZIPs, generates checksums and calls `gh release create`. A failed run can be retried in Actions after addressing the cause. Never move an existing published tag.
5. On the [Releases page](https://github.com/raimohan/clutch/releases), verify all four assets. In a folder containing the downloads, run `sha256sum -c SHA256SUMS.txt`. For Windows, compare `Get-FileHash .\Clutch-Android-2.1.0.apk -Algorithm SHA256` against the checksum file.

For the initial release, the publisher uses [these notes](releases/v2.1.0.md). Clutch has no in-app auto-updater.
