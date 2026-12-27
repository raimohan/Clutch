<p align="center">
  <img src="docs/brand/cover.png" width="100%" alt="Clutch. Your OBS deck. Right in your pocket.">
</p>

<p align="center">
  <a href="https://github.com/raimohan/Clutch/actions/workflows/clutch.yml"><img alt="Clutch checks" src="https://github.com/raimohan/Clutch/actions/workflows/clutch.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/raimohan/Clutch/releases"><img alt="Release downloads" src="https://img.shields.io/github/downloads/raimohan/Clutch/total?label=downloads&amp;color=3478cc"></a>
</p>

<p align="center">
  <strong>Control OBS Studio and your Windows PC from an Android phone.</strong><br>
  Mute your mic, cut to another scene or save a replay while your game stays in focus.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/SETUP-HI.txt">Hinglish guide</a> ·
  <a href="docs/screenshots/README.md">Gallery</a> ·
  <a href="docs/CONNECTIONS.md">Privacy</a> ·
  <a href="docs/BUILD.md">Build</a>
</p>

<p align="center">
  <a href="https://github.com/raimohan/clutch/releases/download/v2.1.0/Clutch-Android-2.1.0.apk"><img src="docs/brand/android.svg" width="32%" alt="Download Clutch for Android 8 and later"></a>
  <a href="https://github.com/raimohan/clutch/releases/download/v2.1.0/Clutch-Windows-x64-2.0.0.zip"><img src="docs/brand/windows.svg" width="32%" alt="Download portable Clutch Desktop for Windows x64"></a>
  <a href="https://github.com/raimohan/clutch/releases/download/v2.1.0/Clutch-Tabs-2.0.0.zip"><img src="docs/brand/tabs.svg" width="32%" alt="Download the optional Clutch Tabs extension"></a>
</p>

<p align="center">
  <sub><a href="https://github.com/raimohan/clutch/releases/tag/v2.1.0">Release 2.1.0</a> ·
  <a href="docs/releases/v2.1.0.md">What changed</a> ·
  <a href="https://github.com/raimohan/clutch/releases/download/v2.1.0/SHA256SUMS.txt">SHA-256 checksums</a></sub>
</p>

## Build a deck you can use without looking down

Put **Mic** under your thumb. Keep **Save replay** next to it. Give a scene its own key so a single tap takes you back to gameplay. Each page has nine keys. Swipe between pages or fill the screen with just the grid.

<p align="center">
  <a href="docs/screenshots/deck.png"><img src="docs/screenshots/deck.png" width="30%" alt="Main deck with nine shortcuts and the active microphone"></a>
  <a href="docs/screenshots/mixer.png"><img src="docs/screenshots/mixer.png" width="30%" alt="OBS mixer with four inputs and individual mute controls"></a>
  <a href="docs/screenshots/scenes.png"><img src="docs/screenshots/scenes.png" width="30%" alt="Scene picker showing which scene is on Program"></a>
</p>

| During a stream | On the phone |
| --- | --- |
| Someone walks into the room | Tap **Mic**. Red means OBS reports that input muted. |
| You just hit a great shot | Tap **Save replay** after starting the OBS replay buffer. |
| Your game is drowning out your voice | Open **Mixer** and lower the game channel. Windows volume has its own tab. |
| You need to open a private window | Choose **Hide output first**. Clutch checks the blank scene on OBS Program before requesting the switch. |
| You want to check the feed | Open **Monitor** for a silent, sampled view of Program. |

**Check your outputs before going live.** Hiding Program leaves audio, other capture paths and the local screen independent. A scene change can also be triggered elsewhere. [How the switch works](docs/CONNECTIONS.md#switching-windows).

## Quick start

Use **Android 8+** with an up-to-date System WebView and **OBS Studio with WebSocket v5**. Clutch works on a trusted local connection without a Clutch account.

1. **Prepare OBS.** Open **Tools → WebSocket Server Settings**, enable the server and authentication, then apply. The default port is `4455`.
2. **Connect your phone.** Use a shared Wi-Fi network or a data cable with **USB tethering** enabled.
3. **Pair with Windows.** Extract the Windows ZIP and run `Clutch-Desktop.exe` as your normal user. Select the connected adapter and choose **Show pairing QR**. Open Clutch on Android, tap **Scan QR code**, compare both codes and click **Allow phone**.
4. **Connect to OBS.** Scan the separate OBS code or enter its password on the phone. In **Settings → Choose mic**, select your input. Make a 15-second local recording and listen back before streaming.

**Only need OBS?** Skip the Windows download. Select **Connect to OBS directly** and enter the PC’s private IPv4 address, port and OBS password. Keep direct mode on a trusted network or private VPN. [Connection guide](docs/CONNECTIONS.md).

<details>
<summary><strong>Which downloads do I need?</strong></summary>

- **Android 2.1** is the controller. The GitHub edition installs separately from the older personal build. Saved decks stay with their original app.
- **Desktop 2.0** adds Windows apps, PC audio, QR pairing and optional YouTube data. Existing 2.0 installations still work. The portable EXE is unsigned. Keep its console open.
- **Clutch Tabs 2.0** focuses individual tabs in a supported Chromium browser. The Windows ZIP already includes it. [Set up the extension](docs/BROWSER-TABS.txt).

</details>

<details>
<summary><strong>How do I move a key to another page?</strong></summary>

Tap **Edit** and drag a key to either edge for half a second. Drop it on the next page. An occupied slot swaps the keys. You can also tap **Edit → key → Move**, choose a deck and tap a destination. Tap **Done** before testing live controls.

</details>

<details>
<summary><strong>My phone paired, but OBS is offline</strong></summary>

The PC pairing code and the OBS password serve different connections. Check the OBS server, match the port in the Windows panel and enter the OBS password on the phone. After restarting Clutch Desktop, scan a fresh pairing code. [More connection fixes](docs/CONNECTIONS.md#troubleshooting).

</details>

## Inside the repository

| Component | Source |
| --- | --- |
| Android activities, QR scanner and connections | [Java](app/src/com/clutchdeck/remote/) |
| Controller, gestures and OBS protocol | [HTML, CSS and JavaScript](web/) |
| Windows companion and local pairing panel | [Go](desktop/) |
| Optional browser extension | [Manifest V3](extension/) |

[Changelog](CHANGELOG.md) · [Build and test](docs/BUILD.md) · [Release a version](docs/RELEASING.md) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/raimohan/clutch/issues/new/choose) · [Notices](NOTICE.md)

---

<p align="center">
  Built by <a href="https://github.com/raimohan"><strong>Rai Mohan</strong></a><br>
  <sub>Clutch is an independent companion for OBS Studio.</sub>
</p>
