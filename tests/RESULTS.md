# Clutch 2.1 personal build checks

> This is the archived test report for the personal edition. The GitHub build has its own Android ID, signature and font. The tests below describe the original kit.

## Scope

The integration test ran the packaged HTML, CSS and JavaScript in headless Chromium, the Android network transport on the JVM, a local Linux build of the Go companion and a real isolated OBS Studio 30.2.3 instance. The test bridge uses loopback. A virtual audio sink supplied a tone. Test scenes contain colored sources. The Windows desktop adapter was replaced with an inert entry and explicit unsupported-operation errors. The live output went only to a local FFmpeg RTMP listener.

## Deck gestures

- Simulated touch drags from every one of the nine positions and checked the saved layout after every drop. Repeated with app and website shortcuts, with the private flag and label preserved, plus scene, source, OBS hotkey, combined action, mic and media controls.
- Swapped occupied slots, moved into a blank slot, crossed both edges to another deck, cancelled midway through a cross-deck move and restored the original layout. New deck, Duplicate, Delete and last-used page persistence passed.
- Swiped across Mic, Record and empty keys without activating an action. Checked the first Edit tap after a swipe down. Tested Back through the bridge and checked that the Android immersive request is made on entry and reversed on exit. Actual Android system bars still need phone testing.
- Verified a grid of nine visible keys without toolbar, navigation or side mic at 320×568, 393×814, 740×360 and 854×393. Tested upgrade logic on 129 full legacy decks without replacing any of their keys.
- The full-screen Mic key controlled the virtual mic during a real recording. The saved audio included 2.47 seconds of silence between audible segments for a deliberate 2.4-second mute.

## Other checks

- Decoded the companion QR with ZXing, compared the codes, approved the controller in the PC panel and connected both pinned TLS sockets. Blocked an unapproved OBS relay and another controller. A wrong OBS password left the PC pairing intact. Direct OBS login also passed.
- Verified all 88 bundled SVGs have visible geometry, the supplied Brockmann font is actually used and AMOLED black is the default. Checked the controls at 320×568, 360×760, 412×890, 740×360 and 833×350. Tested themes, full-screen mic, multiple pages, site and app pinning, assignable mic, moving keys and drag reordering.
- One tap each way changed the OBS input. Guarded unmute worked when activated separately. A dropped command produced an unknown microphone state and was not replayed during reconnect. Connection suspend, resume and preview refresh passed.
- Verified an empty Clutch Black scene and completed transition before a desktop action was requested. A disabled source added to that scene prevented private dispatch and kept the previous scene active. The test removed the temporary scene item. Restoring video required confirmation.
- Verified repeated Program frames, source visibility, scene selection, Studio Mode preview and Take, audio levels, fader adjustment, channel settings, program snapshot, advanced request, hotkey pinning, recording pause and resume, replay capture and playback, automatic and manual return. FFprobe found both audio and video in the recorded file and clip.
- The local stream sent H.264 video and AAC audio. Live mute and stop passed. FFmpeg reported an input/output end condition when OBS disconnected from the local listener. No public broadcast was made.
- Go tests including the race detector covered manual shortcut file writes, HTTPS and adapter filtering, pairing and command checks, in-memory YouTube responses and a local WebSocket extension client. Windows amd64 compilation and go vet passed. Two portable executable builds matched byte for byte.
- APK v2 and v3 signatures, alignment and asset equality passed. Package com.clutchdeck.remote, version code 4. Signing certificate SHA-256 matched Clutch 2.0.

## Remaining device checks

No physical phone, camera, tethered cable, Wi-Fi router, Tailscale link or Windows session was available for this run. Check hardware pairing, Windows application enumeration, icon extraction, window focus, system and per-app audio and the browser extension on the actual PC. YouTube was tested with link parsing and simulated API results. A real channel, embed permission, API key and live chat were not available.

Local timings are not device benchmarks. The test measures the time until the control code issues a request and later obtains a reply. The loopback test used a synthetic tap, a local connection and an isolated OBS instance. End-to-end delays will vary with device and network conditions. The app shows actual OBS round trips on the current connection. The encoded recording test verifies the change in audio. Audience delay was outside the scope of this check.

## Running the harness

Use an isolated disposable Linux profile. The harness changes scenes, starts recordings and edits audio, so do not point it at a production PC. Run go test -race ./... in desktop for the independent Go checks. For the integration harness use an authenticated fixture on loopback port 14455, scenes Gameplay and Facecam, Mic/Aux, a source in Gameplay, working recording and an enabled replay buffer. Prepare and start the fixture separately. Ensure the recording paths are readable to FFprobe.

Build the desktop test binary with go test -c -trimpath -o /path/to/lab in the desktop folder. Compile tests/Bridge.java, tests/ReadQR.java and app/src/com/clutchdeck/remote/Transport.java to a JVM test directory with the three libs JARs. Set LAB_CP to that directory plus the JARs, LAB_SERVER to the test binary, OBS_FIXTURE_PASSWORD in the environment, and CHROME to the Chromium binary. Install Playwright for Node. From a new output folder run node /path/to/clutch/tests/run.cjs. Use EXPECT_TONE=1 with a continuous tone. For the optional stream test, configure only a private loopback RTMP sink at port 19079 with path /live and start the matching listener before setting LOCAL_STREAM_TEST=1. The harness checks the configured server before it starts a stream. Use HD=1 for higher-resolution captures. Do not publish fixture credentials or the test panel address.
