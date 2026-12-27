# TGG Local Work Ticket: Game Studio export

Matches the exact original AI Studio [#35](https://github.com/tggm803sc/tgg-ai-studio/pull/35) importer at `911eb6437fce1875fe923c27a5bd6bd3b08f7cda`.

1. In the existing Game Studio's Cross-department backlog, add/select one task. Expand **TGG Local Work Ticket**.
2. Choose the Work Desk project and review lane (plan, code or test). Only the selected task's ID and title are available; the title is editable. Manually enter non-sensitive evidence expectations. Owner, definition, other tasks, project contents, files, save data, credentials and provider selections are not copied.
3. **Review local work ticket** computes SHA-256 over the exact compact UTF-8 six-field JSON. Copy or download only the reviewed ticket, then manually paste it into the private existing Astro Work Desk matching project. A change invalidates the review. No network/model call, automatic dispatch, storage change during export, cross-origin link, local service exposure or work execution occurs here.
4. The private Astro importer independently validates the ticket hash and requires a separate explicit installed-local-model selection and Generate action. Proposal-only receipt; not a test or release receipt. No paid/cloud fallback.

The browser test actually selects a task through normal Game Studio controls, creates a local copy/download, and validates the exact bytes using the pinned #35 importer parser. The fixture under test/fixtures is an exact test-only copy of the user's existing importer source (Git blob 731b1a87889dc5587b3833c6ac9277ac16314b26); it is not bundled into the product. Hosted acceptance does not run a model or certify The-Studio/Android/physical hardware. No production merge/deploy.
