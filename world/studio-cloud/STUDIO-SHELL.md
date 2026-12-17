# TGG Studio Shell

TGG Studio Shell is a zero-dependency console for TGG Studio on Windows and Android (Termux). It uses the existing Node.js installation (22 or newer) and local services. It is a TGG command tool, not a PowerShell replacement or a general-purpose remote terminal.

From the repository root on the studio PC:

```text
node world/studio-cloud/studio-shell.mjs
node world/studio-cloud/studio-shell.mjs status
node world/studio-cloud/studio-shell.mjs models
node world/studio-cloud/studio-shell.mjs infer qwen2.5-coder:3b "Reply with TGG READY"
```

Use an exact installed name from `models`. The shell never installs or pulls models. The inference command sends its prompt to the loopback Ollama service and prints its answer. Avoid secrets in arguments, prompts, or shell history. Use `exit` in the interactive console.

On Android, start your existing verified SSH tunnel in one session. In another Termux session, run from a checkout containing this file:

```text
node world/studio-cloud/studio-shell.mjs --tunnel status
node world/studio-cloud/studio-shell.mjs --tunnel infer qwen2.5-coder:3b "Reply with TGG READY"
```

Studio mode calls Ollama at `127.0.0.1:11434` and the Studio Cloud health endpoint at `127.0.0.1:8789`. Tunnel mode uses only `127.0.0.1:11435` and does not attempt to reach Studio Cloud. The shell does not open the tunnel, enroll SSH keys, start services, request administrator access, or change Windows or Android settings. No API key is required. A healthy Ollama catalog is not an inference test; use `infer` to verify a real response.

Run the command and protocol tests with `node --test world/test/studio-shell.test.js`.
