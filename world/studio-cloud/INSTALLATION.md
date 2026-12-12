# TGG Studio startup and Android access

Use the existing Windows checkout and Studio Cloud data. Start from an ordinary PowerShell session in `world/studio-cloud`.

```powershell
.\Start-TGG.ps1
.\Start-TGG.ps1 -Start -StudioCloudUrl 'https://YOUR-STUDIO.YOUR-TAILNET.ts.net/studio-cloud'
.\Start-TGG.ps1 -CodexModel 'YOUR-INSTALLED-TOOL-CAPABLE-MODEL'
```

The first command checks local services. The second starts the existing Compose stack using local images and checks the private operator route. The third launches a Codex session against local Ollama. It leaves existing Codex settings on disk. Confirm the model can answer a prompt and perform a read-only tool call in a test checkout.

Use the Ollama provider in existing Kilo and Cline installations. For the extension base URL on Windows use `http://127.0.0.1:11434`. Kilo CLI's Ollama provider uses `http://127.0.0.1:11434/v1`. Select an installed local model and run a read-only prompt in each client.

## Android acceptance

Keep the phone's private key on the phone. For routine Ollama forwarding, use a dedicated standard Windows account and enroll only the verified phone public key in that account's personal authorized keys file. Do not use the shared administrators key file for this setup. A separately named key can coexist with the original and be selected explicitly with `--identity`.

Before adding the studio host to Termux's SSH known hosts, compare the presented fingerprint with the studio's actual public host key. On Windows, the default Ed25519 host key fingerprint can be read with:

```powershell
ssh-keygen -lf "$env:ProgramData\ssh\ssh_host_ed25519_key.pub"
```

Use the same tailnet host name when saving the verified key and opening the tunnel. Run the public-key authentication check and confirm it prints the expected studio account:

```bash
bash TGG-Phone-Tunnel.sh --check WINDOWS_USER TAILNET_HOST
```

A host-key error means Termux lacks a verified matching host key. A public-key denial after host verification means Windows did not accept the phone identity for that account. A timeout means the phone has yet to reach Windows OpenSSH over the tailnet. Resolve the reported failure before opening the tunnel:

```bash
bash TGG-Phone-Tunnel.sh WINDOWS_USER TAILNET_HOST
```

For a separately enrolled key that does not require an interactive passphrase prompt, the equivalent commands are:

```bash
bash TGG-Phone-Tunnel.sh --identity "$HOME/.ssh/tgg_ollama_phone" --batch --check WINDOWS_USER TAILNET_HOST
bash TGG-Phone-Tunnel.sh --identity "$HOME/.ssh/tgg_ollama_phone" --batch WINDOWS_USER TAILNET_HOST
```

`--batch` fails instead of prompting. Omit it when the identity must be unlocked interactively and is not in an SSH agent. Host-key checking is strict in both modes.

Leave that session open. If opening another tunnel reports `Address already in use`, keep the original session and test its listener before restarting anything. In a second Termux session, run:

```bash
curl --fail --max-time 10 http://127.0.0.1:11435/api/tags
```

Compare that catalog with the studio catalog and send one inference request to an installed local model. This forwards Ollama over encrypted SSH with both endpoints on loopback. The Android client base URL is `http://127.0.0.1:11435`. Open the existing private Studio Cloud health and operator status pages from the phone and send a model probe through the existing queue. Confirm worker evidence before calling the Android integration complete.

To verify argument handling without reaching a real server, run `bash test-phone-tunnel.sh` from this directory.
