# Mseism 设备监测系统

野外地震监测设备的实时监控系统：后端每 5 秒从上游设备接口拉取设备状态，
前端在地图与列表中实时展示设备分布与在线/离线状态；支持自定义分组管理、
每日分组变化自动记录导出（CSV + 地图截图 zip）、root / admin 两级后台。

## 技术栈

- 前端：Vue 3 + Vite + Pinia + vue-router + Socket.IO Client + Leaflet（高德瓦片）
- 后端：Express 5 + MySQL(mysql2) + Socket.IO + JWT(bcryptjs) + node-cron + sharp / @napi-rs/canvas
- 部署：systemd 直跑 Node + 1Panel OpenResty 反向代理（80/443）

## 目录结构

```
client/              前端源码与构建产物 dist/（OpenResty 直接托管）
server/              后端服务（默认端口 3001，凭据全部在 server/.env）
  services/          业务服务（设备同步/分组变化导出/地图截图）
  routes/            REST 路由（/api/*）
scripts/
  setup-server.sh    新服务器初始化（Docker、目录、中文字体）
systemd/
  mseism.service     服务单元（与本机 /etc/systemd/system 已装版本一致）
start.sh             后端启动脚本（不含任何密钥）
```

## 本地开发

```bash
# 后端（需先准备 server/.env，参考 server/.env.example）
cd server && npm ci && npm run dev

# 前端
cd client && npm ci --legacy-peer-deps && npm run dev

# 测试 / 检查
cd server && npm run lint && npm test        # 需要 MySQL（测试库）
cd client && npm run lint && npm run build
```

## 生产部署（本机实际方式）

```bash
systemctl restart mseism        # start.sh → node server/server.js（3001）
journalctl -u mseism -f         # 观察同步/导出日志
```

前端发布：`cd client && npm run build`，产物落在 `client/dist`，由
OpenResty 站点（mseism.work）直接托管并反代 `/api`、`/socket.io`。

### 数据库备份

每日 03:30 由 `lsby1984` 的用户 crontab 自动执行
`scripts/backup-db.js`（逻辑备份 schema + 数据 → `backups/db-*.sql.gz`，
保留 14 天，凭据从 `server/.env` 读取）。手动执行：直接运行该脚本。
主机上没有 mysqldump 客户端（MySQL 在容器内），因此用的是 server 自带
的 mysql2 导出；如需物理备份请以 root 通过 `docker exec` 调用容器内
mysqldump。

### Node 运行时

应用使用**用户态 Node 20**（`/opt/mseism/runtime/node20`，官方二进制，
`start.sh` 以绝对路径引用，系统级 `/usr/bin/node` 18 未被改动——它被
redis-commander 等其他服务共用）。升级方式：下载新版 tar.xz 到
`/opt/mseism/runtime/`，解压后把 `node20` 软链指向新目录即可。
`client/node_modules.root-owned-backup/` 是一次 root 属主事故的旧依赖
备份（无法以普通用户删除），清理：`sudo rm -rf` 该目录并删除
`vitest.config.js` 中对应的 exclude。

### 关键配置

- `server/.env`：数据库、JWT、上游设备接口地址、限流、导出与瓦片配置
  （字段说明见 `server/.env.example`）
- 每日 0:05 自动检测自定义分组变化并生成 zip 到 `server/data/downloads/`，
  保留 365 天（`DOWNLOAD_*` 环境变量可调）

## 质量基线

- 服务端 Jest 176 用例（`npm test`，隔离环境可跑）；两端 ESLint 0 error
- GitHub Actions（`.github/workflows/ci-cd.yml`）：server lint+test（含
  MySQL service）、client lint+build，Node 20

## 分支

- `master`：生产分支
- `fix/ghost-devices-and-frontend`：2026-11 安全与数据修复批次
  （幽灵设备根治、分组接口鉴权、监控页真实数据等，详见提交记录）
