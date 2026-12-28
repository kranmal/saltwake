D=/data/local/tmp/sw_fx; mkdir -p $D; A="am start -n app.saltwake/.MainActivity"
$A --ez auto true --ei cmd 105 >/dev/null 2>&1; sleep 1; $A --ez hold true >/dev/null 2>&1; sleep 1
screencap -p $D/base0.png; b=0
while [ $b -lt 29 ]; do $A --ez hold true --ei fx $((536870911 ^ (1<<b))) >/dev/null 2>&1; sleep 0.5; screencap -p $D/fx$b.png; b=$((b+1)); done
$A --ez hold true --ei fx 0 >/dev/null 2>&1; sleep 1; screencap -p $D/none.png
$A --ez hold true --ei fx 536870911 >/dev/null 2>&1; sleep 1; screencap -p $D/base1.png
