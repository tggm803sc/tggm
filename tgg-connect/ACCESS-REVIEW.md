# TGG CONNECT access-review sandbox

Source-only model in the existing CONNECT tree. The task ledger, expiring
adapter credentials, exact project scope, owner-controlled workflow policy,
and existing audit remain the authorities. This does not discover or enroll
devices, add routes or APIs, check a live ACL, grant access, or attest user
identity. The caller supplies an operator-reviewed snapshot of opaque IDs.
No service is started. Do not give this tool live secrets or routing data.

The bounded fixture records users, user-linked devices, service/project/read
permission, and temporary review grants. An exact approved tuple has an
advisory eligibility result from its start (inclusive) to its expiry
(exclusive, maximum 24 hours). Unknown or invalid data, duplicates,
revocations, disabled entries, and non-read scopes fail closed. Any
non-null revocation stops eligibility immediately; future-effective revocation
is intentionally not supported. Output is not a live authorization decision.
