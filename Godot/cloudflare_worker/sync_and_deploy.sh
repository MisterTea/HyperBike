#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORKER_DIR="$ROOT/cloudflare_worker"
PAGES_DIR="$ROOT/cloudflare_pages"
GODOT="${GODOT_BIN:-/Applications/Godot.app/Contents/MacOS/Godot}"

HYPERBIKE_MUTE=1 "$GODOT" --headless --audio-driver Dummy --path "$ROOT" --export-release "Web" web_build/index.html

for TARGET in "$WORKER_DIR/public" "$PAGES_DIR/public"; do
  rm -rf "$TARGET"
  mkdir -p "$TARGET"
  cp "$ROOT"/web_build/* "$TARGET/"
  rm -f "$TARGET"/*.import
  gzip -9 -c "$TARGET/index.wasm" > "$TARGET/index.wasm.gz"
  rm -f "$TARGET/index.wasm"
done

cd "$WORKER_DIR"
WRANGLER_HIDE_BANNER=true npx --no-install wrangler deploy

cd "$PAGES_DIR"
WRANGLER_HIDE_BANNER=true npx --no-install wrangler pages deploy public --project-name hyperbike --branch main
