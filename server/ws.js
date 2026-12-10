'use strict';
// Minimal RFC 6455 WebSocket server (text frames only). No dependencies, so the
// game runs with a plain Node.js install and nothing has to be downloaded.

const crypto = require('crypto');
const { EventEmitter } = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD = 64 * 1024;
const PING_EVERY_MS = 15000;
const DEAD_AFTER_MS = 45000;

class WsConnection extends EventEmitter {
  constructor(socket) {
    super();
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragBytes = 0;
    this.fragOpcode = 0;
    this.open = true;
    this.lastSeen = Date.now();
    socket.setNoDelay(true);
    socket.on('data', (d) => this._onData(d));
    socket.on('close', () => this._closed());
    // The HTTP server allows half-open sockets, so finish our side when the peer leaves.
    socket.on('end', () => {
      this._closed();
      socket.destroy();
    });
    socket.on('error', () => {
      this._closed();
      socket.destroy();
    });
  }

  _onData(chunk) {
    if (!this.open) return;
    this.lastSeen = Date.now();
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    while (this.open) {
      const buf = this.buffer;
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        if (buf.readUInt32BE(2) !== 0) return this.close(1009);
        len = buf.readUInt32BE(6);
        off = 10;
      }
      if (len > MAX_PAYLOAD) return this.close(1009);
      if (!masked) return this.close(1002); // browsers always mask
      if (buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4);
      const payload = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) payload[i] ^= mask[i & 3];
      this.buffer = buf.subarray(off + 4 + len);
      this._onFrame(fin, opcode, payload);
    }
  }

  _onFrame(fin, opcode, payload) {
    switch (opcode) {
      case 0x8: // close
        this._sendFrame(0x8, payload.subarray(0, 2));
        this._endSocket();
        this._closed();
        return;
      case 0x9: // ping
        this._sendFrame(0xa, payload);
        return;
      case 0xa: // pong
        return;
      case 0x1:
      case 0x2:
        if (fin) return this._deliver(opcode, payload);
        this.fragOpcode = opcode;
        this.fragments = [payload];
        this.fragBytes = payload.length;
        return;
      case 0x0: {
        if (!this.fragments.length) return this.close(1002);
        this.fragments.push(payload);
        this.fragBytes += payload.length;
        if (this.fragBytes > MAX_PAYLOAD) return this.close(1009);
        if (fin) {
          const data = Buffer.concat(this.fragments);
          this.fragments = [];
          this.fragBytes = 0;
          this._deliver(this.fragOpcode, data);
        }
        return;
      }
      default:
        this.close(1002);
    }
  }

  _deliver(opcode, data) {
    if (opcode === 0x1) this.emit('message', data.toString('utf8'));
  }

  send(text) {
    if (!this.open) return;
    this._sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  _sendFrame(opcode, payload) {
    if (this.socket.destroyed) return;
    const len = payload.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x80 | opcode, len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len, 6);
    }
    try {
      this.socket.write(Buffer.concat([header, payload]));
    } catch {
      /* socket already gone */
    }
  }

  ping() {
    if (Date.now() - this.lastSeen > DEAD_AFTER_MS) {
      this.terminate();
      return;
    }
    this._sendFrame(0x9, Buffer.alloc(0));
  }

  close(code = 1000) {
    if (!this.open) return;
    const b = Buffer.alloc(2);
    b.writeUInt16BE(code, 0);
    this._sendFrame(0x8, b);
    this._endSocket();
    this._closed();
  }

  // Half-close politely, but never leave the socket hanging if the peer stays silent.
  _endSocket() {
    this.socket.end();
    setTimeout(() => this.socket.destroy(), 1000).unref();
  }

  terminate() {
    this._closed();
    this.socket.destroy();
  }

  _closed() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }
}

function attachWebSocketServer(httpServer, path, onConnection) {
  const conns = new Set();
  const pinger = setInterval(() => {
    for (const c of conns) c.ping();
  }, PING_EVERY_MS);
  pinger.unref();

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      /* bad url */
    }
    const key = req.headers['sec-websocket-key'];
    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    if (pathname !== path || !key || upgrade !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    const conn = new WsConnection(socket);
    conns.add(conn);
    conn.on('close', () => conns.delete(conn));
    onConnection(conn, req);
    if (head && head.length) conn._onData(head);
  });

  return {
    closeAll() {
      clearInterval(pinger);
      for (const c of conns) c.terminate();
    },
  };
}

module.exports = { attachWebSocketServer };
