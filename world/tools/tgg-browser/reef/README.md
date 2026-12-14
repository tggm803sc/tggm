# TGG Reef — TGG-owned cloud browser agent

**TGG FIRST. FREE FIRST. GITHUB FIRST. ONE TGG OS.**

TGG Reef is TGG's independently developed, no-external-API-key browser workflow foundation, inspired by the public *category* of TinyFish-style cloud browser agents. It builds on the existing TGG Browser Engine and Playwright instead of adding a second browser implementation or buying a browser API.

## First release (v1)

| Capability | Implemented | Boundary |
| --- | --- | --- |
| **Reef Browser** | Disposable hosted Chromium runs using GitHub Actions | No user machine, persistent browser or saved credentials |
| **Reef Fetch** | Read a reviewed public HTTPS site and extract text/links | Only hardcoded approved sites; no arbitrary URL input |
| **Reef Tasks** | Deterministic multi-step mission recipes and assertions | No arbitrary JS, shell execution, form submission, or AI inference |
| **Reef Watch evidence** | Screenshots, JSON data, request/error counts and text SHA-256 | Compare artifacts manually; no automatic recurring monitoring yet |

Available reviewed missions: `example` (public smoke) and `tgg-world` (public TGG World portal). The main TGG mission is intended for a separately authorized live public-read verification; the PR test runs only the non-authenticated example.com demo.

This is **not yet** a general language-model-powered browser agent. It cannot reason from open-ended goals, sign into arbitrary accounts, use a credential vault, bypass bot defenses, run remote CDP browser sessions, or autonomously update websites. None of those features is claimed as built.

## Hosted workflow

The new `.github/workflows/tgg-reef-browser.yml` has two jobs:

1. `guardrails`: syntax and negative security tests on GitHub.
2. `public-browser-smoke`: an isolated Chromium runner that visits only public `example.com`, asserts its heading, extracts content and links, and uploads evidence (JSON + screenshot, seven-day retention).

After the draft passes review and an owner separately authorizes any activation, choose **Actions → TGG Reef Cloud Browser → Run workflow** on the default branch and select either reviewed mission. The workflow has **contents: read** only and cannot open PRs, publish, merge, change saves, or deploy.

No paid TinyFish account, external API token, Playwright cloud subscription, external VPN/proxy, or extra browser server is required. GitHub's infrastructure still authenticates the standard checkout and counts runner minutes against available Actions limits. This is **no new user API key**, not a claim that all underlying infrastructure has no authentication.

## Browser isolation and limitations

- Fixed reviewed origins: `https://example.com` and `https://tggm803sc.github.io`. A mission cannot select a new host at runtime. Adding a host requires a code review and new safety tests.
- Only same-origin HTTPS GET/HEAD resource requests are allowed. POST/PUT/PATCH/DELETE and requests to non-approved hosts are blocked at Playwright routing. Service workers, WebSockets and downloads are blocked.
- The runner never executes mission-supplied code and never clicks arbitrary buttons. Its `openLink` action reads an anchor URL and performs an approved GET navigation, avoiding click handlers.
- New browser contexts have no persisted cookies, storage state, browser profiles or third-party credentials.
- Results expose public text and screenshots, trimmed URLs (no query strings), and limited diagnostics. Treat evidence as potentially sensitive if the approved site later begins displaying private data; do not add private login missions without separate security design.
- A GET request may still have side effects on poorly designed websites; the read-only claim is bounded to reviewed public pages and the absence of intentional mutations, **not a mathematical guarantee about third-party servers**.
- HTTPS network reachability, CAPTCHA handling, proxy rotation, human-level reasoning and other commercial TinyFish services are not replicated by this release.

## Add a reviewed mission

A mission is a committed JSON file under `reef/missions/`, validated against an exact allowed origin. Supported steps:

| Step | Purpose |
| --- | --- |
| `goto` | Go to a same-origin HTTPS URL |
| `wait` | Wait for a visible CSS selector |
| `assertText` | Confirm a selected element contains an expected string |
| `extract` | Read bounded text content from a selected element |
| `links` | Return up to 20 same-origin sanitized anchors |
| `openLink` | Follow an existing anchor with a safe navigation, without clicking |
| `screenshot` | Capture a viewport PNG into the evidence artifact |

The approved-mission lookup and fixed origin are in `policy.mjs`. New mission names require an explicit code change to that map; an unreviewed file is not automatically runnable.

Sample validation from the repo checkout (in a disposable CI runner, not The-Studio):

```sh
cd world
node --test tools/tgg-browser/reef/policy.test.mjs
node tools/tgg-browser/reef/run.mjs plan example
node tools/tgg-browser/reef/run.mjs run example
```

## Current owner gate

This branch is a **draft PR**, not an activated production service. All existing PRs #522, #531, #537, #588, #589 and #592, `main`, live game saves and The-Studio remain out of scope. No service deployment or website write is part of this implementation.
