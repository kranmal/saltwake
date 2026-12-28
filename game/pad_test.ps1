# Plays with a made-up gamepad (Android's own uinput tool), silently, in the test store, and saves a picture of each step. About 45 s.
$adb="$HOME\android-tools\sdk\platform-tools\adb.exe"; $st="$(& $adb shell "dumpsys trust | grep -oE 'deviceLocked=[01]' | head -1; dumpsys activity activities | grep topResumedActivity; dumpsys media_session | grep -oE 'state=PLAYING' | head -1")"
if($st -notmatch 'deviceLocked=0' -or $st -notmatch 'nexuslauncher|app\.saltwake' -or $st -match 'PLAYING'){ "phone busy or locked: $st"; exit 1 }
& $adb shell am force-stop app.saltwake; & $adb logcat -c; & $adb shell am start -n app.saltwake/.MainActivity --es store test --ez quiet true | Out-Null; Start-Sleep 6
if("$(& $adb logcat -d -s saltwake:I | Select-String 'saved data')" -notmatch 'test'){ & $adb shell am force-stop app.saltwake; 'stopped: not using the test data'; exit 1 }
$sh=@"
ev() { echo '{"id":1,"command":"inject","events":['`$1',0,0,0]}'; }
tap() { ev 1,`$1,1; sleep 0.15; ev 1,`$1,0; sleep 1; }
pic() { screencap -p /data/local/tmp/pad_`$1.png; }
{
echo '{"id":1,"command":"register","name":"Saltwake test pad","vid":6353,"pid":37888,"bus":"usb","configuration":[{"type":100,"data":[1,3]},{"type":101,"data":[304,305,307,308,310,311,314,315]},{"type":103,"data":[0,1,2,5,9,10,16,17]}],"abs_info":[{"code":0,"info":{"value":0,"minimum":-32768,"maximum":32767,"fuzz":0,"flat":0,"resolution":0}},{"code":1,"info":{"value":0,"minimum":-32768,"maximum":32767,"fuzz":0,"flat":0,"resolution":0}},{"code":2,"info":{"value":0,"minimum":-32768,"maximum":32767,"fuzz":0,"flat":0,"resolution":0}},{"code":5,"info":{"value":0,"minimum":-32768,"maximum":32767,"fuzz":0,"flat":0,"resolution":0}},{"code":9,"info":{"value":0,"minimum":0,"maximum":255,"fuzz":0,"flat":0,"resolution":0}},{"code":10,"info":{"value":0,"minimum":0,"maximum":255,"fuzz":0,"flat":0,"resolution":0}},{"code":16,"info":{"value":0,"minimum":-1,"maximum":1,"fuzz":0,"flat":0,"resolution":0}},{"code":17,"info":{"value":0,"minimum":-1,"maximum":1,"fuzz":0,"flat":0,"resolution":0}}]}'
sleep 2
ev 3,17,1; sleep 0.2; ev 3,17,0; sleep 1; pic title
ev 3,16,1; sleep 0.2; ev 3,16,0; sleep 1; pic moved
ev 3,16,1; sleep 0.2; ev 3,16,0; sleep 0.6; ev 3,16,1; sleep 0.2; ev 3,16,0; sleep 0.6; ev 3,16,1; sleep 0.2; ev 3,16,0; sleep 0.6; tap 304; sleep 1; pic opened; ev 3,17,1; sleep 0.2; ev 3,17,0; sleep 0.6; tap 304; sleep 0.5; pic changed
tap 305; sleep 1; pic back
am start -n app.saltwake/.MainActivity --ei race 2 --ei course 0 >/dev/null 2>&1; am start -n app.saltwake/.MainActivity --ez auto false >/dev/null 2>&1
sleep 5; ev 3,0,-30000; sleep 0.5; pic left; ev 3,0,30000; sleep 0.5; pic right; ev 3,0,0
ev 3,9,255; sleep 1.5; pic skim; ev 3,9,0
tap 315; pic paused; tap 315; sleep 1; pic resumed
sleep 1; } | uinput - 
"@.Replace("`r",'')
$t="$env:TEMP\pad.sh"; [IO.File]::WriteAllText($t,$sh); & $adb push $t /data/local/tmp/pad.sh *>$null; & $adb shell "sh /data/local/tmp/pad.sh"; Start-Sleep 1; & $adb shell screencap -p /data/local/tmp/pad_unplugged.png
foreach($n in 'title','moved','opened','changed','back','left','right','skim','paused','resumed','unplugged'){ & $adb pull "/data/local/tmp/pad_$n.png" "$PSScriptRoot\shots\pad_$n.png" *>$null }
& $adb shell "rm /data/local/tmp/pad_*.png /data/local/tmp/pad.sh"; Remove-Item $t; & $adb logcat -d -s saltwake:I AndroidRuntime:E DEBUG:F | Select-String 'FATAL|Exception|at app|lap ' | Select-Object -Last 4 | % { $_.Line.Substring(0,[Math]::Min(420,$_.Line.Length)) }
& $adb shell am force-stop app.saltwake; & $adb shell input keyevent HOME