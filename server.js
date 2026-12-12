// 贪吃蛇竞技场 · 联机中转服务器（零依赖，纯 Node 内置模块）
// 运行：node server.js  （默认端口 8080，可改 PORT 环境变量）
// 房间消息由服务器转发：房主 -> 所有访客，访客 -> 房主。不做 P2P 打洞，只要浏览器能访问本服务器即可联机。
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const HTML_FILE = path.join(__dirname, '贪吃蛇竞技场.html');
// 仓库不带 HTML 时，启动时从线上链接拉取并缓存（同源托管，联机地址自动填本服务器）
const REMOTE_HTML = 'https://4mnf7cr7782yp.doubao.link/app/app_17ku9wwnvcm';
let htmlCache = null;
async function getHtml() {
  if (fs.existsSync(HTML_FILE)) return fs.readFileSync(HTML_FILE);
  if (htmlCache) return htmlCache;
  const res = await fetch(REMOTE_HTML);
  htmlCache = Buffer.from(await res.arrayBuffer());
  return htmlCache;
}

// code -> { host: res|null, guests: Set<res> }
const rooms = new Map();

function getRoom(code) {
  if (!rooms.has(code)) rooms.set(code, { host: null, guests: new Set() });
  return rooms.get(code);
}
function sseSend(res, obj) {
  try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) {}
}
function cleanupRoom(code) {
  const r = rooms.get(code);
  if (!r) return;
  if (!r.host && r.guests.size === 0) rooms.delete(code);
}

const server = http.createServer((req, res) => {
  // 跨域：页面可能从别的地址打开，服务器在局域网/公网另一个端口
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  const url = new URL(req.url, 'http://localhost');

  // ---- 静态页面 ----
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    getHtml().then(buf => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buf);
    }).catch(err => {
      res.writeHead(500); res.end('页面加载失败：' + err.message);
    });
    return;
  }

  // ---- SSE 订阅：GET /api/subscribe?code=XXXX&role=host|guest ----
  if (req.method === 'GET' && url.pathname === '/api/subscribe') {
    const code = (url.searchParams.get('code') || '').toUpperCase();
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
    if (!code) { res.writeHead(400); return res.end('missing code'); }
    const room = getRoom(code);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(': ok\n\n');

    if (role === 'host') {
      // 新房主替换旧房主，旧房主收到 host-left
      if (room.host && room.host !== res) sseSend(room.host, { type: 'host-left' });
      room.host = res;
    } else {
      if (!room.host) { sseSend(res, { type: 'host-offline' }); }
      else {
        room.guests.add(res);
        sseSend(room.host, { type: 'joined' });
      }
    }

    const heartbeat = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) {} }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      if (role === 'host') {
        if (room.host === res) {
          room.host = null;
          room.guests.forEach(g => sseSend(g, { type: 'host-left' }));
          room.guests.clear();
          cleanupRoom(code);
        }
      } else {
        room.guests.delete(res);
        cleanupRoom(code);
      }
    });
    return;
  }

  // ---- 发消息：POST /api/send  body {code, role, msg} ----
  if (req.method === 'POST' && url.pathname === '/api/send') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      let data;
      try { data = JSON.parse(body); } catch (e) { res.writeHead(400); return res.end('bad json'); }
      const code = (data.code || '').toUpperCase();
      const role = data.role === 'host' ? 'host' : 'guest';
      const msg = data.msg;
      if (!code || !msg) { res.writeHead(400); return res.end('missing code/msg'); }
      const room = rooms.get(code);
      if (!room) { res.writeHead(404); return res.end('room not found'); }
      if (role === 'host') {
        room.guests.forEach(g => sseSend(g, msg));
      } else {
        if (room.host) sseSend(room.host, msg);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // 健康检查（Render 等平台探活用）
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    return res.end('{"ok":true,"rooms":' + rooms.size + '}');
  }

  res.writeHead(404); res.end('not found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('贪吃蛇竞技场中转服务器已启动: http://0.0.0.0:' + PORT);
  console.log('本机访问: http://127.0.0.1:' + PORT);
});
