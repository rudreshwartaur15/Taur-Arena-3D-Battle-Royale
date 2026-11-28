// Minimal RFC 6455 WebSocket server (text frames, ping/pong, close, fragmentation). No dependencies.
const crypto = require('crypto'), EventEmitter = require('events');
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX = 64 * 1024;
class Conn extends EventEmitter {
  constructor(sock, ip) { super(); this.sock = sock; this.ip = ip; this.buf = Buffer.alloc(0); this.open = true; this.frag = null; this.alive = true;
    sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); try { this.parse(); } catch (e) { this.close(1002); } });
    sock.on('close', () => this.fin()); sock.on('error', () => this.fin()); sock.setNoDelay(true); }
  fin() { if (!this.open) return; this.open = false; this.emit('close'); }
  parse() {
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const fin = !!(b[0] & 128), op = b[0] & 15, masked = !!(b[1] & 128); let len = b[1] & 127, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; } else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
      if (len > MAX) return this.close(1009); if (!masked) return this.close(1002);
      if (b.length < off + 4 + len) return;
      const mask = b.slice(off, off + 4), data = Buffer.from(b.slice(off + 4, off + 4 + len)); for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = b.slice(off + 4 + len);
      if (op === 8) return this.close(1000); if (op === 9) { this.frame(10, data); continue; } if (op === 10) { this.alive = true; continue; }
      if (op === 1 || op === 2) { this.frag = { op, parts: [data] }; } else if (op === 0 && this.frag) this.frag.parts.push(data); else continue;
      if (fin) { const f = this.frag; this.frag = null; if (f.op === 1) this.emit('message', Buffer.concat(f.parts).toString('utf8')); }
    }
  }
  frame(op, data) { if (!this.open) return; const n = data.length; let h;
    if (n < 126) h = Buffer.from([128 | op, n]); else if (n < 65536) { h = Buffer.alloc(4); h[0] = 128 | op; h[1] = 126; h.writeUInt16BE(n, 2); } else { h = Buffer.alloc(10); h[0] = 128 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    try { this.sock.write(Buffer.concat([h, data])); } catch (e) { this.fin(); } }
  send(s) { this.frame(1, Buffer.from(s)); }
  ping() { this.alive = false; this.frame(9, Buffer.alloc(0)); }
  close(code = 1000) { if (!this.open) return; const c = Buffer.alloc(2); c.writeUInt16BE(code); this.frame(8, c); this.open = false; try { this.sock.end(); } catch (e) {} this.emit('close'); }
}
function attach(server, path, onConn) {
  server.on('upgrade', (req, sock) => {
    if (req.url.split('?')[0] !== path || (req.headers.upgrade || '').toLowerCase() !== 'websocket' || !req.headers['sec-websocket-key']) { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress; onConn(new Conn(sock, ip), req);
  });
}
module.exports = { attach };
