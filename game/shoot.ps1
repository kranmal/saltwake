param([string]$tag,[int[]]$at=@(16,170,560,860),[int]$wait=2,[int]$race=0,[int]$course=0,[int]$craft=0,[switch]$noinstall)
$adb="$HOME\android-tools\sdk\platform-tools\adb.exe"; $st="$(& $adb shell "dumpsys trust | grep -oE 'deviceLocked=[01]' | head -1; dumpsys activity activities | grep topResumedActivity; dumpsys media_session | grep -oE 'state=PLAYING' | head -1")"
if($st -notmatch 'deviceLocked=0' -or $st -notmatch 'nexuslauncher|app\.saltwake' -or $st -match 'PLAYING'){ "phone busy or locked: $st"; exit 1 }
if(-not $noinstall){ & $adb install -r "$HOME\sw-build\saltwake.apk" | Select-Object -Last 1 }; & $adb logcat -c; & $adb shell am start -n app.saltwake/.MainActivity --ez auto true --ez quiet true --ei race $race --ei course $course --ei craft $craft | Out-Null; Start-Sleep 5
foreach($a in $at){ & $adb shell am start -n app.saltwake/.MainActivity --ez auto true --ei cmd ($a+10) | Out-Null; Start-Sleep $wait; & $adb shell screencap -p /data/local/tmp/sw.png; & $adb pull /data/local/tmp/sw.png "$PSScriptRoot\shots\${tag}_$a.png" | Out-Null }
& $adb shell rm /data/local/tmp/sw.png; & $adb logcat -d -s saltwake:I AndroidRuntime:E DEBUG:F | Select-Object -Last 6
