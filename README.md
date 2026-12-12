# snake-arena-server

贪吃蛇竞技场联机中转服务器（零依赖 Node，SSE 收 + POST 发）。

## 本地运行

```
node server.js
```
默认 8080 端口，`PORT=1234 node server.js` 可改。

## Render 部署

1. render.com → New → Blueprint（或 Web Service）→ 连接本仓库
2. Build: `npm install`，Start: `node server.js`，Plan: Free
3. 得到 `https://xxx.onrender.com`，两人都打开这个地址
4. 房主「创建房间」发码，好友输码「加入房间」

免费版 15 分钟无访问休眠，冷启动约 30–60 秒。

## 说明

- 游戏页面由服务器同源托管，联机服务器地址留空即可。
- 仓库不带游戏 HTML；服务器本地没有 HTML 时会自动从线上链接拉取缓存。
- 纯中转，无数据库，房间随连接断开自动清除。
