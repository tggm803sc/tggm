# TGG SkyDrive — private local preview (v1)

SkyDrive is an opt-in local app inside the existing **TGG Connect** service. It does not replace TGG Projects, TGG Source, the Library MCP, or the artifact relay. GitHub keeps source code; private file bytes stay on the selected local storage. No cloud account, paid API or Internet sync is required.

## Open the actual app

Requires Node.js 20+ (the existing Connect runtime). Use a **new dedicated data root on a healthy drive**; do not point this preview at an existing Connect store, game save directory, music library, or a failing disk. The launcher starts a separate loopback instance and never imports or scans files.

```sh
node tgg-connect/skydrive/launch.mjs --data "/your/chosen/dedicated/skydrive-preview" --port 10052
```

On Windows, quote the dedicated directory path in PowerShell. The launcher prompts for a 16–256 printable ASCII local unlock phrase, confirms it, and generates the unused Connect master credential internally. Enter the phrase in the browser app at **http://127.0.0.1:10052/skydrive/**. Keep the process running while using it; Ctrl+C stops it. Relaunch with the same data root to see the saved folders and versions. The local phrase protects access to the running server but is not disk encryption: the operating-system account and filesystem permissions remain the storage security boundary. If needed, choose a different phrase when restarting.

If an existing development Connect instance is already configured, it can instead enable the opt-in module before startup using the separate `TGG_SKYDRIVE_PASSWORD` environment variable (never reuse the Connect master credential), an explicit loopback bind, and its own approved data root. The original relay API is unchanged when SkyDrive is disabled. The launcher is preferred for the private review to avoid interrupting existing services.

The responsive PWA includes a manifest, original app icon and network-only service worker. On a supporting browser, install it via the browser’s install command or the available Install app button. No private file bytes, passphrase or folder data are cached by the service worker, localStorage or IndexedDB. It is **not** an APK, signed desktop installer, published app or offline file viewer. A real device installation still requires review. The server listens on loopback only: accessing the Studio PC from Android or another machine will require a separately authorized authenticated HTTPS Connect bridge; no public tunnel was created.

## File actions

- Create nested folders; upload explicitly chosen files (128 MiB/file and 2 GiB total by default; configure `TGG_SKYDRIVE_MAX_FILE_BYTES` and `TGG_SKYDRIVE_QUOTA_BYTES` on a dedicated healthy drive). Original bytes and SHA-256 are recorded; failed/oversized uploads do not publish a file entry.
- Browse and search filenames/folder names **only in managed SkyDrive storage**. No OS scan, file-content index, music-library import or background sync.
- Preview bounded UTF-8 text, PNG/JPEG/GIF/WebP raster images, and supported WAV/MP3/Ogg audio in memory; file type is checked against a header signature. No HTML, SVG or PDF is rendered as active content. Download raw original bytes, including formats not previewed.
- Rename a file without changing stored bytes. Add a new version explicitly; earlier versions can still be previewed/downloaded. Stale version writes and duplicate names are rejected.
- No delete, sharing, public link, external transfer or broad desktop/file-system actions in v1. Data stays within the dedicated indexed object store. No destructive migration, production deployment or ordinary-save changes.

## Local AI tool contract — search only

The owner can press **AI search access**, select the current folder, and grant 15 minutes of read-only name metadata access. The server returns a temporary pairing code once; the selected local agent would use it as a Bearer credential. Grants are folder-scoped, include descendants only, are held only as hashes in process memory, expire after at most 30 minutes, can be revoked in-app and disappear on restart. No file bytes, arbitrary paths, broad Connect operations, writing, sharing or deletion are authorized. Use **Open Astro Work Desk** after granting access to open the existing local Astro workspace at its fixed loopback URL. Manually copy the temporary code into Astro’s **TGG SkyDrive** approved-folder search field, never into ordinary chat. No credential is appended to the link, sent automatically, or passed in a referrer. If the workspace is offline, start it from TGG OS first. The separately reviewed Astro Work Desk adapter supports this scoped filename-metadata search; SkyDrive itself does not initiate model execution, launch another service, provide desktop control, or claim voice integration.

| Method and endpoint | Purpose | Owner | Agent search grant |
| --- | --- | --- | --- |
| GET `/v1/skydrive/capabilities` | Enumerate action scope | yes | scoped |
| GET `/v1/skydrive/list?folder=ID` | List child folders/files in approved root | yes | scoped |
| GET `/v1/skydrive/search?q=term&folder=ID` | Find names beneath approved root; at most 250 matches per type | yes | scoped |
| POST `/v1/skydrive/agent-grants` JSON `{folder,minutes}` | Create a temporary scope (1–30 minutes) | yes | no |
| GET / DELETE `/v1/skydrive/agent-grants[/ID]` | Inspect nonsecret grants / revoke | yes | no |
| POST `/v1/skydrive/folders` JSON `{parent,name}` | Create a folder | yes | no |
| POST `/v1/skydrive/files?folder=ID&name=NAME` (raw bytes) | Upload new file | yes | no |
| PATCH `/v1/skydrive/files/ID` JSON `{name,base}` | Rename using the current version ID | yes | no |
| GET / POST `/v1/skydrive/files/ID/versions[?base=LATEST]` | List versions / add raw bytes | yes | no |
| GET `/v1/skydrive/files/ID/versions/VERSION/download` or `/preview` | Read version bytes | yes | no |

Use `root` for the owner’s top-level folder. An agent that omits `folder` starts at its granted root; it cannot escape the scope. Agent list/search omits global quota usage, and ancestor breadcrumbs before the approved root are removed.

**Next integration:** use the existing TGG Library MCP and Connect permissions to add explicit, user-approved read-only workstation-folder discovery (specific allowlisted paths, no writes, no secret directories, no background scan). The existing Astro Work Desk has its own reviewed local-model adapter, reached through the fixed owner-click handoff above. Physical device pairing and approval of a real owner folder remain separate. Add secure cross-device connection only after a separate physical-device pass.

## Development checks

```sh
node --test tgg-connect/test/skydrive.test.mjs
npm run check:tgg-connect
```

This revision intentionally doesn't enable SkyDrive in deployment scripts or publish any files. OS access, a physical desktop/Android installation, live model calls, real cloud sync, and existing library migration remain pending.
