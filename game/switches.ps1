# Freezes the game at a place, switches each effect off alone, and saves a picture each time. Usage: switches.ps1 <thousandth of the lap>
param([int]$at=95); $adb="$HOME\android-tools\sdk\platform-tools\adb.exe"
if("$(& $adb shell 'dumpsys activity activities | grep topResumedActivity')" -notmatch 'app\.saltwake'){ 'not in front'; exit 1 }
$sh=@"
D=/data/local/tmp/sw_fx; mkdir -p `$D; A="am start -n app.saltwake/.MainActivity"
`$A --ez auto true --ei cmd $($at+10) >/dev/null 2>&1; sleep 1; `$A --ez hold true >/dev/null 2>&1; sleep 1
screencap -p `$D/base0.png; b=0
while [ `$b -lt 29 ]; do `$A --ez hold true --ei fx `$((536870911 ^ (1<<b))) >/dev/null 2>&1; sleep 0.5; screencap -p `$D/fx`$b.png; b=`$((b+1)); done
`$A --ez hold true --ei fx 0 >/dev/null 2>&1; sleep 1; screencap -p `$D/none.png
`$A --ez hold true --ei fx 536870911 >/dev/null 2>&1; sleep 1; screencap -p `$D/base1.png
"@ -replace "`r",''
[IO.File]::WriteAllText("$PSScriptRoot\sw_fx.sh",$sh+"`n",(New-Object Text.UTF8Encoding $false)); & $adb push "$PSScriptRoot\sw_fx.sh" /data/local/tmp/sw_fx.sh | Out-Null; & $adb shell sh /data/local/tmp/sw_fx.sh
$o="$PSScriptRoot\shots\fx_$at"; if(Test-Path $o){ Remove-Item -Recurse -Force $o }; & $adb pull /data/local/tmp/sw_fx $o | Select-Object -Last 1; & $adb shell "rm -r /data/local/tmp/sw_fx /data/local/tmp/sw_fx.sh"
