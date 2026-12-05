# Unsupported / Honest Status

- AI highlight detection: not implemented; uses metadata + canvas sampling heuristic.
- 360-degree reframing: architecture only; no demonstrated reframing output.
- Export: browser MediaRecorder-based; MP4 availability depends on browser codecs; no guaranteed MP4.
- WebCodecs: detection only; full decode/encode pipeline not implemented.
- GoPro telemetry overlays: only when metadata present.
- analyzeVideoElement requires a valid HTMLVideoElement with finite duration.
EOF