#!/bin/zsh
set -e
cd "${0:h}/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Volumes/MAC MINI/Applications/Xcode.app/Contents/Developer}"
OUT="/Volumes/MAC MINI/Claude Workspace/clue-app/build/ios-test"
mkdir -p "$OUT"
cp test/gamelink_test.swift "$OUT/main.swift"
xcrun swiftc Clue/GameLink.swift "$OUT/main.swift" -o "$OUT/gamelink"
"$OUT/gamelink"
