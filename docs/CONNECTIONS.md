# Connections and privacy

[Quick start](../README.md#quick-start) · [Browser tabs](BROWSER-TABS.txt) · [Hinglish setup](SETUP-HI.txt)

## Choose a connection

| Mode | What you can control | Where to connect |
| --- | --- | --- |
| Direct OBS | Scenes, sources, mic, mixer, outputs, replay and Monitor | Enter the PC’s private IPv4 address and OBS WebSocket port on the phone. |
| Desktop with OBS | OBS plus Windows apps, audio, media and optional tabs | Pair the phone with the Windows panel. Then enter the OBS password on the phone. |
| PC controls only | Windows apps, volume and media without connecting to OBS | Pair with Desktop and tap **Use PC controls only**. |

**USB** means enabling USB tethering after you connect the data cable. Choose the tethered Ethernet adapter in the Windows panel. **Wi-Fi** requires a route between devices. Guest networks can isolate clients. For separate networks, a private VPN such as Tailscale can work if both devices can reach one another.

Keep OBS authentication enabled. Keep the panel, console, QR codes and passwords off stream. Do not forward ports on your router.

| Service | Endpoint | Purpose |
| --- | --- | --- |
| Windows panel | `127.0.0.1:45919` | Local browser panel and optional extension |
| Paired controller | Selected private IPv4, TCP `45920` | Phone to Windows, with the session certificate checked against the QR fingerprint |
| OBS WebSocket | Default TCP `4455` | Desktop connects over loopback. Direct mode connects from the phone using a plain WebSocket. |

Use direct mode only over a trusted link or private VPN. Match both codes before authorizing a phone. A paired phone can operate OBS and launch PC shortcuts. Choose **Unpair & stop** to revoke access. After restarting the companion, scan a new QR.

## Switching windows

**Switch only** asks Windows to focus or launch the shortcut. Display Capture can show the newly opened window. Windows may decline focus for an elevated app or a full-screen game.

**Hide output first** checks that the dedicated `Clutch Black` scene has no scene items or filters, waits for it to reach OBS Program and checks the transition. A failed check stops the launch. If the PC switch itself fails, Program may stay black. Switch back to the intended window and confirm **Restore** when ready.

This only addresses the regular OBS Program picture. Audio, independent recorders, local displays and screen shares can continue. **Mute & hide** also mutes the selected OBS input. Desktop audio is separate. Other controllers can change scenes. Rehearse with a private recording before going live.

## What stays on each device

- **Phone.** Remembered connection secrets use Android Keystore-backed encryption. Deck labels, site addresses and preferences use ordinary app storage. Keep tokens out of shortcuts. Forgetting a connection leaves the layout intact.
- **Windows.** The helper keeps portable shortcut paths in its local `Clutch/Apps.json` settings. It reads shortcuts, visible windows and audio sessions for the controller. Some apps will be missing.
- **Tabs.** The optional extension shares regular HTTP(S) tab titles and IDs with Desktop. Titles can be sensitive. Incognito and internal browser pages are excluded. Disconnect the extension to stop sharing.
- **YouTube.** Watch opens the player separately. Optional read-only chat and public counts require a personal YouTube Data API v3 key on the PC. Restrict the key to that API. The PC holds it in memory and contacts Google while polling. Quotas and availability apply. Clear it or quit the companion to remove it.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Phone cannot pair | Select the active adapter again after changing cables or networks. Check client isolation. Allow only the intended device and adapter in your firewall. |
| Desktop connects but OBS does not | Match the WebSocket port and enter the OBS password. The desktop pairing QR and the OBS login are separate. |
| Mic state is unknown | Check the OBS mixer before acting. A dropped mute request is not replayed on reconnect. |
| Monitor looks delayed | It samples Program while open and has no sound. A smaller preview reduces load. The millisecond display measures an OBS request round trip. |
| A saved replay goes on air | Playback uses Program and includes clip audio. Keep Clutch open for automatic return or switch manually in OBS. |
| Windows does not focus a game | Try borderless mode and pin the running game window separately from the launcher. |
