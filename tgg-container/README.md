# TGG Container Engine
Shared OCI planning layer for TGG Server, Hosting, Bot, Builder, Gravity and Model Cloud.

Run contract tests: `node --test tgg-container/*.test.mjs`.

`planServices` validates digest-pinned service manifests and sorts dependencies. `compileLaunchPlan` emits argument arrays, not shell commands. `probeRuntime` checks a local Linux rootless Podman worker with cgroups v2.

This release is planning-only. No commands are executed by the planner. Network access, host mounts, arbitrary commands and privileged options are deliberately unsupported. Dependency ordering is not a health gate. Images must already exist locally. A future authenticated worker must verify ownership, image identity, resource enforcement and runtime health before executing any plan. Existing Docker deployment remains supported. Android is a controller, not a verified container host.
