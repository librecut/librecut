#!/usr/bin/env bash
# Build the static export and deploy it as the civilkit-librecut Worker (static assets),
# routed at civilkit.io/librecut*. Needs CLOUDFLARE_API_TOKEN in the environment
# (never commit or print it). Pass --dry-run to build and stage without deploying.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/apps/web"
bun run build:static
stage="$(mktemp -d "${TMPDIR:-/tmp}/librecut-stage.XXXXXX")"
mkdir -p "$stage/public"
cp -R out "$stage/public/librecut"
cat > "$stage/public/_headers" <<'H'
/librecut/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
H
cp "$root/deploy/wrangler.toml" "$root/deploy/worker.js" "$stage/"
echo "staged at $stage (safe to delete afterwards)"
[ "${1:-}" = "--dry-run" ] && exit 0
# Run from outside the monorepo: its node_modules breaks `npx wrangler`.
cd "$stage"
npx --yes wrangler@4 deploy
