# Production cutover: dash.kmerhosting.com

Today nginx serves the Next.js static export from `/var/www/dash.kmerhosting.com`. After the
cutover nginx proxies to one Rust binary (`kmerhosting-dash`, interface embedded) on
`127.0.0.1:8095`. Nothing else listens on 8095, so the Rust server starts next to the live site,
and the static files stay in place for a one-command rollback.

Supabase is not changed. Run everything as root on the production server.

## What changes

| | Next.js export (now) | Rust |
| --- | --- | --- |
| Served by | nginx `root /var/www/dash.kmerhosting.com` | `kmerhosting-dash.service` → `127.0.0.1:8095` |
| Code | `/opt/dash.kmerhosting.com` | `/opt/dash.kmerhosting.com-rust` (then `/opt/dash.kmerhosting.com`) |
| Binary | | `/usr/local/bin/kmerhosting-dash` |
| Auto-deploy | `dash.kmerhosting.com-auto-deploy.timer` | same timer name, Rust script |
| Health | `/deployment.json` | `/deployment.json` (same) |

## Environment

Runtime: `DASH_ADDR` (`127.0.0.1:8095`) and `RUST_LOG` (`info`), both set by the unit. No secret
is read at run time.

Build time, same names as the Next.js build (public values, compiled into the interface):

| Variable | Production value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | the production project URL (default) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the production publishable key |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | the production Turnstile site key |
| `NEXT_PUBLIC_LXC_URL`, `NEXT_PUBLIC_ADMIN_URL` | leave unset (production domains) |

New: the auto-deploy script reads them from `/etc/dash.kmerhosting.com/build.env` (it used to
read the Next.js admin unit, which goes away when the admin dash moves to Rust).

## 1. Stop the old auto-deploy and save the build values

The old timer would otherwise rewrite the nginx site with the static configuration.

```sh
systemctl disable --now dash.kmerhosting.com-auto-deploy.timer
install -d -m 0755 /etc/dash.kmerhosting.com
systemctl show admin.dash.kmerhosting.com.service -p Environment --value | tr ' ' '\n' \
  | grep -E '^NEXT_PUBLIC_(SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|TURNSTILE_SITE_KEY)=' \
  > /etc/dash.kmerhosting.com/build.env
cat /etc/dash.kmerhosting.com/build.env        # three lines, all public values
```

## 2. Build and start the Rust server on 8095

```sh
git clone https://github.com/KmerHosting/dash-rust /opt/dash.kmerhosting.com-rust
cd /opt/dash.kmerhosting.com-rust
set -a; . /etc/dash.kmerhosting.com/build.env; set +a
(cd web && bun install --frozen-lockfile && bun run check)
(cd server && cargo test --locked && DASH_REQUIRE_WEB=1 DASH_COMMIT=$(git rev-parse HEAD) cargo build --release --locked)
install -m 0755 server/target/release/kmerhosting-dash /usr/local/bin/kmerhosting-dash
install -m 0644 deploy/systemd/kmerhosting-dash.service /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now kmerhosting-dash
```

## 3. Health checks (all must pass)

```sh
curl -fsS http://127.0.0.1:8095/deployment.json          # the commit just built
for p in / /login/ /forgot-password/ /reset-password/ /auth/callback/ /manifest.webmanifest /nope; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8095$p)" "$p"
done                                                      # 200 everywhere, 404 for /nope
grep -rlF "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" web/dist/assets | head -n1   # a file: the key is compiled in
journalctl -u kmerhosting-dash -n 50 --no-pager
```

## 4. Switch nginx

```sh
cp -a /etc/nginx/sites-available/dash.kmerhosting.com /root/dash.kmerhosting.com.nginx.before-rust
install -m 0644 deploy/dash.kmerhosting.com.conf /etc/nginx/sites-available/dash.kmerhosting.com
nginx -t && systemctl reload nginx
curl -fsS https://dash.kmerhosting.com/deployment.json
```

The new site keeps the same certificate paths and HSTS. Sign in (password, Google, GitHub),
open billing, a hosting service, the LXC link and the account page, and watch
`journalctl -fu kmerhosting-dash` for 15 minutes.

## Rollback (seconds)

```sh
cp -a /root/dash.kmerhosting.com.nginx.before-rust /etc/nginx/sites-available/dash.kmerhosting.com
nginx -t && systemctl reload nginx
```

`/var/www/dash.kmerhosting.com` was not touched, so the Next.js export answers at once. To go
back for good, also `systemctl disable --now kmerhosting-dash` and re-enable the old timer.

## 5. Finish (after 48 hours without problems)

Put the Rust checkout where the timer expects it and turn auto-deploy back on:

```sh
mv /opt/dash.kmerhosting.com /opt/dash.kmerhosting.com-next
mv /opt/dash.kmerhosting.com-rust /opt/dash.kmerhosting.com
install -m 0644 /opt/dash.kmerhosting.com/deploy/systemd/dash.kmerhosting.com-auto-deploy.* /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now dash.kmerhosting.com-auto-deploy.timer
systemctl start dash.kmerhosting.com-auto-deploy.service && journalctl -u dash.kmerhosting.com-auto-deploy -n 20 --no-pager
```

From then on every push to `main` with green checks deploys itself, as before (the script keeps
the two previous binaries in `/var/backups/kmerhosting-dash` and restores one on a failed check).
