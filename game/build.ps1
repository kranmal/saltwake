# Builds the game in a short folder and installs it. Usage: build.ps1 [-Install]
param([switch]$Install); $ErrorActionPreference='Stop'
$t="$HOME\android-tools"; $sdk="$t\sdk"; $ndk="$sdk\ndk\30.0.16248370"; $bt="$sdk\build-tools\37.0.0"; $env:JAVA_HOME="$t\jdk\jdk-17.0.21.1+2"; $j="$env:JAVA_HOME\bin"; $jar="$sdk\platforms\android-37.0\android.jar"; $w="$HOME\sw-build"
function Invoke-Step($name,[scriptblock]$block){ & $block; if($LASTEXITCODE){ throw "$name failed ($LASTEXITCODE)" } }
if(Test-Path $w){ Remove-Item -Recurse -Force $w }; New-Item -ItemType Directory "$w\assets","$w\lib\arm64-v8a","$w\cls","$w\dex" | Out-Null; Copy-Item "$PSScriptRoot\*" $w -Recurse -Force
$glslc="$ndk\shader-tools\windows-x86_64\glslc.exe"; foreach($s in 'bake.comp','scene.vert','scene.frag','shade.vert','screen.vert','screen.frag','fx.vert','fx.frag'){ Invoke-Step $s { & $glslc --target-env=vulkan1.3 -O -I "$w\shaders" "$w\shaders\$s" -o "$w\assets\$s.spv" } }
Invoke-Step 'c++' { & "$ndk\toolchains\llvm\prebuilt\windows-x86_64\bin\clang++.exe" --target=aarch64-linux-android35 -std=c++20 -O2 -fPIC -shared -static-libstdc++ '-Wl,-z,max-page-size=16384' "$w\main.cpp" -o "$w\lib\arm64-v8a\libsaltwake.so" "-Wl,--no-undefined" -lvulkan -laaudio -landroid -lnativewindow -llog }
Invoke-Step 'javac' { & "$j\javac.exe" -nowarn -source 17 -target 17 -classpath $jar -d "$w\cls" (Get-ChildItem "$w\java\app\saltwake\*.java").FullName }
Push-Location "$w\cls"; Invoke-Step 'jar' { & "$j\jar.exe" cf "$w\c.jar" . }; Pop-Location
Invoke-Step 'd8' { & "$j\java.exe" -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 35 --lib $jar --output "$w\dex" "$w\c.jar" }
Invoke-Step 'icon' { & "$bt\aapt2.exe" compile --dir "$w\res" -o "$w\res.zip" }
Invoke-Step 'aapt2' { & "$bt\aapt2.exe" link -o "$w\a.apk" --manifest "$w\AndroidManifest.xml" -I $jar -A "$w\assets" "$w\res.zip" }
Copy-Item "$w\dex\classes.dex" $w; Push-Location $w; Invoke-Step 'pack' { & "$j\jar.exe" uf0M a.apk classes.dex lib }; Pop-Location
Invoke-Step 'align' { & "$bt\zipalign.exe" -f -P 16 4 "$w\a.apk" "$w\b.apk" }
Invoke-Step 'sign' { & "$j\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks "$HOME\.android\debug.keystore" --ks-pass pass:android --out "$w\saltwake.apk" "$w\b.apk" }
if($Install){ Invoke-Step 'install' { & "$sdk\platform-tools\adb.exe" install -r "$w\saltwake.apk" } }; "built $((Get-Item "$w\saltwake.apk").Length) bytes"