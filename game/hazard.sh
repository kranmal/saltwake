D=/data/local/tmp; A="am start -n app.saltwake/.MainActivity"
$A --ez auto false --ei cmd 340 --ef steer 1.0 >/dev/null 2>&1; sleep 0.4; for i in 1 2 3 4; do screencap -p $D/sw_fall$i.png; done
$A --ez auto false --ei cmd 98 --ef steer 0.45 >/dev/null 2>&1; sleep 0.2; for i in 1 2 3 4; do screencap -p $D/sw_wreck$i.png; done
$A --ez auto true --ei cmd 100 >/dev/null 2>&1; sleep 1; input tap 2277 100; sleep 1; input tap 1676 206; sleep 1; screencap -p $D/sw_page.png; input swipe 1200 900 1200 200 300; sleep 1; screencap -p $D/sw_page2.png
