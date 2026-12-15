# Test deployment: dash-test.kmerhosting.com

A copy of the dashboard on its own domain, next to production, to try the Rust port before the
switch. It uses the **production Supabase project** (same accounts, same data), so anything done
in it is real.

## Rules

- Never stop, restart, edit or replace a production service, nginx site, certificate or file.
  Everything here is new: its own folder, unit, port, nginx site and certificate.
- Never change Supabase (no migration, function deploy, secret or setting). The Supabase settings
  listed below are for the owner to change by hand.
- Run `nginx -t` before every `systemctl reload nginx`; if it fails, remove the new site and stop.

## Layout

| What | Where |
| --- | --- |
| Checkout | `/opt/kmerhosting-test/dash-rust` |
| Binary | `/opt/kmerhosting-test/bin/kmerhosting-dash` (interface embedded) |
| Unit | `kmerhosting-dash-test.service` ([deploy/test/](deploy/test/kmerhosting-dash-test.service)) |
| Port | `127.0.0.1:18095` (`DASH_ADDR`); check it is free with `ss -ltn` |
| nginx | [deploy/test/dash-test.kmerhosting.com.conf](deploy/test/dash-test.kmerhosting.com.conf) |
| Health | `curl -fsS https://dash-test.kmerhosting.com/deployment.json` |

## Requirements

- DNS: `dash-test.kmerhosting.com` points to this server (`dig +short dash-test.kmerhosting.com`).
- Rust stable (`rustup`, 1.85 or later) and Bun 1.4 or later, for the user who builds.

## Build

The Supabase address and keys are compiled into the interface, so the build is made for the
test domain. The publishable key and the Turnstile site key are public: take them from the
production dashboard's environment.

```sh
git clone https://github.com/KmerHosting/dash-rust /opt/kmerhosting-test/dash-rust
cd /opt/kmerhosting-test/dash-rust/web
bun install --frozen-lockfile
NEXT_PUBLIC_SUPABASE_URL=https://dash-test.kmerhosting.com/supabase \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<production publishable key> \
NEXT_PUBLIC_TURNSTILE_SITE_KEY=<production Turnstile site key> \
NEXT_PUBLIC_LXC_URL=https://lxc-test.kmerhosting.com \
NEXT_PUBLIC_ADMIN_URL=https://admin-test.kmerhosting.com \
  bun run build
cd ../server
DASH_REQUIRE_WEB=1 cargo build --release --locked
install -D -m 0755 target/release/kmerhosting-dash /opt/kmerhosting-test/bin/kmerhosting-dash
```

| Build variable | Test value | Why |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://dash-test.kmerhosting.com/supabase` | nginx forwards it to Supabase (CORS, see below) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | production value | same project |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | production value | same widget |
| `NEXT_PUBLIC_LXC_URL` | `https://lxc-test.kmerhosting.com` | LXC links and sign-in go to the test copy |
| `NEXT_PUBLIC_ADMIN_URL` | `https://admin-test.kmerhosting.com` | "back to admin" goes to the test copy |

Leave out `NEXT_PUBLIC_LXC_URL` to send LXC links to production instead.

## Install

```sh
certbot certonly --nginx -d dash-test.kmerhosting.com
cp deploy/test/dash-test.kmerhosting.com.conf /etc/nginx/sites-available/
ln -s /etc/nginx/sites-available/dash-test.kmerhosting.com.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
cp deploy/test/kmerhosting-dash-test.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now kmerhosting-dash-test
curl -fsS http://127.0.0.1:18095/deployment.json
curl -fsS https://dash-test.kmerhosting.com/deployment.json
```

If certbot cannot answer the challenge before the site exists, issue the certificate with
`certbot certonly --webroot` or the server's usual method; do not edit production sites for it.

## Update

```sh
cd /opt/kmerhosting-test/dash-rust && git pull --ff-only
# then the Build section again, and:
systemctl restart kmerhosting-dash-test
```

## Why `/supabase/`

The Edge Functions answer browsers only from their own addresses (`dash.kmerhosting.com`,
`admin.dash.kmerhosting.com`, …). The test build talks to `dash-test.kmerhosting.com/supabase/`
and nginx forwards to the production project with `Origin: https://dash.kmerhosting.com`, so no
function needs a change. Auth, PostgREST, Storage and live notifications (WebSocket) pass through.

## For the owner: Supabase and Cloudflare settings

Add by hand before signing in on the test copy:

- Supabase → Authentication → URL Configuration → Redirect URLs:
  `https://dash-test.kmerhosting.com/auth/callback/` and
  `https://dash-test.kmerhosting.com/reset-password/`
- Cloudflare Turnstile → the dashboard's widget → Hostnames: `dash-test.kmerhosting.com`

## What is real on the test copy

Same database, same accounts: every action is real. In particular:

- Payments (Stripe, CamerPay), credit, orders, renewals and cancellations are real.
- Emails sent by Supabase and the Edge Functions go to real people.
- After a payment or a Google/GitHub sign-in handled by an Edge Function, the provider may send
  the browser back to `dash.kmerhosting.com` (the site URL stored in Supabase). Email and password
  sign-in stays on the test copy.
- Cookies set for `.kmerhosting.com` (language) are shared with production.

Test with your own account and avoid payments, or use the smallest amounts.

## Remove

```sh
systemctl disable --now kmerhosting-dash-test
rm /etc/systemd/system/kmerhosting-dash-test.service /etc/nginx/sites-enabled/dash-test.kmerhosting.com.conf
nginx -t && systemctl reload nginx && systemctl daemon-reload
```
