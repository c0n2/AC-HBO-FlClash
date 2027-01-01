#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
shasum -a 256 -c SHA256SUMS
node --test tests/netflix.cjs
node tests/routes.cjs
node tests/loon-lite.cjs
ruby tests/stash.rb
if [ "$(uname -s)" = Darwin ]; then
  /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/apple.js
  tempdir="$(mktemp -d)"
  trap 'rm -f "$tempdir/check" && rmdir "$tempdir"' EXIT
  clang -fno-modules -fobjc-arc -framework Foundation tests/foundation.m -o "$tempdir/check"
  "$tempdir/check" Loon/AC-NF-Diagnostic-R4.plugin Shadowrocket/*.srmodule Stash/*.stoverride
fi
