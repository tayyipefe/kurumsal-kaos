'use strict';
// HTTP static server + WebSocket hub. Creates rooms for TV screens and routes
// phone messages to the right room.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { attachWebSocketServer } = require('./ws');
const { Room } = require('./room');
const { qrSvg } = require('./qr');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';
const MAX_ROOMS = 50;
const IDLE_ROOM_MS = 30 * 60 * 1000;

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if ((a.family !== 'IPv4' && a.family !== 4) || a.internal) continue;
      if (a.address.startsWith('169.254.')) continue;
      const virtual = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Docker|vboxnet|ZeroTier|Tailscale|Hamachi|Radmin|Bluetooth/i.test(
        name
      );
      const privateNet = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      const wifi = /wi-?fi|wlan|kablosuz|wireless/i.test(name);
      out.push({
        name,
        address: a.address,
        score: (virtual ? 0 : 10) + (privateNet ? 5 : 0) + (wifi ? 3 : 0) + (a.address.startsWith('192.168.') ? 1 : 0),
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/' || pathname === '/oyna') pathname = '/phone.html';
  if (pathname === '/tv') pathname = '/tv.html';
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bulunamadı');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function createGameServer(opts = {}) {
  const rooms = new Map();
  const server = http.createServer(serveStatic);
  let port = 0;

  const newCode = () => {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
      if (!rooms.has(code)) return code;
    }
  };

  const createRoom = () => {
    if (rooms.size >= MAX_ROOMS) {
      const idle = [...rooms.values()].filter((r) => r.isEmpty()).sort((a, b) => a.lastActivity - b.lastActivity);
      if (idle[0]) {
        idle[0].dispose();
        rooms.delete(idle[0].code);
      }
    }
    const code = newCode();
    const lan = opts.host ? [{ address: opts.host }] : lanAddresses();
    const host = lan[0] ? lan[0].address : 'localhost';
    const joinUrl = `http://${host}:${port}/?oda=${code}`;
    const room = new Room(code, {
      timeScale: opts.timeScale || 1,
      schedule: opts.schedule,
      rng: opts.rng,
      joinUrl,
      altUrls: lan.slice(1, 3).map((a) => `http://${a.address}:${port}`),
      qrSvg: qrSvg(joinUrl),
    });
    rooms.set(code, room);
    return room;
  };

  const ws = attachWebSocketServer(server, '/ws', (conn) => {
    let room = null;
    let player = null;
    let isTv = false;
    conn.on('message', (text) => {
      let msg;
      try {
        msg = JSON.parse(text);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      if (msg.t === 'tv') {
        if (room) return;
        const code = String(msg.code || '').toUpperCase();
        const existing = rooms.get(code);
        room = existing && existing.tvKey === msg.key ? existing : createRoom();
        isTv = true;
        room.addTv(conn);
      } else if (msg.t === 'join') {
        if (player) return;
        const code = String(msg.code || '').trim().toUpperCase();
        const target = rooms.get(code);
        if (!target) {
          conn.send(JSON.stringify({ t: 'error', msg: 'Bu kodla oda bulunamadı. TV ekranındaki kodu kontrol et.', badCode: true }));
          return;
        }
        player = target.join(conn, { name: msg.name, token: msg.token });
        if (player) room = target;
      } else if (msg.t === 'ping') {
        conn.send('{"t":"pong"}');
      } else if (room && player) {
        room.handle(player, msg);
      }
    });
    conn.on('close', () => {
      if (room && isTv) room.removeTv(conn);
      if (room && player) room.disconnect(player, conn);
    });
  });

  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.isEmpty() && now - room.lastActivity > IDLE_ROOM_MS) {
        room.dispose();
        rooms.delete(code);
      }
    }
  }, 60000);
  sweeper.unref();

  return {
    server,
    rooms,
    get port() {
      return port;
    },
    listen(p = 0, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        const onError = (e) => {
          server.off('listening', onListening);
          reject(e);
        };
        const onListening = () => {
          server.off('error', onError);
          port = server.address().port;
          resolve(port);
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(p, host);
      });
    },
    close() {
      clearInterval(sweeper);
      for (const room of rooms.values()) room.dispose();
      rooms.clear();
      ws.closeAll();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

module.exports = { createGameServer, lanAddresses };
