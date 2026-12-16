# TGG Visual Intelligence: Evidence Search

The existing Navigator answers code-path and repository text queries. This separate offline command ranks approved TGG documentation and QA evidence with a few explicit TGG language aliases. It emits compact matching snippets, exact source paths, line numbers, headings, and revision IDs. It does not walk directories, fetch URLs, contact a model, write an index, or persist an input corpus.

Run `node tgg-intelligence/evidence-search.mjs < input.json`. Pass a JSON object with `query`, `documents`, optional `kind` (`docs` or `receipt`), and optional `limit`. Each provided document requires `path`, `revision` (40 lowercase hex), `kind`, `title`, and approved `text`. Documentation paths must start with `docs/` or `world/docs/`; receipts must start with `qa/receipts/`. Result snippets are literal source lines, not claims that the evidence passed or is fresh. Revision provenance is supplied by the caller, not independently fetched. Redaction addresses common credential shapes only: supply only content already approved for this search. Fixtures in the tests are synthetic; no private evidence is distributed.

Test: `node --test tgg-intelligence/evidence-search.test.mjs`.
