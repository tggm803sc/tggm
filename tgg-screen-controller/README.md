# TGG Screen Controller 2027 — developer beta
Native Android API 26+, separate package com.tgg.screencontroller, no root, no remote command endpoint and no default background automation. Built to dialogue with native TGG Game Studio 2027 beta (draft PR #1165, package com.tgg.gamestudio).

## Install / manual device acceptance
1. Install Game Studio and Controller debug APKs. Open Controller, enable the accessibility service manually in Android settings (system may require additional consent for sideloaded APKs; do not bypass organizational or OS restrictions).
2. Enter optional draft text, arm and launch Studio. Overlay appears only on recognized native Studio screens, expires in five minutes, disarms on exit or unsupported page. Press STOP to disarm. The virtual cursor has arrows and explicit click only on allowlisted native buttons or a layout grid. For typing, manually focus an eligible character/vehicle/task draft field, press Type draft. No submission, passwords or clipboard harvesting.
3. Observe displays current Studio section and count of allowlisted controls; no screenshots or other app content. Auto Pilot checks World/House navigation; Auto Next checks one section; Auto Test verifies all four builders and Home returns. No writes. Stop on mismatch; no arbitrary AI-generated action execution. Test on a disposable draft. Screen observation is accessibility-tree based, not pixel capture. Overlay is nonfocusable; manual draft typing relies on focused native editable field.
4. Test emergency stop, leaving Studio, browser preview, expiry, password rejection, screen lock and unsupported pages. Physical Android testing must precede any production rollout.
5. CONNECT: existing loopback relay exposed only via private Tailscale HTTPS Serve with restrictive tailnet ACLs. Health and scoped read-only task count; no create/approve/claim. Ollama: configure private TLS endpoint for installed model; manual prompt only, advice never commands. Do not expose publicly, no Funnel. No PC setup or worker start attempted.

## Build
Run bash build.sh with existing Android SDK platform 35 and build tools. GitHub public hosted job compiles policy tests and signs APK. No production merge. This is rule-based automation for a narrow user-defined task, not a general accessibility/disability tool or a Play Store compliance guarantee.
