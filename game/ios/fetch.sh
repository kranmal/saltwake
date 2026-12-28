#!/bin/sh
# Fetches MoltenVK, which runs Vulkan on top of Metal, into vendor/. Needed once, before the first build. glslc comes from "brew install shaderc".
set -e
cd "$(dirname "$0")"; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
curl -fL -o "$t/m.tar" https://github.com/KhronosGroup/MoltenVK/releases/download/v1.4.2/MoltenVK-ios.tar
echo "b5d947b1660e6e9fed40b9cd2387e160aaab9e80b775c0cef7e14059405178c1  $t/m.tar" | shasum -a 256 -c
tar -xf "$t/m.tar" -C "$t"; m="$t/MoltenVK"; rm -rf vendor; mkdir vendor
cp "$m/MoltenVK/static/MoltenVK.xcframework/ios-arm64/libMoltenVK.a" "$m/LICENSE" vendor/; cp -R "$m/MoltenVK/include" vendor/
