#!/bin/bash
# ============ EnglishPal 构建脚本 ============
# 把 src/js/*.js 转译为 ES5（兼容旧浏览器）输出到 js/
# 线上部署的是 js/ 里的构建产物；改代码请改 src/js/ 再运行本脚本
set -e
cd "$(dirname "$0")"

TOOLCHAIN="$(cd .. && pwd)/.toolchain"
# babel 的 shebang 需要 node 在 PATH 中
NODE_BIN=$(ls -d "$TOOLCHAIN"/node-v*/bin 2>/dev/null | head -1)
[ -n "$NODE_BIN" ] && export PATH="$NODE_BIN:$PATH"
BABEL="$TOOLCHAIN/babelproj/node_modules/.bin/babel"

if [ ! -x "$BABEL" ]; then
  echo "错误：找不到 Babel。请先在 $TOOLCHAIN/babelproj 执行 npm install"
  exit 1
fi

mkdir -p js
COUNT=0
for f in src/js/*.js; do
  name=$(basename "$f")
  "$BABEL" "$f" --out-file "js/$name" --config-file "$TOOLCHAIN/babelproj/babel.config.json" --quiet
  COUNT=$((COUNT + 1))
done
echo "✓ 已转译 $COUNT 个文件：src/js/ → js/（ES5，兼容 Chrome 40+ / Safari 10+）"