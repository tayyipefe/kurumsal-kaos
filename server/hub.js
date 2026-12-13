'use strict';
// HTTP(S) + WebSocket front of the game: serves the pages, makes rooms for TV screens,
// routes phone messages to the right room and live input frames to the room's TV.
//
// Two listeners:
//   * phone listener  0.0.0.0:<port>        http, or https when a certificate is given.
//                                           Phones open the game page and join rooms here.
//   * local listener  127.0.0.1:<port + 1>  plain http, reachable only from this computer.
//                                           The TV page can always use it, even in https mode,
//                                           so the TV never sees a certificate warning.
// The TV role runs the live mini-games, so it is accepted only from this computer, and only
// from our own pages:
//   * the connection comes from a loopback address,
//   * the Host header names this computer (blocks DNS rebinding: evil.example resolving to 127.0.0.1),
//   * the Origin header is absent (test clients send none) or is one of our own pages.
// Browsers always send Origin, so another website open on this computer cannot take a room over.

const http = require('http');
const https = require('https');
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
const ROUTES = { '/': '/phone.html', '/oyna': '/phone.html', '/tv': '/tv.html', '/kumanda-testi': '/kumanda-testi.html', '/gorunum-testi': '/gorunum-testi.html', '/fizik-testi': '/fizik-testi.html', '/asansor-testi': '/asansor-testi.html', '/evrak-testi': '/evrak-testi.html' };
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

const isLoopback = (addr) => addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
const LOOPBACK_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** True when an HTTP Host header names this computer. */
function hostHeaderIsLoopback(hostHeader) {
  if (typeof hostHeader !== 'string' || !hostHeader) return false;
  try {
    return LOOPBACK_NAMES.has(new URL(`http://${hostHeader}`).hostname);
  } catch {
    return false;
  }
}

/** True for no Origin (a non-browser client) or a page served by this server on this computer. */
function originIsOwnPage(origin, ports) {
  if (origin === undefined) return true;
  let u;
  try {
    u = new URL(origin);
  } catch {
    return false; // includes "null" (sandboxed frames, file://)
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (!LOOPBACK_NAMES.has(u.hostname)) return false;
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  return ports.includes(port);
}

/** May this upgrade request act as a TV screen? */
function mayBeTv(req, ports) {
  return (
    isLoopback(req.socket.remoteAddress) &&
    hostHeaderIsLoopback(req.headers.host) &&
    originIsOwnPage(req.headers.origin, ports)
  );
}

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  pathname = ROUTES[pathname] || pathname;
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

/**
 * @param {object} opts
 * @param {{key: Buffer|string, cert: Buffer|string}} [opts.tls]  serve phones over https/wss
 * @param {string} [opts.host]   IP to put in join links (default: best LAN address)
 * @param {object} [opts.ws]     overrides for WebSocket timing (pingEveryMs, deadAfterMs)
 * @param {object} [opts.input]  overrides for live input limits (maxInputHz, tvBacklogBytes)
 * @param {number} [opts.timeScale], [opts.schedule], [opts.rng]  passed to every Room (tests)
 */
function createGameServer(opts = {}) {
  const tls = opts.tls || null;
  const rooms = new Map();
  const phoneServer = tls ? https.createServer({ key: tls.key, cert: tls.cert }, serveStatic) : http.createServer(serveStatic);
  // Loopback-only listener: also refuse pages requested under a foreign name (DNS rebinding).
  const localServer = http.createServer((req, res) => {
    if (hostHeaderIsLoopback(req.headers.host)) serveStatic(req, res);
    else res.writeHead(403, { 'Content-Type': 'text/plain' }).end('forbidden');
  });
  let phonePort = 0;
  let localPort = 0;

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
    const scheme = tls ? 'https' : 'http';
    const host = lan[0] ? lan[0].address : 'localhost';
    const joinUrl = `${scheme}://${host}:${phonePort}/?oda=${code}`;
    const room = new Room(code, {
      timeScale: opts.timeScale || 1,
      schedule: opts.schedule,
      rng: opts.rng,
      joinUrl,
      altUrls: lan.slice(1, 3).map((a) => `${scheme}://${a.address}:${phonePort}`),
      qrSvg: qrSvg(joinUrl),
      ...(opts.input || {}),
    });
    rooms.set(code, room);
    return room;
  };

  const onConnection = (conn, req) => {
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
        if (!mayBeTv(req, [phonePort, localPort])) {
          conn.send(
            JSON.stringify({
              t: 'error',
              msg: 'TV ekranı yalnızca oyunun çalıştığı bilgisayarda açılabilir. Siyah pencerede yazan "TV / bilgisayar ekranı" adresini kullan (localhost ile başlar).',
            })
          );
          conn.close(4004);
          return;
        }
        const code = String(msg.code || '').toUpperCase();
        const existing = rooms.get(code);
        room = existing && existing.tvKey === msg.key ? existing : createRoom();
        isTv = true;
        room.addTv(conn);
      } else if (msg.t === 'join') {
        if (player || isTv) return;
        const code = String(msg.code || '').trim().toUpperCase();
        const target = rooms.get(code);
        if (!target) {
          conn.send(JSON.stringify({ t: 'error', msg: 'Bu kodla oda bulunamadı. TV ekranındaki kodu kontrol et.', badCode: true }));
          return;
        }
        player = target.join(conn, { name: msg.name, token: msg.token });
        if (player) room = target;
      } else if (msg.t === 'ping') {
        conn.send(JSON.stringify({ t: 'pong', c: msg.c }));
      } else if (room && player) {
        room.handle(player, msg);
      } else if (room && isTv) {
        room.handleTv(conn, msg);
      }
    });
    // Hot path: live input frames from a phone during a mini-game.
    conn.on('binary', (bytes) => {
      if (room && player) room.onPhoneBinary(player, bytes);
    });
    conn.on('close', () => {
      if (room && isTv) room.removeTv(conn);
      if (room && player) room.disconnect(player, conn);
    });
  };

  const wsPhone = attachWebSocketServer(phoneServer, '/ws', onConnection, opts.ws);
  const wsLocal = attachWebSocketServer(localServer, '/ws', onConnection, opts.ws);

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

  const listenOne = (server, port, host) =>
    new Promise((resolve, reject) => {
      const onError = (e) => {
        server.off('listening', onListening);
        reject(e);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve(server.address().port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    });

  return {
    rooms,
    phoneServer,
    localServer,
    /** The phone port (kept as `port` for older callers). */
    get port() {
      return phonePort;
    },
    get phonePort() {
      return phonePort;
    },
    get localPort() {
      return localPort;
    },
    get secure() {
      return !!tls;
    },
    /** Port 0 picks free ports (tests). Otherwise the local listener uses port + 1. Resolves with the phone port. */
    async listen(port = 0, bindHost = '0.0.0.0') {
      phonePort = await listenOne(phoneServer, port, bindHost);
      try {
        localPort = await listenOne(localServer, port ? port + 1 : 0, '127.0.0.1');
      } catch (e) {
        await new Promise((r) => phoneServer.close(() => r()));
        throw e;
      }
      return phonePort;
    },
    close() {
      clearInterval(sweeper);
      for (const room of rooms.values()) room.dispose();
      rooms.clear();
      wsPhone.closeAll();
      wsLocal.closeAll();
      return Promise.all([
        new Promise((r) => phoneServer.close(() => r())),
        new Promise((r) => localServer.close(() => r())),
      ]);
    },
  };
}

module.exports = { createGameServer, lanAddresses, isLoopback, hostHeaderIsLoopback, originIsOwnPage };
