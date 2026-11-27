#!/bin/bash
# MseisM 后端启动脚本（由 systemd 调用）。
# 凭据一律放在 server/.env（config.js 通过 dotenv 加载），本脚本不得写入任何密钥。
set -e

export NODE_ENV=production

# 优先使用用户态 Node 20（安装与升级方式见 README；sharp 0.35 要求 >=20.9），
# 不存在时回退系统 node（历史版本 18，届时 sharp 会自动降级为占位图导出）
NODE_BIN="/opt/mseism/runtime/node20/bin/node"
if [ ! -x "$NODE_BIN" ]; then
  NODE_BIN="$(command -v node)"
fi

cd /opt/mseism/server
exec "$NODE_BIN" server.js
