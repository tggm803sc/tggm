# TGG Bridge — evidence handoff only

This is a read-only handoff for one existing Auto Next [#754](https://github.com/tggm803sc/tggm/pull/754) item, not a new queue or a team dispatcher. It routes exact evidence to Bonnie (queue), Matrix (builder), and Superstar (visual QA). These are labels, not agent identity, messages, access, approval, or an account assignment. The release gate remains the existing Auto Reviewer [#732](https://github.com/tggm803sc/tggm/pull/732) and canonical Shipper [#849](https://github.com/tggm803sc/tggm/pull/849).

```sh
node tgg-review/team-evidence-bridge.mjs < tgg-review/team-evidence-bridge-720.json
node --test tgg-review/release-evidence.test.mjs tgg-review/team-evidence-bridge.test.mjs
```

The sample is an actual point-in-time observation of read-only GitHub connector metadata for #720: exact PR and base, 11 specified successful workflows, a two-parent trial build and matching Sequence 01 job/artifact, two requested reviews, zero submitted. It is an archived snapshot, so the CLI stops showing it as current after 15 minutes. Tests evaluate it at the recorded observation time. This adapter checks bound fields against reviewed pins, not authentication of arbitrary input; a new source-backed observation requires direct connector collection, not copying this JSON and changing the time. Review requests are not review submissions. Supplied receipt flags or role names never reach the Shipper as approvals. A successful handoff still exits 1 (release held), and malformed input exits 2.

No external routing, GitHub writes/reviews, device access, install, queues, auth keys, merge, or deployment is implemented here.
