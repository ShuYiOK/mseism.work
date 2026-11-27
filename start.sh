#!/bin/bash
# MseisM 后端启动脚本（由 systemd 调用）。
# 凭据一律放在 server/.env（config.js 通过 dotenv 加载），本脚本不得写入任何密钥。
set -e

export NODE_ENV=production

cd /opt/mseism/server
exec node server.js
