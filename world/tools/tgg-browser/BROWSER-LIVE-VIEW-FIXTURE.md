# Browser Live View: local handoff fixture

Open Game Studio -> TGG Browser Live View -> Open disposable preview.
The owner and simulated guest in the same browser show one fixed studio
illustration. The owner offers handoff; the guest has 15 seconds to accept.
A guest lease lasts 45 seconds and returns to the owner. Take Back takes
effect immediately. Stop or hiding/leaving the document closes the sample.
Control changes invalidate all commands from the prior epoch; commands
also require the next sequence number. Only Desk, Checks, and Toggle lamp
change this fixture.

This is **not** authentication, a browser-sharing server, a phone pairing,
or an external session of any kind. Owner/guest are simulated capabilities
in one page, not network principals. The feature creates no network
requests, capture, credentials, navigation, storage writes, or device input.
The ordinary Game Studio surrounding it is unchanged. The acceptance test
uses the existing TGG Browser Playwright engine on loopback, not a physical
phone or desktop sharing.
