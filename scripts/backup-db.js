#!/opt/mseism/runtime/node20/bin/node
// 数据库每日逻辑备份（lsby1984 用户 crontab 调用，无需 root）。
// 主机上没有 mysqldump 客户端（MySQL 在容器里，docker exec 需 root），
// 改用 server 自带的 mysql2 直接导出 schema + 数据；凭据从 server/.env
// 读取，本脚本不落盘任何密码。
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SERVER_DIR = '/opt/mseism/server';
const BACKUP_DIR = '/opt/mseism/backups';
const KEEP_DAYS = 14;

const env = {};
for (const line of fs.readFileSync(path.join(SERVER_DIR, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD|DB_NAME)=(.*)\r?$/);
  if (m) env[m[1]] = m[2].trim();
}

const mysql = require(path.join(SERVER_DIR, 'node_modules', 'mysql2', 'promise'));

(async () => {
  const conn = await mysql.createConnection({
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'mseism',
    charset: 'utf8mb4'
  });
  await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');

  const dbName = env.DB_NAME || 'mseism';
  const [tables] = await conn.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY t",
    [dbName]
  );

  let out =
    `-- Mseism 逻辑备份 ${new Date().toISOString()}\n` +
    `-- 数据库: ${dbName}\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n`;
  let totalRows = 0;

  for (const { t } of tables) {
    const [ddl] = await conn.query('SHOW CREATE TABLE `' + t + '`');
    out += '\n-- ---- ' + t + ' ----\nDROP TABLE IF EXISTS `' + t + '`;\n' + ddl[0]['Create Table'] + ';\n\n';
    const [rows] = await conn.query('SELECT * FROM `' + t + '`');
    if (rows.length === 0) { out += '-- (空表)\n'; continue; }
    const cols = Object.keys(rows[0]);
    const chunks = rows.map(r => '(' + cols.map(c => {
      const v = r[c];
      if (v === null) return 'NULL';
      if (typeof v === 'number') return String(v);
      if (Buffer.isBuffer(v)) return "X'" + v.toString('hex') + "'";
      if (v instanceof Date) return "'" + v.toISOString().slice(0, 19).replace('T', ' ') + "'";
      return conn.escape(String(v));
    }).join(', ') + ')');
    out += 'INSERT INTO `' + t + '` (' + cols.map(c => '`' + c + '`').join(', ') + ') VALUES\n' + chunks.join(',\n') + ';\n';
    totalRows += rows.length;
  }

  await conn.query('COMMIT');
  await conn.end();
  out += '\nSET FOREIGN_KEY_CHECKS=1;\n';

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const outFile = path.join(BACKUP_DIR, 'db-' + stamp + '.sql.gz');
  fs.writeFileSync(outFile, zlib.gzipSync(Buffer.from(out, 'utf8')));

  const roundtrip = zlib.gunzipSync(fs.readFileSync(outFile)).toString('utf8');
  if (!roundtrip.includes('CREATE TABLE')) throw new Error('备份内容校验失败');
  for (const f of fs.readdirSync(BACKUP_DIR)) {
    const p = path.join(BACKUP_DIR, f);
    if (/^db-\d+\.sql\.gz$/.test(f) && Date.now() - fs.statSync(p).mtimeMs > KEEP_DAYS * 86400e3) fs.unlinkSync(p);
  }
  console.log(new Date().toISOString() + ' 备份完成: ' + outFile + ' (' +
    (fs.statSync(outFile).size / 1024).toFixed(0) + 'KB, ' + tables.length + ' 表 ' + totalRows + ' 行)');
})().catch(e => { console.error('备份失败:', e.message); process.exit(1); });
