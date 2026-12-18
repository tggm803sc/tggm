# Installing TGG Server

TGG Server is a Node process plus a data directory. There is no database, no
container requirement and no npm dependency to install for the server itself.

## Linux server (recommended)

Tested target: a current LTS Debian/Ubuntu or similar distribution with Node.js
18+ and systemd.

```bash
sudo useradd --system --home /srv/tgg --shell /usr/sbin/nologin tgg
sudo mkdir -p /srv/tgg
sudo chown -R tgg:tgg /srv/tgg

# Code and build
sudo -u tgg git clone <repository> /srv/tgg/app
cd /srv/tgg/app
sudo -u tgg npm ci
sudo -u tgg npm run build

# Generate the admin token (mode 600) and import Living City
sudo -u tgg env TGG_DATA_DIR=/srv/tgg/data node server/cli.mjs token
sudo -u tgg env TGG_DATA_DIR=/srv/tgg/data node server/cli.mjs living-city --dist dist
```

`/etc/systemd/system/tgg-server.service`:

```ini
[Unit]
Description=TGG Server
After=network.target

[Service]
Type=simple
User=tgg
Group=tgg
WorkingDirectory=/srv/tgg/app
Environment=TGG_DATA_DIR=/srv/tgg/data
Environment=TGG_HOST=127.0.0.1
Environment=TGG_PORT=8787
ExecStart=/usr/bin/node server/cli.mjs serve
Restart=on-failure
RestartSec=5

NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/srv/tgg/data
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now tgg-server
sudo systemctl status tgg-server
curl -fsS http://127.0.0.1:8787/api/v1/health
```

Read the token as the service user: `sudo -u tgg cat /srv/tgg/data/admin.token`.
Keep that file out of version control and out of screenshots.

### Storage sizing

Default quota is 10 GiB. Set `TGG_QUOTA_BYTES` to a number below the free space
of the data filesystem. The server refuses writes past the quota with 507; it
does not silently drop data. Living City currently uses roughly 66 MB (4.88 MB
deployment + 60.9 MB assets) per imported copy, plus retained deployment
snapshots.

## Windows development

TGG Server is intended as a Linux service, but the same process runs on Windows
for development:

```powershell
npm ci
npm run build
$env:TGG_DATA_DIR = "$PWD\.tgg-server"
node server/cli.mjs token
node server/cli.mjs serve
```

It binds to `127.0.0.1` and does not open the Windows firewall. Do not present a
Windows development instance as a production server. If another device must
reach it, set `TGG_HOST=0.0.0.0` deliberately and allow only the specific port on
a private network profile.

## Android management

The control panel is a responsive web page. There is no Android server: a phone
does not provide the always-on power, connectivity, thermal headroom or OS
service guarantees of a production host, and this project does not claim
otherwise.

To manage from a phone:

1. Keep the server on loopback and join both devices to a private network such as
   Tailscale, or use an SSH tunnel (`ssh -L 8787:127.0.0.1:8787 user@server`).
2. Open `http://127.0.0.1:8787/admin` through the tunnel (or the Tailscale
   address) and sign in with the admin token.
3. Do not expose port 8787 directly to the internet. The panel and API are
   authenticated, but the connection would be plaintext.

## Reverse proxy and HTTPS

Terminate TLS in front of the server. Publish applications and assets only;
keep `/admin` and `/api/` private.

Caddy example (`/etc/caddy/Caddyfile`):

```caddy
tgg.example.com {
    @private path /admin* /api/*
    respond @private 404

    reverse_proxy 127.0.0.1:8787
}
```

Nginx equivalent:

```nginx
server {
    listen 443 ssl http2;
    server_name tgg.example.com;
    # ssl_certificate …; ssl_certificate_key …;

    location ~ ^/(admin|api)/ { return 404; }

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        client_max_body_size 0;   # uploads are streamed and quota-checked
    }
}
```

Management stays on loopback, SSH or a private overlay network. Opening a home
server to the internet requires a reachable host, a port path, DNS and TLS; this
document does not do that for you, and the installer never changes firewall
rules.

### Strict control/app origins

To exercise the built-in plane separation, give the proxy two public names and
preserve the incoming `Host` header:

```ini
Environment=TGG_CONTROL_HOST=panel.example.com
Environment=TGG_APP_HOST=apps.example.com
Environment=TGG_CONTROL_ORIGIN=https://panel.example.com
Environment=TGG_APP_ORIGIN=https://apps.example.com
```

The control name routes `/admin` and `/api/`; the application name routes
`/apps/` and `/assets/`. Both are backed by the same loopback listener, and the
server rejects an unknown `Host` with 421. Configure DNS and separate TLS
certificates for both names; a single name cannot demonstrate origin isolation.
The preview host used in this repository is intentionally a single-origin
development profile.

## Backups

```bash
sudo -u tgg env TGG_DATA_DIR=/srv/tgg/data node server/cli.mjs backup
# or POST /api/v1/backups from the panel ("Back up everything")
```

A full backup contains the configuration, project registry, deployment
snapshots, storage index, objects and upload metadata. `admin.token` is excluded
and must be kept separately. Verify and inventory with `backup-verify` and
`backups`; restore only into a new directory outside `/srv/tgg/data`. Keep a
copy of the admin token in your password manager.

## Updates

```bash
sudo systemctl stop tgg-server
cd /srv/tgg/app
sudo -u tgg git pull
sudo -u tgg npm ci
sudo -u tgg npm run build
sudo -u tgg env TGG_DATA_DIR=/srv/tgg/data node server/cli.mjs living-city --dist dist
sudo systemctl start tgg-server
```

Data lives outside the checkout, so pulling code does not delete deployments or
assets. Old deployment snapshots are retained by design; remove them only after
confirming the current version is healthy.

## Uninstall

```bash
sudo systemctl disable --now tgg-server
sudo rm /etc/systemd/system/tgg-server.service
sudo systemctl daemon-reload
# Back up first: this deletes deployments, assets and the token.
sudo rm -rf /srv/tgg/data
```

The code checkout can then be removed separately.
