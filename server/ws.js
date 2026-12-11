'use strict';
// Minimal RFC 6455 WebSocket server with text and binary frames. No dependencies.
// Tuned for tiny, frequent input frames: Nagle is off, each frame is written with
// a single write() call, and the caller can see the socket backlog to drop stale data.

const crypto = require('crypto');
const { EventEmitter } = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const DEFAULTS = { maxPayload: 64 * 1024, pingEveryMs: 5000, deadAfterMs: 15000 };

class WsConnection extends EventEmitter {
  constructor(socket, opts) {
    super();
    this.socket = socket;
    this.opts = opts;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragBytes = 0;
    this.fragOpcode = 0;
    this.open = true;
    this.lastSeen = Date.now();
    socket.setNoDelay(true); // never wait to batch small input frames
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

  /** Bytes queued in the kernel/user-space write buffer and not yet sent. */
  get bufferedBytes() {
    return this.socket.writableLength;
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
      if (len > this.opts.maxPayload) return this.close(1009);
      if (!masked) return this.close(1002); // clients must mask (RFC 6455 5.1)
      if (buf.length < off + 4 + len) return;
      const m0 = buf[off];
      const m1 = buf[off + 1];
      const m2 = buf[off + 2];
      const m3 = buf[off + 3];
      const payload = Buffer.allocUnsafe(len);
      const start = off + 4;
      for (let i = 0; i < len; i++) {
        const k = i & 3;
        payload[i] = buf[start + i] ^ (k === 0 ? m0 : k === 1 ? m1 : k === 2 ? m2 : m3);
      }
      this.buffer = buf.subarray(start + len);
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
        if (this.fragments.length) return this.close(1002); // new message inside a fragmented one
        if (fin) return this._deliver(opcode, payload);
        this.fragOpcode = opcode;
        this.fragments = [payload];
        this.fragBytes = payload.length;
        return;
      case 0x0: {
        if (!this.fragments.length) return this.close(1002);
        this.fragments.push(payload);
        this.fragBytes += payload.length;
        if (this.fragBytes > this.opts.maxPayload) return this.close(1009);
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
    else this.emit('binary', data);
  }

  send(text) {
    if (!this.open) return;
    this._sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  sendBinary(bytes) {
    if (!this.open) return;
    this._sendFrame(0x2, bytes);
  }

  _sendFrame(opcode, payload) {
    if (this.socket.destroyed) return;
    const len = payload.length;
    const head = len < 126 ? 2 : len < 65536 ? 4 : 10;
    const frame = Buffer.allocUnsafe(head + len);
    frame[0] = 0x80 | opcode;
    if (head === 2) {
      frame[1] = len;
    } else if (head === 4) {
      frame[1] = 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 127;
      frame.writeUInt32BE(0, 2);
      frame.writeUInt32BE(len, 6);
    }
    if (len) frame.set(payload, head);
    try {
      this.socket.write(frame);
    } catch {
      /* socket already gone */
    }
  }

  ping() {
    if (Date.now() - this.lastSeen > this.opts.deadAfterMs) {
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

function attachWebSocketServer(httpServer, path, onConnection, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const conns = new Set();
  const pinger = setInterval(() => {
    for (const c of conns) c.ping();
  }, opts.pingEveryMs);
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
    const conn = new WsConnection(socket, opts);
    conns.add(conn);
    conn.on('close', () => conns.delete(conn));
    onConnection(conn, req);
    if (head && head.length) conn._onData(head);
  });

  return {
    get size() {
      return conns.size;
    },
    closeAll() {
      clearInterval(pinger);
      for (const c of conns) c.terminate();
    },
  };
}

module.exports = { attachWebSocketServer };
