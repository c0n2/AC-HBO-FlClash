#!/bin/zsh
set -eu
cd "${0:A:h}/.."
mkdir -p work/cache
export CLANG_MODULE_CACHE_PATH="$PWD/work/cache" SWIFT_MODULECACHE_PATH="$PWD/work/cache"
app="$PWD/AC Local Translate.app"
mkdir -p "$app/Contents/MacOS"
cp helper/Info.plist "$app/Contents/Info.plist"
args=()
inc="$(dirname "$(xcrun -f swiftc)")/../include/swift"
if [[ -f "$inc/bridging.modulemap" && -f "$inc/module.modulemap" ]] && grep -q 'module SwiftBridging' "$inc/module.modulemap" && grep -q 'module SwiftBridging' "$inc/bridging.modulemap"; then
  : > work/empty
  /usr/bin/python3 - "$inc" <<'PY'
import json,pathlib,sys
p=pathlib.Path
p('work/overlay.json').write_text(json.dumps({'version':0,'roots':[{'type':'file','name':str(p(sys.argv[1]).resolve()/'bridging.modulemap'),'external-contents':str(p('work/empty').resolve())}]}))
PY
  args=(-vfsoverlay "$PWD/work/overlay.json" -Xcc -ivfsoverlay -Xcc "$PWD/work/overlay.json")
fi
xcrun swiftc -parse-as-library "${args[@]}" helper/*.swift -o "$app/Contents/MacOS/ACLocalTranslate"
/usr/bin/codesign --force --sign - "$app"
/usr/bin/codesign --verify "$app"
