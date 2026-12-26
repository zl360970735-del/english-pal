#!/bin/bash
# EnglishPal 一条命令启动
cd "$(dirname "$0")"
PORT="${1:-8000}"
echo ""
echo "  EnglishPal v2 已启动"
echo "  本机访问:   http://localhost:$PORT"
echo "  手机访问:   用同一 Wi-Fi 下电脑 IP:$PORT（浏览器打开后可「安装到主屏幕」）"
echo "  停止服务:   Ctrl+C"
echo ""
exec python3 -m http.server "$PORT"