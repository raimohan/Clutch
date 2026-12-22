# Working on Clutch

[Build instructions](docs/BUILD.md) · [Connection details](docs/CONNECTIONS.md) · [Security reports](SECURITY.md)

Open one issue per reproducible problem. Include the phone model, Android and System WebView versions, OBS version, connection type and the exact action you took. For Windows behavior, include the Windows version and whether the target app was elevated.

Keep the change focused. Test portrait and landscape for key placement changes. For OBS controls, test a connection loss, a rejected request and a successful response. A reconnect must never replay a mute, launch or output command.

Before a pull request, run `python3 tools/check.py`, `python3 tests/interface.py` and the [Go checks](docs/BUILD.md#windows-x64). For Android changes, build a preview. State which steps you tested on hardware.

Use dummy titles and addresses in examples. Remove QR codes, passwords, stream keys, real tab titles, pairing panels and API keys from screenshots and logs. Leave signing files, APKs and local app settings outside Git.
