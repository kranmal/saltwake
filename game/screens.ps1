# Opens menu screens on the phone, silently and with a separate test store, and saves a half-size picture of each.
# Usage: screens.ps1 [-install] [-screens title,craft] [-course 0] [-craft 0]. Refuses when the phone is locked or in use.
param([switch]$install,[string[]]$screens=@('title','course','craft','settings','effects','cup','help'),[int]$course=-1,[int]$craft=-1,[string]$tag='m')
$adb="$HOME\android-tools\sdk\platform-tools\adb.exe"
function Test-Free { $st="$(& $adb shell "dumpsys trust | grep -oE 'deviceLocked=[01]' | head -1; dumpsys activity activities | grep topResumedActivity; dumpsys media_session | grep -oE 'state=PLAYING' | head -1")"; if($st -notmatch 'deviceLocked=0' -or $st -notmatch 'nexuslauncher|app\.saltwake' -or $st -match 'PLAYING'){ "phone busy or locked: $st"; return $false }; $true }
$ok=Test-Free; if($ok -ne $true){ $ok; exit 1 }
if($install){ & $adb shell input keyevent HOME; Start-Sleep 1; & $adb shell am force-stop app.saltwake; & $adb install -r "$HOME\sw-build\saltwake.apk" | Select-Object -Last 1 }
& $adb shell am force-stop app.saltwake; & $adb logcat -c; $x=@(); if($course -ge 0){ $x+='--ei','course',$course }; if($craft -ge 0){ $x+='--ei','craft',$craft }
& $adb shell am start -n app.saltwake/.MainActivity --es store test --ez quiet true @x | Out-Null; Start-Sleep 7; $own=& $adb logcat -d -s saltwake:I | Select-String "saved data: (\w+)" | Select-Object -Last 1; if("$own" -notmatch "saved data: test"){ & $adb shell am force-stop app.saltwake; "stopped: not using the test data"; exit 1 }
Add-Type -AssemblyName System.Drawing
foreach($s in $screens){ if($s -ne 'title'){ & $adb shell am start -n app.saltwake/.MainActivity --es screen $s *>$null; Start-Sleep 2 }; & $adb shell screencap -p /data/local/tmp/sw.png; $f="$PSScriptRoot\shots\${tag}_$s.png"; & $adb pull /data/local/tmp/sw.png "$f.tmp" | Out-Null; $i=[Drawing.Image]::FromFile("$f.tmp"); $o=New-Object Drawing.Bitmap $i,([int]($i.Width/2)),([int]($i.Height/2)); $o.Save($f); $o.Dispose(); $i.Dispose(); Remove-Item "$f.tmp" }
& $adb shell rm /data/local/tmp/sw.png; & $adb logcat -d -s saltwake:I AndroidRuntime:E DEBUG:F | Select-Object -Last 8 | % { $_.Substring(0,[Math]::Min(420,$_.Length)) }
