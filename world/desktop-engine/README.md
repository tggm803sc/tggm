# TGG Engine Studio 2027 · Windows desktop alpha

This is the first native Windows editor for the existing TGG World runtime. It packages the real Game Studio viewport and tools, not a second world or a dependency on Unreal/Unity. Three.js remains the shared renderer so the same project can target desktop and browser.

Use the portable **TGG Engine Studio Windows x64** ZIP from a verified build. Extract the entire ZIP and open `TGG-Engine-Studio.exe`; keep the `web` folder beside the program. Requires the Microsoft Edge WebView2 Runtime. This alpha is unsigned and is not a system-wide installer.

- **Playtest / Live Editor** opens the disposable game and live scene panel.
- **Production Tools** opens the existing production suite.
- The bundle runs from a local virtual origin, without a local network listener or external sites. Its build-specific profile does not share the Chrome or Edge browser's career data.
- The desktop shell intentionally does not activate TGG Remote, provide arbitrary Windows control, publish the game, or access a normal career.

The initial Windows check is **packaging and entrypoint validation**, not physical Windows UI or performance proof. Next: edit one scene prop, export a revision, play the same scene, and verify persistence on The Studio. Focus the next shared-life slice on the existing apartment grid, smart refrigerator action, needs update, and save/resume. The desktop and browser use the same engine code; fixes should not fork.

### Local discovery status

The native title and workspace have stable accessible names. The status bar distinguishes **Native Studio starting**, **Native Studio ready**, and whether the local **Shared Test Room** panel is open. **Check Game Room** reads only the embedded Studio page and queues no additional check while one is pending. An open panel does not prove that the game is running, that Windows screen sharing works, or that a desktop-control bridge is connected. This does not change access to a different app or desktop window.

The `--verify-studio-discovery` packaging check inspects the starting accessibility properties without displaying a window. The browser fixture checks the room panel independently in the actual Game Studio page. Neither replaces a physical Windows / screen-sharing check.

### Disposable native Input Lab

Open **Input Lab** from the existing Studio toolbar, or run the same executable with `--input-lab` (no game or bundle opened). This is a visible, view-only test window. Select **Allow (30 seconds)** and then **Run fixed sample**. The app uses Windows UI Automation only for its own known process, window and exact two fixture controls: set a fixed synthetic text value (ValuePattern) and invoke the confirmation button (InvokePattern). It checks the text and a changed pixel rendered from its own form into a temporary in-memory bitmap. These are semantic native UI operations, not physical keyboard/mouse injection or monitor capture. The permission ends on Take Back, focus loss, closing, or 30 seconds; the sample is one-shot. No network, public routes, external targets, game saves, capture files, clipboard, or credentials. It is separate from and does not extend the existing Shared Test Room game-only receiver or Connect policy rehearsal. The hosted test switch `--verify-input-lab` runs a fixed disposable fixture, not an unattended production control mode; a noninteractive runner fails closed. Actual Windows device/operator control remains unverified.

The optional Astro / Connect metadata handoff accepts only the fixed `tgg.input-lab.intent.v1` JSON (no target, text, command, file, or credential fields). Paste it into the dedicated field, select Review, then explicitly select Allow and Run. An intent expires in at most five minutes; native grant remains max 30 seconds and expires on focus loss. The request is consumed on Allow, once per open fixture, even if revoked. A matching `tgg.input-lab.receipt.v1` appears only after the native UIA value/read, button action, and in-memory render pixel all pass. Copy only the synthetic receipt for Astro/Connect review; no automated transport, durable replay registry or cryptographic remote attestation. No real files or clipboard APIs. The hosted fixed fixture verifies intent validation, no self-grant, actual native sample with receipt, reuse refusal, Take Back and expiry.


**Local virtual keyboard / pointer** is a subview of the existing Input Lab, not
a new application or transport. The visible owner-generated 60-second local
code selects a same-window test controller in view-only mode. A separate
owner Allow enables a 30-second, 12-action maximum synthetic pad; Take Back,
focus loss, closure, expiration or completion removes pairing and permission.
Fixed virtual keys modify only the disposable text field. A drawn pointer
moves only on the form's 3×3 test grid; the explicit click succeeds only on
its highlighted cell with the synthetic text, and checks an in-memory own-form
render pixel. A bounded in-memory audit records the fixed action types, pairing,
permission and revocations without storing the pairing code. It never moves the Windows cursor, injects OS keys, captures any
desktop window, acts on another app, or reads real files. Same-process UIA on
exact owned native control identities exercises the real virtual buttons in
the hosted Windows verifier. This is a local pairing rehearsal, not actual
phone-to-PC remote transport or a TeamViewer replacement. No new network,
service, startup entry or existing Connect authority is added.

### Same-user local Connect requester (opt-in fixture only)

Choose **Create local Connect ticket** in the existing virtual pad while
view-only. The native window creates one ephemeral CurrentUserOnly named pipe
and a 60-second one-use capability. Manually copy the ticket to the existing
Connect owner pairing screen; no clipboard API or persistent token file.
The owner pairs one exact dedicated requester credential on Connect.
The native window accepts only the fixed request envelope, exact session,
capability, requester adapter ID, request ID, credential ID and expiry.
Pairing remains view-only; owner must return to the visible fixture and select
Allow. At that point only the fixed ten synthetic virtual-pad actions execute,
with focus, expiry, budget, live-pipe and 30-second checks on every action.
The same-window render/value proof emits a correlated bounded receipt.
Take Back / peer disconnect / focus loss after Allow / expiry / completion
close the scope; no repeated automatic grant, general key/mouse, desktop
capture, files, network transport, startup or real app/game action. The
native UI identifies the requested adapter from the paired metadata; actual
credential verification is performed by Connect only. Hosted fixture uses
same-user real named pipe and own-window UIA to prove no grant before Allow,
wrong ticket refusal, Take Back, fixed actions and receipt; separate owner
workstation and deployed agent-link verification remains necessary.

The separately registered `tgg-codex` requester uses the same exact disposable fixture action; no editor or OS control is granted. The synthetic named-pipe fixture checks that distinct requester in the successful receipt; existing Astro Take Back and wrong-capability proof remain. Private Codex controller draft #41 is source-only, and actual distinct-requester broker/native integration is a separate gate.
