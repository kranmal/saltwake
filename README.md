# Saltwake

An original hover racer for Android, set over a drowned coast. Four courses, four craft, seven rivals, and a rule set built on flying low: skim the road to charge a surge, ride the glowing current, and stay out of the wreckage.

![Racing on Harbour Night in the rain](web/shots/race-night.jpg)

Version 0.9. Built for and tested on one phone, a Pixel 9a. It is a personal project in the spirit of late-90s anti-gravity racers, with its own name, craft, courses, look and music. "Saltwake" is a working title.

## What is in it

- **Courses:** Pale Harbour, Blue Shelf, Lantern Deep and Harbour Night, each with its own layout, light and weather.
- **Craft:** Skua, Gannet, Tern and Petrel. In automatic races each one leads on a different course.
- **Racing:** three-lap races, a four-round championship, and time trial with a ghost. Craft can fall off open edges and crash.
- **Controls:** touch, tilt or gamepad, with left-handed and reduced-motion options. The gamepad was only tested with made-up input, not a real pad.
- **Graphics:** 29 effects in Vulkan, including soft shadows, screen-space and planar reflections, bounced light, volumetric clouds, wet roads and motion blur. Each can be switched off in the menu.
- **Sound:** three original tracks and all effects, generated in code with no samples.
- No game engine, no ads, no internet permission.

![The current band in Lantern Deep's tunnel](web/shots/band-tunnel.jpg)

On the Pixel 9a, version 0.8 held 60 frames a second through thirty minutes of racing. Version 0.9 has only had a two-minute check, also at 60.

## Layout

| Folder | What |
|---|---|
| `game/` | The game. `sim.h` and `race.h` hold the rules with no Android code; `main.cpp` is the Vulkan renderer; `java/` has the screens |
| `game/ios/` | The iPhone app: Xcode project, sound output, controls and screens in Swift |
| `game/shaders/` | GLSL shaders |
| `game/tools/` | Scripts that made the craft, landmarks, icon and course maps |
| `web/` | The project page, with a live WebGL mockup |

## Building

You need Android 15 (API 35) or newer on the phone, and Windows for the scripts as written. `game/build.ps1` calls the tools directly, without Gradle. It expects these in `%USERPROFILE%\android-tools`:

- `jdk\jdk-17.0.21.1+2`
- `sdk` with `platforms\android-37.0`, `build-tools\37.0.0`, `platform-tools` and `ndk\30.0.16248370`

It also needs the usual debug keystore at `%USERPROFILE%\.android\debug.keystore`.

```powershell
.\game\build.ps1            # builds %USERPROFILE%\sw-build\saltwake.apk
.\game\build.ps1 -Install   # and installs it on a connected phone
```

The app is signed with your local debug key, so it is for your own phone and not for a store.

### iPhone

You need a Mac with Xcode, an iPhone on iOS 17 or newer, and an Apple developer team for signing. Vulkan runs on Metal through MoltenVK. The simulator is not supported.

```sh
brew install shaderc        # glslc, for the shaders
sh game/ios/fetch.sh        # downloads MoltenVK into game/ios/vendor
echo "DEVELOPMENT_TEAM = XXXXXXXXXX" > game/ios/team.xcconfig   # your team ID; git ignores this file
open game/ios/Saltwake.xcodeproj
```

Then pick your phone and run. It has only been tried on an iPhone 17.

## Tests

The rules compile to WebAssembly and race themselves in Node:

```powershell
.\game\test.ps1             # automatic laps
.\game\race_test.ps1 5      # automatic races, looking for overlaps and stuck craft
```

The other `.ps1` files in `game/` drive a connected phone.

## Web page

```powershell
python -m http.server 8791 --directory web
```

Then open http://127.0.0.1:8791.

## Notes

- The lighthouse, freighter, ruin and sea stack began as [TripoSR](https://github.com/VAST-AI-Research/TripoSR) models. The finished shapes are in `game/assets/land.bin`; the raw models that `tools/land.py` reads are not included.
- The code was written with Claude Code.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE.md). You may use, change and share this for any noncommercial purpose. If you pass it on, include the licence and the notice in [NOTICE](NOTICE). Commercial use is not covered.

The licence covers what is in this repository. MoltenVK, which the iPhone build downloads, is not included and has its own licence.
