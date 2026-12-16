# TGG Work Board (draft)

A Jira-inspired read-only board over the existing `docs/TGG-WORLD-100-DELIVERY-QUEUE.md`. It makes **no new copy of the tracker** and creates no GitHub issue. Supply the canonical queue Markdown and its exact commit by JSON stdin, plus optional current status receipts and ticket proposals. Render JSON for tools or Markdown for people. The unstructured queue notes are not treated as status claims.

Entry: `node tgg-projects/work-board.mjs < board-input.json`. Input keys: `markdown`, `queueRevision`, optional `format` (JSON default or Markdown), `evidence`, `drafts`. Evidence uses `queueId`, `queueRevision`, `status`, `note`; verified QA also requires a full `buildRevision`, `method` (browser, emulator, physical_device, hosted_ci or fixture), and an owner-repository GitHub PR/run/job/artifact/commit `reference`. Older queue revisions cannot move a ticket. This validates receipt shape, not GitHub authenticity; receipts are marked caller-supplied and grant no release approval.

Manual or Voice Actions handoff: `{ "kind":"ticket_draft", "title":"Check garage camera", "description":"Capture exact build and walkthrough.", "queueId":"009" }`. Titles are limited to 120 characters and descriptions to 6,000 to accommodate Voice Actions context. The optional queueId links a draft to existing work. It does not get a new board ID, change the source queue, or submit automatically. An owner must review any later write. No bot, network, model, account, or paid connector.

Test: `node --test tgg-projects/work-board.test.mjs`.
