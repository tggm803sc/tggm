# TGG Fish — TGG-owned cloud browser agent (v1)

TGG Fish extends the existing **TGG Browser & Automation Engine** rather than adding a duplicate browser stack. It runs Playwright/Chromium on disposable GitHub Actions Linux runners. **No new model API keys, paid AI subscriptions, user-provided browser credentials, or Windows/The-Studio execution are required.** GitHub Actions still uses its platform-provided short-lived read credential to check out this repository.

## What is implemented

| Mode | Behavior | Evidence |
| --- | --- | --- |
| **Inspect** | Open an approved public page; inspect HTTP status, title, headings, and a short text sample | Screenshot + JSON + Markdown |
| **Extract** | Extract headings, paragraphs, a bounded table sample, and same-origin public links | Screenshot + structured JSON + Markdown |
| **Compare** | Open two different pages on the same approved site and compare headings/titles | Two screenshots + structured comparison |

Initial public destinations: TGG World on GitHub Pages, TGG GitHub repository, MDN Web Docs, English Wikipedia, and example.com (smoke tests).

This v1 is deliberately **deterministic**, not a general AI reasoning or fully interactive browser automation service. It does not interpret arbitrary natural-language goals, fill forms, click purchase or submit controls, log in to accounts, store browser profiles, scrape private data, or submit changes to websites. Those would require separate design and explicit permission gates.

## GitHub usage (after owner-approved activation)

1. Keep the feature in its own **draft PR** for review and check that its policy regression suite succeeds.
2. Only after the owner separately authorizes merging the workflow onto the default branch, open **Actions > TGG Fish Cloud Browser > Run workflow**.
3. Choose an approved site and one of the read-only modes. Optionally supply a **relative** public page path within that site's configured base path (no leading slash, query, fragment or full URL).
4. Download the **tgg-fish-public-browser-evidence** GitHub Actions artifact. It contains report.json, report.md and one or two screenshots. Artifacts expire after seven days.

Example: site **mdn**, mode **extract**, path **JavaScript**. The browser will read the public MDN page below its fixed Web Docs prefix. It will not accept a URL pointing to localhost, an internal network, or any other host.

For compare mode, provide a second distinct relative path on the same approved site. All three modes are read-only.

## Security boundaries

- Public HTTPS only. The workflow does **not** accept an arbitrary hostname or user-supplied browser script.
- All routed browser network requests must be HTTP **GET**, use HTTPS, and remain on the selected site's exact origin. Redirects to another host are blocked.
- Service workers are blocked in this isolated session, and pop-up pages are closed.
- No login, cookies from prior runs, arbitrary JavaScript evaluation supplied by callers, form submits, POST/PUT/DELETE, or writes to GitHub.
- Requests for local or cloud metadata addresses are rejected by the fixed-origin policy.
- Evidence is bounded (title, paragraphs, headings, same-origin links, tables and visible screenshots). HTML source and authentication storage are not saved.
- Cross-origin fonts, stylesheets or scripts may be blocked, so some websites will render incompletely. This is an explicit security/functionality trade-off, not a claim of complete website coverage.
- CI tests cover URL injection, traversal, unapproved sites, disallowed verbs, non-HTTPS requests, compare requirements, and unsafe links.
- The hosted workflow uses **contents: read** and does not require any GitHub repository write privileges or cloud API tokens. GitHub Actions usage limits still apply.
- It does not merge, deploy, publish, update production saves, activate CONNECT, modify existing protected drafts, or access The-Studio.

## Developer test commands (hosted; not required on user's PC)

Run on a disposable GitHub Actions runner:

~~~sh
node --check world/tools/tgg-browser/fish/policy.mjs
node --check world/tools/tgg-browser/fish/run.mjs
node --test world/tools/tgg-browser/fish/policy.test.mjs
~~~

The approved cloud-browser runner uses the existing World Playwright dependency. Full browser execution is owner-triggered only after an authorized merge onto the default branch. Green policy tests alone are not proof of a successful live browser session.

## Future owner-gated phases

- Explicit per-site workflow recipes (navigation, selection, search) with individual reviewable actions.
- Public multi-page research with source deduplication and citation records.
- Approved, isolated account profiles, only if the user chooses to connect them.
- Read-only scheduled checks and a first-party TGG control panel.
- A TGG-local model adapter *if* a suitable no-key runtime becomes available; no provider is silently assumed.

**TGG FIRST. FREE FIRST. GITHUB FIRST. ONE TGG OS.**
