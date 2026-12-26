#!/bin/bash
# ============ EnglishPal APK 构建脚本（无需 Gradle） ============
# 产物: EnglishPal-v2.2.apk（项目根目录），内置全部网页资源，离线可用
set -e
cd "$(dirname "$0")/.."   # 回到项目根目录
PROJ="$(pwd)"
TOOLCHAIN="$(cd .. && pwd)/.toolchain"

export JAVA_HOME="$(ls -d "$TOOLCHAIN"/jdk-17*/Contents/Home 2>/dev/null | head -1)"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$TOOLCHAIN/android-sdk/build-tools/34.0.0"
PLATFORM="$TOOLCHAIN/android-sdk/platforms/android-34/android.jar"

[ -x "$BT/aapt2" ] || { echo "错误：缺少 Android build-tools"; exit 1; }
[ -f "$PLATFORM" ] || { echo "错误：缺少 android.jar"; exit 1; }

WORK="$PROJ/android/build"
rm -rf "$WORK"
mkdir -p "$WORK/assets" "$WORK/res/drawable" "$WORK/classes"

echo "[1/6] 打包网页资源到 assets..."
cp "$PROJ/index.html" "$PROJ/styles.css" "$PROJ/sw.js" "$PROJ/manifest.webmanifest" "$WORK/assets/"
cp -R "$PROJ/js" "$PROJ/data" "$PROJ/icons" "$WORK/assets/"
mkdir -p "$WORK/res/drawable"
cp "$PROJ/icons/icon-512.png" "$WORK/res/drawable/icon.png"

echo "[2/6] aapt2 编译资源..."
"$BT/aapt2" compile --dir "$WORK/res" -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/app.unsigned.apk" -I "$PLATFORM" \
  --manifest "$PROJ/android/app/AndroidManifest.xml" \
  -A "$WORK/assets" "$WORK/res.zip"

echo "[3/6] 编译 Java..."
javac --release 8 -classpath "$PLATFORM" -d "$WORK/classes" \
  "$PROJ/android/app/src/com/englishpal/app/MainActivity.java" 2>&1 | grep -v "警告\|warning" || true

echo "[4/6] dex..."
mkdir -p "$WORK/dex"
"$BT/d8" --release --min-api 21 --lib "$PLATFORM" --output "$WORK/dex" \
  $(find "$WORK/classes" -name "*.class")

echo "[5/6] 合并 dex 进 APK..."
cd "$WORK"
cp dex/classes.dex .
zip -q app.unsigned.apk classes.dex

echo "[6/6] 对齐 + 签名..."
"$BT/zipalign" -f 4 app.unsigned.apk app.aligned.apk
KS="$PROJ/android/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=EnglishPal Debug, OU=Dev, O=EnglishPal, C=CN" 2>/dev/null
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --ks-key-alias androiddebugkey --out "$PROJ/EnglishPal-v2.2.apk" app.aligned.apk
"$BT/apksigner" verify "$PROJ/EnglishPal-v2.2.apk" && echo ""
echo "✅ APK 构建完成: $PROJ/EnglishPal-v2.2.apk"
ls -lh "$PROJ/EnglishPal-v2.2.apk" | awk '{print "   大小:", $5}'