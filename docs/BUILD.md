# Build and test Clutch

[Overview](../README.md) · [Release guide](RELEASING.md) · [Third-party notices](../NOTICE.md)

Use a Linux host or WSL with Bash, Git, Python 3.10+, Node 20+, zip, JDK 17, Go 1.24.4 and the Android SDK. Run the following from the project root. The Go modules and Android JARs ship with the source.

## Android

Point `ANDROID_HOME` at your SDK and put `sdkmanager` on the path.

```sh
sdkmanager "platforms;android-35" "build-tools;35.0.0"
bash build.sh preview
```

The output is `build/Clutch-Preview-2.1.0.apk`. It uses `io.github.raimohan.clutch.preview` and a temporary signing key. A different preview build may require uninstalling the old **Preview** first, which erases its data. The preview is separate from both the original personal build and the GitHub release.

`bash build.sh unsigned` builds the aligned distribution APK for external signing. For a locally signed build, set `KEYSTORE` to the absolute path of your own single-entry keystore and provide `STOREPASS` through your environment. Run `bash build.sh release`. Keep the key and password outside the checkout. See [release signing](RELEASING.md).

The launcher package is `io.github.raimohan.clutch`. Native activity classes remain under `com.clutchdeck.remote`. The WebView serves allowlisted files from [web](../web/) and uses the native transport.

## Windows x64

```sh
cd desktop
go test -mod=vendor -race ./...
go vet -mod=vendor ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go vet -mod=vendor ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -mod=vendor -trimpath -buildvcs=false -ldflags="-s -w" -o Clutch-Desktop.exe .
cd ..
```

The portable application opens its control panel in the default browser. Test app discovery, audio sessions, foreground switching and extension pairing in a normal Windows desktop session. The Linux adapter is an inert test fixture. The bundled Windows icon resource can be regenerated with `rsrc -arch amd64 -ico Clutch.ico -o icon_windows_amd64.syso` using `github.com/akavel/rsrc` v0.10.2.

## Browser extension

Load the [extension](../extension/) directory as an unpacked extension. The release archive calls this directory `Clutch-Tabs`. See [browser instructions](BROWSER-TABS.txt).

## Local checks

```sh
python3 tools/check.py
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/interface.py
python3 tools/package.py --preview
(cd dist/preview && sha256sum -c SHA256SUMS.txt)
```

`tests/interface.py` uses simulated connections and never starts a stream. Pass `--capture` to regenerate the public interface screenshots. Then run `python3 tools/brand.py` to rebuild the cover and social image. Set `CHROME_BIN` to use an existing compatible Chromium binary.

For the optional end-to-end harness, follow the [personal kit’s fixture report](../tests/RESULTS.md#running-the-harness). It changes scenes and audio and can start recordings. Use a disposable OBS profile and an isolated local output. Do not run it against a live channel.
