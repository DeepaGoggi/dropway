# Dropway

[Open Dropway](https://deepagoggi.github.io/dropway/) on both devices to send files and text between two browsers.

1. Open **Show QR code** on one device and scan with the other device's camera. Alternatively, enter the six digits displayed on the other device.
2. Check that the requesting code matches the screen you expect, then click **Accept**. Only pair with trusted devices.
3. For hands-free receipt on a PC, use **Choose folder** in desktop Chrome or Edge and grant access to a dedicated transfer folder. Do this before sending. The folder selection lasts for this tab session.
4. On a phone, tap **Choose files**. Select **Gallery** for photos and screenshots, **Videos** for clips, or **Browse files** for device storage and SD cards. The phone and browser control the next screen. If you only see storage folders, try opening Dropway in Chrome on Android or Safari on iPhone.
5. Choose multiple files, drag files in, paste a screenshot, or use **Text**. Keep both screens awake and both tabs open until the transfers finish. Use the transfer list to preview supported files, copy text or download items.

## How it works

GitHub Pages serves the static site from `docs/`. PeerJS Cloud coordinates connections. Its signaling service handles connection metadata including peer IDs. WebRTC data channels carry the transfer, directly when possible or via a TURN relay. No file storage backend, database, user account or analytics is configured. The public repository contains only the app and test code.

The six-digit code is a temporary address. Verify the other screen before accepting. Anyone you pair with can send files while the connection is active. Use a dedicated folder, never run unknown files and disconnect when finished.

Files, text and history in the page disappear on reload. Files written to a folder or downloaded remain on disk. Auto-save covers common photos, media, PDFs, modern Office documents and text files. Apps, scripts and other types require a manual download. Preview support varies by browser. File sizes are subject to browser storage, memory and free disk space. A canceled transfer may leave an empty file in the selected folder.

Both devices need internet access for pairing. Some firewalls or networks can block WebRTC. Try using the same Wi-Fi network and reload both pages to get new codes. A suspended tab or lost connection can interrupt a transfer. Reconnect and retry from the sending device.

## Development

Use Node.js 22 or newer. Run `npm ci` and `npm run build`, then serve `docs/` on localhost or over HTTPS. Edit the JavaScript in `src/`. The HTML, illustrations and styles are maintained directly in `docs/`. Rebuild and commit the static bundle with source changes. Third-party notices are in [credits.txt](docs/credits.txt).

Run `npx playwright-core install chromium` or set `BROWSER_PATH` to an installed Chromium executable. Run `npm test` for a two-browser smoke test with synthetic files. This needs a live connection to PeerJS. It uses an isolated browser storage directory for the folder test. Set `TEST_URL` to test a deployed build.

