# Deployment

The original deployment ran on a single Hetzner VM with Nginx fronting both the SPA's
static bundle and the API. This document captures that setup. Anything specific to the
client's network has been removed.

## Build

```bash
# API
cd server
npm ci
npm run build         # tsc -> dist/

# Web
cd ../web
npm ci
npm run build         # vite build -> dist/
```

## Layout on the host

```
/srv/iap/
  api/              <- server/dist
  web/              <- web/dist (served as static by Nginx)
  env/api.env       <- root:www-data 0640
  shared/uploads/   <- reserved; current build does not write to disk
```

## systemd unit

`/etc/systemd/system/iap-api.service`:

```ini
[Unit]
Description=Internal Admin API
After=network.target postgresql.service

[Service]
Type=simple
User=iap
EnvironmentFile=/srv/iap/env/api.env
WorkingDirectory=/srv/iap/api
ExecStart=/usr/bin/node index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## Nginx

Static SPA on `/`, API proxied on `/api`. The SPA falls back to `index.html` so client
routing works on hard refresh.

```nginx
server {
  listen 443 ssl http2;
  server_name iap.example.test;

  root /srv/iap/web;
  index index.html;

  location /api/ {
    proxy_pass http://127.0.0.1:4000/api/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

## Backups

Postgres is backed up nightly with `pg_dump --format=custom`, encrypted with `age`,
and shipped off the host. Restore drills run quarterly.

## CI

GitHub Actions runs `npm ci`, lint, type-check, and tests for both packages on every
push. Deploys are manual (`workflow_dispatch`). The original client preferred
human-in-the-loop releases, and the volume of changes never justified
automating them.
