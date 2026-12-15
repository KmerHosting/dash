# Production cutover: dash.kmerhosting.com

> **New server from zero:** follow `NEW-SERVER.md` in the private `KmerHosting/kmerhosting-supabase`
> (what runs where, ports, DNS, values to copy, final checks). This file covers the switch on the
> current server.

Today nginx serves the Next.js static export from `/var/www/dash.kmerhosting.com`. After the
cutover nginx proxies to one Rust binary (`kmerhosting-dash`, interface embedded) on
`127.0.0.1:8095`, or another free port that step 2 checks (the guide never assumes a port is
free). The Rust server starts next to the live site, and the static files stay in place for a
one-command rollback.

Supabase is not changed. Run everything as root on the production server.

## What changes

| | Next.js export (now) | Rust |
| --- | --- | --- |
| Served by | nginx `root /var/www/dash.kmerhosting.com` | `kmerhosting-dash.service` → `127.0.0.1:8095` |
| Code | `/opt/dash.kmerhosting.com` | release in `/root/dash-rust-release` (no checkout, no compiler) |
| Binary | | `/usr/local/bin/kmerhosting-dash` |
| Auto-deploy | `dash.kmerhosting.com-auto-deploy.timer` (builds on the server) | `dash.kmerhosting.com-release-deploy.timer` (downloads GitHub releases) |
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

GitHub builds the releases with these values, kept as repository variables of the same names
(Settings > Secrets and variables > Actions > Variables); the build fails if the key is missing.
Step 1 saves the production values to `/etc/dash.kmerhosting.com/build.env` to compare them, and
for a build on host77.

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

## 2. Get the build and start it on 8095

Production has no compiler and needs none: the interface is compiled into the one binary.

**From a GitHub release.** Check that the repository variables match `build.env`, then:

```sh
install -d /root/dash-rust-release && cd /root/dash-rust-release
base=https://github.com/KmerHosting/dash-rust/releases/latest/download   # or .../releases/download/<tag>
curl -fsSLO "$base/kmerhosting-dash-x86_64-linux.tar.gz" && curl -fsSLO "$base/kmerhosting-dash-x86_64-linux.tar.gz.sha256"
sha256sum -c kmerhosting-dash-x86_64-linux.tar.gz.sha256 && tar -xzf kmerhosting-dash-x86_64-linux.tar.gz
cat VERSION COMMIT
install -m 0755 bin/kmerhosting-dash /usr/local/bin/kmerhosting-dash
```

**Or from the build host** (host77), if no release is published yet:

```sh
# On host77, with the three lines of /etc/dash.kmerhosting.com/build.env exported:
git clone https://github.com/KmerHosting/dash-rust && cd dash-rust
(cd web && bun install --frozen-lockfile && bun run check)
grep -rlF "$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" web/dist/assets | head -n1   # a file: the key is compiled in
(cd server && cargo test --locked && DASH_REQUIRE_WEB=1 DASH_COMMIT=$(git rev-parse HEAD) cargo build --release --locked)
ssh root@PRODUCTION install -d /root/dash-rust-release
scp server/target/release/kmerhosting-dash root@PRODUCTION:/usr/local/bin/
scp -r deploy root@PRODUCTION:/root/dash-rust-release/
```

A glibc build from host77 runs on production when host77's Ubuntu is not newer
(`ldd --version | head -n1` on both). The release build is static and runs anywhere.

Then start it (it runs as `www-data`, like nginx):

```sh
cd /root/dash-rust-release
port=8095                                                  # if the next line prints "taken", pick a free one
ss -ltnH "sport = :$port" | grep -q . && echo "port $port is taken: set another port above" || echo "port $port is free"
sed "s#127.0.0.1:8095#127.0.0.1:$port#" deploy/systemd/kmerhosting-dash.service > /etc/systemd/system/kmerhosting-dash.service
systemctl daemon-reload && systemctl enable --now kmerhosting-dash
```

## 3. Health checks (all must pass)

```sh
curl -fsS http://127.0.0.1:$port/deployment.json          # the commit of the release (COMMIT)
for p in / /login/ /forgot-password/ /reset-password/ /auth/callback/ /manifest.webmanifest /nope; do
  printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$port$p)" "$p"
done                                                      # 200 everywhere, 404 for /nope
journalctl -u kmerhosting-dash -n 50 --no-pager
```

## 4. Switch nginx

```sh
cd /root/dash-rust-release
site=$(readlink -f "$(grep -Rl 'server_name dash.kmerhosting.com' /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ | head -n1)"); echo "$site"
cp -a "$site" /root/dash.kmerhosting.com.nginx.before-rust
sed "s#127.0.0.1:8095#127.0.0.1:$port#" deploy/dash.kmerhosting.com.conf > /root/dash.kmerhosting.com.nginx.rust
# Compare before switching: same server_name, listen and ssl_certificate lines, and nothing
# in the old site (an extra location, a redirect) that the new one should keep.
diff <(grep -E 'server_name|listen|ssl_certificate' "$site") <(grep -E 'server_name|listen|ssl_certificate' /root/dash.kmerhosting.com.nginx.rust)
diff "$site" /root/dash.kmerhosting.com.nginx.rust
install -m 0644 /root/dash.kmerhosting.com.nginx.rust "$site"
nginx -t && systemctl reload nginx
curl -fsS https://dash.kmerhosting.com/deployment.json
# Certificate renewal still reads its challenge files from /var/www/dash.kmerhosting.com:
install -d /var/www/dash.kmerhosting.com/.well-known/acme-challenge
echo ok > /var/www/dash.kmerhosting.com/.well-known/acme-challenge/kh-test
curl -fsS http://dash.kmerhosting.com/.well-known/acme-challenge/kh-test   # ok
rm /var/www/dash.kmerhosting.com/.well-known/acme-challenge/kh-test
certbot renew --dry-run --cert-name dash.kmerhosting.com
```

The new site keeps the same certificate paths and HSTS. Sign in (password, Google, GitHub),
open billing, a hosting service, the LXC link and the account page, and watch
`journalctl -fu kmerhosting-dash` for 15 minutes.

## Rollback (seconds)

```sh
cp -a /root/dash.kmerhosting.com.nginx.before-rust "$site"
nginx -t && systemctl reload nginx
```

`/var/www/dash.kmerhosting.com` was not touched, so the Next.js export answers at once. Keep that
folder after the finish too: it is the webroot of the certificate renewal (dash and admin.dash). To go
back for good, also `systemctl disable --now kmerhosting-dash`.

## 5. Finish (after 48 hours without problems)

The old checkout and its timer are not used again (they build on the server). Keep them aside, and
turn on updates from GitHub releases:

```sh
mv /opt/dash.kmerhosting.com /opt/dash.kmerhosting.com-next
```

## Updates from GitHub releases (after the finish)

Each release that Release Please publishes gets a static build attached by GitHub Actions
(`artifacts.yml`). The server only downloads it: no compiler, no checkout, no token (public
repository). The timer checks every five minutes; a release whose health check fails is switched
back at once and not retried.

```sh
cd /root/dash-rust-release                         # the unpacked release (or a checkout) that holds deploy/
install -d -m 0755 /etc/kmerhosting
install -m 0755 deploy/release-deploy.sh /usr/local/sbin/kh-release-deploy
port=$(systemctl show -p Environment --value kmerhosting-dash | tr ' ' '\n' | sed -n 's/^DASH_ADDR=127.0.0.1://p'); echo "${port:?}"
sed "s#127.0.0.1:8095#127.0.0.1:$port#" deploy/dash.kmerhosting.com.release.env > /etc/kmerhosting/dash.kmerhosting.com.release.env
install -m 0644 deploy/systemd/dash.kmerhosting.com-release-deploy.service deploy/systemd/dash.kmerhosting.com-release-deploy.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now dash.kmerhosting.com-release-deploy.timer
systemctl start dash.kmerhosting.com-release-deploy && journalctl -u dash.kmerhosting.com-release-deploy -n 20 --no-pager
```

Check the paths in `/etc/kmerhosting/dash.kmerhosting.com.release.env` against the server first. To install a
given release by hand: `kh-release-deploy /etc/kmerhosting/dash.kmerhosting.com.release.env v1.2.3`; to retry a
release that failed here: add `KH_FORCE=1` in front. To pause updates:
`systemctl disable --now dash.kmerhosting.com-release-deploy.timer`.
