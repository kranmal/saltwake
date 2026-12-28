L="logcat -d -s saltwake:I"; f() { sleep 5.5; echo "$1: $($L | tail -1 | grep -oE 'fx [0-9a-f]+')"; }
am force-stop app.saltwake; am start -n app.saltwake/.MainActivity >/dev/null 2>&1; sleep 4
input tap 1676 206; sleep 1; f start
input tap 644 404; f noise_off
input tap 644 404; f noise_on
input tap 1729 262; f all_off
input tap 1212 262; f all_on
screencap -p /data/local/tmp/sw_fxpage.png; input tap 692 262; sleep 1; screencap -p /data/local/tmp/sw_menu.png
