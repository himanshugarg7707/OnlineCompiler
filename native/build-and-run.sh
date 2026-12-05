#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
APP_NAME="FullCode"
APP_BUNDLE="$SCRIPT_DIR/$APP_NAME.app"

echo "⚡️ Building $APP_NAME for macOS…"

# ── 1. Generate AppIcon.icns if needed ───────────────────────────
if [ ! -f "$SCRIPT_DIR/AppIcon.icns" ]; then
  echo "🎨 Generating high-resolution macOS squircle AppIcon…"
  SWIFT_BIN="/Library/Developer/CommandLineTools/usr/bin/swift"
  [ ! -x "$SWIFT_BIN" ] && SWIFT_BIN="swift"
  $SWIFT_BIN "$SCRIPT_DIR/generate-icon.swift"
  iconutil -c icns /tmp/AppIcon.iconset -o "$SCRIPT_DIR/AppIcon.icns"
fi

# ── 2. Compile frontend assets and create .app bundle structure ───
echo "🔨 Compiling production React assets (npm run build)…"
cd "$PROJECT_DIR"
npm run build

echo "📦 Packaging .app bundle…"
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources"

cp "$SCRIPT_DIR/Info.plist" "$APP_BUNDLE/Contents/Info.plist"
cp "$SCRIPT_DIR/AppIcon.icns" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"

if [ -d "$PROJECT_DIR/dist" ]; then
  echo "🌐 Bundling production static assets into FullCode.app..."
  cp -R "$PROJECT_DIR/dist" "$APP_BUNDLE/Contents/Resources/dist"
fi

if [ -d "$PROJECT_DIR/server" ]; then
  echo "🌐 Bundling backend server runtime into FullCode.app..."
  cp -R "$PROJECT_DIR/server" "$APP_BUNDLE/Contents/Resources/server"
  cat > "$APP_BUNDLE/Contents/Resources/package.json" <<'EOF'
{
  "name": "fullcode-desktop-server",
  "private": true,
  "type": "module",
  "dependencies": {
    "cors": "^2.8.6",
    "dotenv": "^17.4.2",
    "express": "^5.2.1",
    "mysql2": "^3.24.6",
    "pg": "^8.23.1"
  }
}
EOF
  echo "📦 Installing standalone server dependencies into FullCode.app..."
  npm install --omit=dev --no-audit --no-fund --prefix "$APP_BUNDLE/Contents/Resources" >/dev/null
fi

# ── 3. Compile Swift Native Application ──────────────────────────
echo "🔨 Compiling Swift native runtime…"
SWIFTC_BIN="/Library/Developer/CommandLineTools/usr/bin/swiftc"
SDK_FLAG=""
if [ -d "/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk" ]; then
  SDK_FLAG="-sdk /Library/Developer/CommandLineTools/SDKs/MacOSX.sdk"
fi

if [ ! -x "$SWIFTC_BIN" ]; then
  SWIFTC_BIN="swiftc"
fi

$SWIFTC_BIN \
  $SDK_FLAG \
  -o "$APP_BUNDLE/Contents/MacOS/FullCode" \
  "$SCRIPT_DIR/main.swift" \
  -framework Cocoa \
  -framework WebKit \
  -O \
  -suppress-warnings \
  2>&1

# Ad-hoc sign bundle so macOS Gatekeeper allows smooth execution
codesign -s - --force --deep "$APP_BUNDLE" 2>/dev/null || true

echo "✅ Build succeeded → $APP_BUNDLE"

# ── 4. Install into /Applications ────────────────────────────────
DEST_APP="/Applications/$APP_NAME.app"
echo "📲 Installing to ${DEST_APP}..."
rm -rf "$DEST_APP"
cp -R "$APP_BUNDLE" "$DEST_APP"

# ── 5. Kill previous instances if running ────────────────────────
pkill -f "FullCode.app/Contents/MacOS/FullCode" 2>/dev/null || true
pkill -f "OnlineCompiler IDE.app" 2>/dev/null || true
pkill -x "FullCode" 2>/dev/null || true
pkill -x "OnlineCompiler" 2>/dev/null || true
lsof -ti :5002 | xargs kill -9 2>/dev/null || true
rm -rf "/Applications/OnlineCompiler IDE.app" 2>/dev/null || true
rm -rf "$SCRIPT_DIR/OnlineCompiler IDE.app" 2>/dev/null || true
sleep 0.5

# ── 6. Launch native application ─────────────────────────────────
echo "🚀 Launching ${APP_NAME}..."
open "$DEST_APP"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  FullCode is now running natively on macOS!                  ║"
echo "║                                                              ║"
echo "║  • App window open on desktop                                ║"
echo "║  • Status bar icon active in macOS Top Taskbar (Menu Bar)   ║"
echo "║  • Quick actions: Run Code, New File, Switch Language        ║"
echo "║  • Installed in /Applications/FullCode.app                   ║"
echo "╚══════════════════════════════════════════════════════════════╝"

