#!/usr/bin/env bash
# Builds and deploys dash.kmerhosting.com on the VPS (run by the auto-deploy timer,
# deploy/systemd/dash.kmerhosting.com-auto-deploy.*). Same flow as the Next.js version: fetch main,
# check, build, swap, verify the served commit, roll back on failure. The build is now the web
# interface (web/, Vite) embedded in one Rust binary (server/), run by kmerhosting-dash.service
# behind nginx.
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/dash.kmerhosting.com}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/kmerhosting-dash}"
STATE_DIR="${STATE_DIR:-/var/lib/dash.kmerhosting.com}"
BIN_PATH="${BIN_PATH:-/usr/local/bin/kmerhosting-dash}"
SERVICE="${SERVICE:-kmerhosting-dash.service}"
SERVICE_UNIT="${SERVICE_UNIT:-$APP_DIR/deploy/systemd/kmerhosting-dash.service}"
NGINX_SITE="${NGINX_SITE:-/etc/nginx/sites-enabled/dash.kmerhosting.com}"
NGINX_CONFIG="${NGINX_CONFIG:-$APP_DIR/deploy/dash.kmerhosting.com.conf}"
NGINX_SITE_PATH="${NGINX_SITE_PATH:-/etc/nginx/sites-available/dash.kmerhosting.com}"
BRANCH="${BRANCH:-main}"
BUN_BIN="${BUN_BIN:-/root/.bun/bin/bun}"
CARGO_BIN="${CARGO_BIN:-/root/.cargo/bin/cargo}"
KEEP_BACKUPS="${KEEP_BACKUPS:-2}"

if [[ "${EUID}" -ne 0 ]]; then
  exec sudo -- "$0" "$@"
fi

[[ -d "$APP_DIR" ]] || { echo "Application directory not found: $APP_DIR" >&2; exit 1; }
[[ -x "$BUN_BIN" ]] || { echo "Bun executable not found: $BUN_BIN" >&2; exit 1; }
[[ -x "$CARGO_BIN" ]] || { echo "Cargo executable not found: $CARGO_BIN" >&2; exit 1; }
[[ -f "$APP_DIR/web/bun.lock" ]] || { echo "web/bun.lock not found" >&2; exit 1; }
[[ -f "$APP_DIR/server/Cargo.lock" ]] || { echo "server/Cargo.lock not found" >&2; exit 1; }
[[ -f "$NGINX_SITE" ]] || { echo "Nginx site not found: $NGINX_SITE" >&2; exit 1; }
[[ -f "$NGINX_CONFIG" ]] || { echo "Nginx config not found: $NGINX_CONFIG" >&2; exit 1; }

exec 9>"/run/lock/dash.kmerhosting.com-deploy.lock"
flock -n 9 || { echo "Another dash deployment is running."; exit 0; }

cd "$APP_DIR"
[[ -z "$(git status --porcelain)" ]] || {
  echo "Refusing to deploy with local changes in $APP_DIR" >&2
  exit 1
}

local_sha="$(git rev-parse HEAD)"
if [[ "${SKIP_FETCH:-0}" != "1" ]]; then
  git fetch --prune origin "$BRANCH"
  remote_sha="$(git rev-parse "origin/$BRANCH")"
  if [[ "$local_sha" != "$remote_sha" ]]; then
    git merge --ff-only "origin/$BRANCH"
  fi
fi

current_sha="$(git rev-parse HEAD)"
deployed_sha=""
[[ -f "$STATE_DIR/deployed-sha" ]] && deployed_sha="$(<"$STATE_DIR/deployed-sha")"
if [[ "$current_sha" == "$deployed_sha" ]]; then
  echo "Dash is already deployed at ${current_sha:0:12}."
  exit 0
fi

# The interface needs only the public build-time Supabase settings. They are read from
# BUILD_ENV (NAME=value lines) when it exists, otherwise from the Next.js admin runtime unit, as
# before; that unit goes away once the admin dash runs in Rust, so DEPLOY-PROD.md writes BUILD_ENV.
# Each value is NAME=value, so export takes it as an assignment.
BUILD_ENV="${BUILD_ENV:-/etc/dash.kmerhosting.com/build.env}"
# shellcheck disable=SC2163
while read -r environment_value; do
  case "$environment_value" in
    NEXT_PUBLIC_SUPABASE_URL=*|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=*|NEXT_PUBLIC_TURNSTILE_SITE_KEY=*) export "$environment_value" ;;
  esac
done < <(
  if [[ -f "$BUILD_ENV" ]]; then
    grep -E '^NEXT_PUBLIC_[A-Z_]+=' "$BUILD_ENV"
  else
    systemctl show admin.dash.kmerhosting.com.service -p Environment --value | tr ' ' '\n'
  fi
)
[[ -n "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" ]] || {
  echo "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing (write it to $BUILD_ENV)" >&2
  exit 1
}

(
  cd web
  "$BUN_BIN" install --frozen-lockfile
  # Audits, typecheck, smoke tests and the Vite build (web/dist).
  "$BUN_BIN" run check
)
[[ -f web/dist/index.html ]] || { echo "The web build did not produce web/dist/index.html" >&2; exit 1; }

(
  cd server
  "$CARGO_BIN" test --locked
  DASH_REQUIRE_WEB=1 DASH_COMMIT="$current_sha" "$CARGO_BIN" build --release --locked
)
new_bin="$APP_DIR/server/target/release/kmerhosting-dash"
[[ -x "$new_bin" ]] || { echo "cargo did not produce $new_bin" >&2; exit 1; }

mkdir -p "$BACKUP_DIR" "$STATE_DIR"
release_id="$(date +%Y%m%d-%H%M%S)"
backup_file="$BACKUP_DIR/$release_id.kmerhosting-dash"
had_previous=0
if [[ -x "$BIN_PATH" ]]; then
  cp -a "$BIN_PATH" "$backup_file"
  had_previous=1
fi

rollback() {
  echo "Dash deployment failed; restoring the previous server." >&2
  if [[ "$had_previous" == "1" ]]; then
    install -m 0755 "$backup_file" "$BIN_PATH"
    systemctl restart "$SERVICE" || true
  fi
  exit 1
}
trap rollback ERR

install -m 0755 "$new_bin" "$BIN_PATH.new"
mv -f "$BIN_PATH.new" "$BIN_PATH"
install -m 0644 "$SERVICE_UNIT" "/etc/systemd/system/$SERVICE"
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"

install -m 0644 "$NGINX_CONFIG" "$NGINX_SITE_PATH"
if ! nginx -t; then
  rollback
fi
systemctl reload nginx

curl --noproxy '*' --fail --silent --show-error --retry 5 --retry-delay 2 --retry-all-errors \
  --resolve "dash.kmerhosting.com:443:127.0.0.1" \
  https://dash.kmerhosting.com/ >/dev/null
served_sha="$(curl --noproxy '*' --fail --silent --show-error --retry 5 --retry-delay 2 --retry-all-errors \
  --resolve "dash.kmerhosting.com:443:127.0.0.1" \
  https://dash.kmerhosting.com/deployment.json | "$BUN_BIN" -e 'const j=JSON.parse(await Bun.stdin.text()); process.stdout.write(j.commit || "")')"
[[ "$served_sha" == "$current_sha" ]] || {
  echo "Dash deployment verification failed: expected $current_sha, served $served_sha" >&2
  rollback
}
printf '%s\n' "$current_sha" > "$STATE_DIR/deployed-sha"
trap - ERR

mapfile -t backups < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.kmerhosting-dash' -printf '%f\n' | sort -r)
for backup in "${backups[@]:$KEEP_BACKUPS}"; do rm -f -- "$BACKUP_DIR/$backup"; done

echo "Deployed dash commit: ${current_sha:0:12}"
echo "Server binary: $BIN_PATH"
if [[ "$had_previous" == "1" ]]; then echo "Rollback binary: $backup_file"; fi
