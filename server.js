// Ретранслятор Football Rise: пересылает сообщения между хозяином и гостем по коду.
const http = require('http');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 10000;
const rooms = new Map(); // код -> { host, guest }

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Football Rise relay: работает');
});
const wss = new WebSocketServer({ server });
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

wss.on('connection', ws => {
  ws.room = null; ws.role = null; ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'create') {
      const code = String(m.code || '');
      if (!/^\d{4}$/.test(code)) return send(ws, { t: 'bad' });
      if (rooms.has(code) && rooms.get(code).host) return send(ws, { t: 'taken' });
      rooms.set(code, { host: ws, guest: null });
      ws.room = code; ws.role = 'host';
      return send(ws, { t: 'created' });
    }
    if (m.t === 'join') {
      const code = String(m.code || ''), r = rooms.get(code);
      if (!r || !r.host) return send(ws, { t: 'nohost' });
      if (r.guest) return send(ws, { t: 'full' });
      r.guest = ws; ws.room = code; ws.role = 'guest';
      send(ws, { t: 'joined' });
      send(r.host, { t: 'peer' });
      return;
    }
    if (m.t === 'msg') {
      const r = rooms.get(ws.room); if (!r) return;
      send(ws.role === 'host' ? r.guest : r.host, { t: 'msg', d: m.d });
    }
  });
  ws.on('close', () => {
    const r = ws.room && rooms.get(ws.room); if (!r) return;
    send(ws.role === 'host' ? r.guest : r.host, { t: 'gone' });
    if (ws.role === 'host') rooms.delete(ws.room); else r.guest = null;
  });
});
// держим соединения живыми (Render иначе может их оборвать)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 25000);
server.listen(PORT, () => console.log('Relay on', PORT));
