# Checks championship scoring on the PC, using the classes from the last build.
$k="$HOME\android-tools"; $j="$k\jdk\jdk-17.0.21.1+2\bin"; $jar="$k\sdk\platforms\android-37.0\android.jar"; $c="$HOME\sw-build\cls"; $o="$HOME\sw-build\cup"
New-Item -ItemType Directory -Force $o | Out-Null; & "$j\javac.exe" -nowarn -classpath "$jar;$c" -d $o "$PSScriptRoot\tools\CupTest.java"; & "$j\java.exe" -cp "$o;$c" app.saltwake.CupTest
