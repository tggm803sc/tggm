# TGG Native Coding Agents — no external AI API keys

Four TGG-owned GitHub coding lanes, built alongside TGG Agent and Code Doctor. This first release is a **deterministic patch assistant**, not a replacement for an LLM's ability to invent a fix from an arbitrary bug report.

| Agent lane | Role | Editable area |
| --- | --- | --- |
| **TGG Scout** | Copilot-style issue intake and simple fixes | docs/, TGGDocs/ |
| **TGG Forge** | Claude-style engineering and source patches | tgg-agent/, tgg-intelligence/, scripts/ |
| **TGG Parallel** | Codex-style regression and test fixes | tgg-connect/test/, world/scripts/ |
| **TGG Cloud** | Cursor-style cloud sandbox source edits | tgg-app/src/, world/src/ |

Each mode accepts exactly one bounded recipe on one file per run: **replace-exact**, **ensure-final-newline**, or **trim-trailing-whitespace**. No external model is used. This version cannot infer arbitrary code fixes, reason autonomously across multiple files, or create fully general AI-generated PRs.

## Issue format

Create an issue describing the bug, with a single machine-readable block like:

~~~markdown
Fix the specific documentation typo.

<!-- tgg-fix:v1
{"kind":"replace-exact","path":"docs/example.md","find":"teh","replace":"the"}
-->
~~~

The file must already exist and be in the selected agent's allowlisted directory. Exact replacements must have precisely one match. Unsupported fields, unsafe paths, ambiguous matches, and no-op changes fail closed.

## GitHub workflow

After a separately authorized merge of this draft to the default branch, go to **Actions > TGG Native Coding Agents > Run workflow**, provide the issue number and select an agent. The default is **preview only**, with no repository changes. Explicitly choosing **create_draft_pr = true** creates a new isolated star/tgg-agent-* branch, checks the patch, commits one file and opens a draft PR. There is no auto-merge, deployment or release.

No additional API keys, paid AI accounts, local Windows setup, or TGG production services are required. GitHub Actions itself still uses GitHub's ephemeral built-in GITHUB_TOKEN for the issue read and authorized branch/PR write. That is a platform-managed credential, not literally zero GitHub authentication. GitHub Actions quota/plan limits may apply; repository settings must permit workflow-created PRs.

The workflow can run PR safety tests now, while the dispatch/PR-creation capability stays inactive until the workflow exists on main following independent owner approval. Protected PRs #522, #531, #537, #588, #589 and production are untouched.

## Read-only validation

~~~sh
node --check tgg-native-agents/agent.mjs
node --test tgg-native-agents/agent.test.mjs
~~~

The workflow never executes issue-supplied shell commands and does not read repository secrets or use pull_request_target. A successful syntax/test result is not proof of arbitrary application correctness. Human review and relevant CI remain mandatory.
