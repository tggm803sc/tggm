# TGG CONNECT Chrome Launcher (0.1.0)

A small Manifest V3 extension that opens the existing TGG CONNECT operator console. It does not create a second dashboard, relay, task queue, or project registry.

## What it does

- Saves only the CONNECT server origin in Chrome Sync storage.
- Opens the existing `/console` route in a normal browser tab.
- Does not request broad website access or read page contents.
- Does not store operator tokens, GitHub credentials, or other secrets.
- Leaves authentication in the existing console, which holds its bearer token in tab memory only.

The extension is a desktop convenience. Android Chrome does not support ordinary desktop Chrome extensions; use the same Tailscale HTTPS console URL directly in the phone browser and bookmark it.

## Connect Windows Studio to Matrix with Tailscale

1. Start the TGG CONNECT relay on the Windows Studio. Its default listener is loopback-only at `127.0.0.1:10050`.
2. In Windows PowerShell, run:

   ```powershell
   tailscale serve --bg 10050
   tailscale serve status
   ```

   Tailscale Serve publishes the loopback service over HTTPS to devices in your tailnet. Copy the HTTPS `.ts.net` address shown by the status output. Do **not** use Tailscale Funnel; Funnel is public internet exposure, while Serve is tailnet-only.
3. On Matrix, open that HTTPS address followed by `/console`, for example `https://YOUR-STUDIO.YOUR-TAILNET.ts.net/console`. Confirm the page loads while both devices are connected to the same tailnet.
4. In desktop Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select this `chrome-extension` folder.
5. Open the TGG CONNECT extension, paste the Studio's HTTPS origin (without `/console`), choose **Save address**, then **Open CONNECT console**.
6. Sign in to the console with a dedicated, appropriately scoped operator token. Do not paste the master token into the extension or a URL.

If Tailscale Serve asks to enable HTTPS for the tailnet, follow its Tailscale consent flow. Check the output of `tailscale serve status` before sharing the address. To stop serving the relay, run `tailscale serve reset` (this clears Serve configuration on that PC).

## Security boundaries

- Keep the CONNECT relay bound to `127.0.0.1`; Tailscale Serve proxies to it without requiring a public listener.
- Do not configure Funnel, router port forwarding, or a public DNS route for the operator console.
- Keep the CONNECT bearer token out of extension settings, URLs, screenshots, source control and chat.
- Use a dedicated token with only the scopes needed by the operator. Revoke it if exposed.
- The PC must remain powered on, online, and connected to Tailscale for Matrix to reach the console.
