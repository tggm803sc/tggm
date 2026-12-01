# TGG Platform — one-shot local host

This is the coordinated local host path for TGG Deploy, TGG Hub, TGG Source, TGG Projects, TGG CONNECT, TGG CI, and Android/Windows support.

## One command

- Android: open the TGG repository in Termux and run `bash deployment/start-tgg-platform-termux.sh`.
- Windows: run `.deploymentstart-tgg-platform.ps1` in PowerShell 7.
- Linux/macOS: run `node scripts/tgg-platform-start.mjs`.

The launcher:
1. Starts TGG Projects, TGG Source, TGG CONNECT and TGG Native Deploy on loopback only.
2. Creates private local data directories, a TGG Source Git-push token and a TGG CONNECT bearer token.
3. Builds and publishes TGG OS / TGG Hub and browser-based TGG World as separate TGG Deploy releases.
4. Runs the live platform doctor against all four services and their cross-service APIs.

The existing Docker/Caddy bootstrap remains the production-host route. The one-shot launcher is a local development/preview host and deliberately does not expose public ports.

## Service addresses

- TGG OS / TGG Hub: `http://127.0.0.1:8788`
- TGG Source: `http://127.0.0.1:10030`
- TGG Projects: `http://127.0.0.1:10020`
- TGG CONNECT: `http://127.0.0.1:10050`

TGG World is built and published independently as project `tgg-world`. It is selected by the Deploy Host header map; it does not replace the separate Unreal TGG World project.

## Operations

```bash
npm run check:tgg-platform
npm run tgg:platform:doctor
npm run tgg:platform:doctor -- --require-live
npm run tgg:platform:start
npm run tgg:platform:stop
```

The doctor checks repository contracts by default. `--require-live` also requires live health and API responses from Projects, Source, CONNECT and Deploy.

Local state defaults to `~/.tgg/platform` (Android Termux: Termux home; Windows: user profile). Override with `TGG_PLATFORM_DATA`. Service logs and PID files are stored there. TGG Source's generated Git-push token is stored in a mode-restricted local file named `source-git-token`; TGG CONNECT's bearer token is stored in `connect-token`. Neither token is printed or committed.

## Security and production boundary

The launcher binds TGG Source, TGG Projects, TGG CONNECT and TGG Deploy to `127.0.0.1`. TGG CONNECT requires its local bearer token for all API routes except health. TGG Source's Git smart-HTTP pushes require its local token. Do not change Source or Projects to a public bind address: their full REST surfaces are not yet protected by a complete user/account authorization gateway. For public hosting, use a private network and authenticated edge gateway until that TGG access-control milestone is complete.

Android Termux is supported as a local development/preview host, not a guaranteed always-on production server; Android battery management may stop background processes. Windows has both this Node-based local launcher and the existing Docker-based production bootstrap. Public HTTPS still requires a reachable host, real DNS, and ports 80/443.

## Project boundaries

The browser-based TGG World Act I release and Unreal TGG World remain separate. TGG Graphics Studio remains separate from both game runtimes. This platform launcher does not alter game content or replace either renderer.
