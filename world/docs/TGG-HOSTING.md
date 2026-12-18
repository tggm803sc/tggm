# TGG Hosting

Build from the world directory: `docker build -f Dockerfile.tgg-hosting -t tgg-hosting .`.
Run locally: `docker run --rm -p 127.0.0.1:8080:8080 tgg-hosting`.
Open http://localhost:8080/ for the portal. Health: /healthz. Build identity: /tgg-preview-build.json when supplied by preview CI.

For remote deployment use a persistent host with HTTPS reverse proxy and access controls. Do not expose the raw HTTP port publicly. Retain the previous image for rollback. The container build and public hosting require independent verification.
