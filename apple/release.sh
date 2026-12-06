#!/bin/zsh
# Usage: ./release.sh <ios|tvos> <build-number>   (never reuse a build number)
# Archives and uploads an internal-only TestFlight build.
# Uses App Store Connect API key from "/Volumes/MAC MINI/Claude Workspace/.secrets/appstore_connect.env".
# Hops into the macOS Aqua session via Terminal if invoked from a background daemon (herdr/SSH).
set -euo pipefail
PLATFORM=${1:?ios or tvos}
BUILD=${2:?build number required}
HERE="${0:A:h}"
OUT="/Volumes/MAC MINI/Claude Workspace/clue-app/build/testflight"
NAME="$PLATFORM-$BUILD"
mkdir -p "$OUT"
case $PLATFORM in
  ios)  PROJECT="$HERE/ios/Clue.xcodeproj"; SCHEME=Clue; DEST='generic/platform=iOS' ;;
  tvos) PROJECT="$HERE/tvos/ClueTV.xcodeproj"; SCHEME=ClueTV; DEST='generic/platform=tvOS'
        [[ -f "$HERE/../public/images/board/board.jpg" ]] || { echo "board image missing"; exit 1; } ;;
  *) echo "platform must be ios or tvos"; exit 1 ;;
esac

if [[ "$(launchctl managername 2>/dev/null || true)" != "Aqua" && "${CLUE_IN_AQUA:-0}" != "1" ]]; then
  LOG="$OUT/release-$NAME.log"; DONE_FILE="$OUT/release-$NAME.exit"; CMD="$OUT/release-$NAME.command"
  rm -f "$LOG" "$DONE_FILE"
  cat > "$CMD" <<EOT
#!/bin/zsh
set -o pipefail
export CLUE_IN_AQUA=1
export CLUE_AUDIENCE="${CLUE_AUDIENCE:-Internal}"
"$HERE/release.sh" "$PLATFORM" "$BUILD" 2>&1 | tee "$LOG"
RC=\${pipestatus[1]}
echo "\$RC" > "$DONE_FILE"
exit \$RC
EOT
  chmod +x "$CMD"
  open -a Terminal "$CMD"
  while [[ ! -f "$DONE_FILE" ]]; do sleep 2; done
  tail -60 "$LOG"
  RC="$(cat "$DONE_FILE")"
  rm -f "$CMD" "$DONE_FILE"
  exit "$RC"
fi

export DEVELOPER_DIR="/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer"
source "/Volumes/MAC MINI/Claude Workspace/.secrets/appstore_connect.env"
AUTH_ARGS=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
# Development signing needs a registered Apple TV, and the team has none. The tvOS app has no
# entitlements of its own, so archive it unsigned and let the export step sign it for distribution.
SIGN_ARGS=()
[[ "$PLATFORM" != tvos ]] || SIGN_ARGS=(CODE_SIGNING_ALLOWED=NO)
xcodebuild -project "$PROJECT" -scheme "$SCHEME" -configuration Release -destination "$DEST" \
  -derivedDataPath "$OUT/DerivedData-$PLATFORM" -archivePath "$OUT/$NAME.xcarchive" \
  -allowProvisioningUpdates "${AUTH_ARGS[@]}" CURRENT_PROJECT_VERSION="$BUILD" "${SIGN_ARGS[@]}" archive
[[ "$PLATFORM" != tvos ]] || ls "$OUT/$NAME.xcarchive/Products/Applications/ClueTV.app/Artwork/board.jpg"
if [[ "${ARCHIVE_ONLY:-0}" == "1" ]]; then echo "Archived only."; exit 0; fi
xcodebuild -exportArchive -archivePath "$OUT/$NAME.xcarchive" \
  -exportOptionsPlist "$HERE/ExportOptions.${CLUE_AUDIENCE:-Internal}.plist" -exportPath "$OUT/export-$NAME" \
  -allowProvisioningUpdates "${AUTH_ARGS[@]}"
echo "Uploaded $PLATFORM build $BUILD."
