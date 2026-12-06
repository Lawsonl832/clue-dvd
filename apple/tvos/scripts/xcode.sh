#!/bin/bash
set -euo pipefail
project_dir="$(cd "$(dirname "$0")/.." && pwd)"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer}"
exec xcodebuild -project "$project_dir/ClueTV.xcodeproj" -scheme ClueTV \
    -derivedDataPath "${CLUE_TV_DERIVED_DATA:-/Volumes/MAC MINI/Claude Workspace/clue-app/build-tv}" "$@"
