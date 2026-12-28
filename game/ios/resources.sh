#!/bin/sh
# Run by Xcode: compiles the shaders and copies the models into the app.
set -e
cd "$SRCROOT/.."; o="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"; mkdir -p "$o"
g=$(PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" command -v glslc) || { echo "error: glslc is missing; run: brew install shaderc"; exit 1; }
for s in shaders/*.vert shaders/*.frag shaders/*.comp; do "$g" --target-env=vulkan1.3 -O -I shaders "$s" -o "$o/$(basename "$s").spv"; done
cp assets/craft.bin assets/land.bin "$o/"; cp ios/vendor/LICENSE "$o/MoltenVK-LICENSE.txt"
