# TV Watch capture handoff (review-only)
The #538 viewer owns playback and failover. This producer consumes the normal-input screenshots from a pinned, successful TGG World GitHub run and prepares a small silent MP4 montage for review. It does not capture a live screen, run TGG World on a television, ingest arbitrary URLs, or produce live gameplay video.

The initial free hosted check reuses the existing #541 Extended Beta run, verifies its artifact digest and the tested merge receipt, and does not rebuild or replay the game. The candidate is deliberately marked `needs-review`. It is never copied to the public bookmark or to the game deployment.

An independent reviewer can inspect the clip and supply its reviewed SHA-256 to the existing #538 off-device verifier. Only a separately approved release can expose its resulting ready manifest at the watch origin. Future capture sources need their own trusted GitHub run and artifact pins; continuous upstream capture and public publishing are not enabled by this draft.
