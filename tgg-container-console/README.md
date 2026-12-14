# TGG Docker: Container Review Console

A TGG-owned offline console for the existing TGG Container Engine, which plans OCI services and has a separate rootless Podman worker. This console is not a new container daemon or execution gateway.

`node tgg-container-console/render.mjs [manifest.json]` writes an offline `index.html` and machine-readable `container-review.json` to `tgg-container-output`. The optional JSON is the same catalog-keyed manifest accepted by `tgg-container/cli.mjs plan`. It must use digest-pinned image references. No manifest produces a catalog-only review with zero configured services.

The console never probes a host, pulls an image, starts a daemon or service, exposes ports, changes permissions, touches saves, or activates CONNECT. Resource totals are requested limits, not measured capacity. An approved rootless runtime, safe storage, and independently verified isolation are separate prerequisites for any future start/stop controls.
