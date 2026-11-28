// TAUR ARENA 3D - HTTP static host + WebSocket lobby/room server
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const C = require('./config'), ws = require('./ws'), { Match } = require('./match');
const ROOT = path.join(__dirname, '..'), MIME = { '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, rooms: rooms.size, uptime: process.uptime() | 0 })); }
  let f = u === '/' ? '/public/index.html' : u.startsWith('/shared/') ? u : '/public' + u;
  const p = path.normalize(path.join(ROOT, f)); if (!p.startsWith(path.join(ROOT, 'public')) && !p.startsWith(path.join(ROOT, 'shared'))) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
    const ext = path.extname(p), h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': p.includes('vendor') ? 'public, max-age=86400' : 'no-cache', 'X-Content-Type-Options': 'nosniff' };
    if (/\.(js|css|html|json|svg)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding'; res.writeHead(200, h); return res.end(require('zlib').gzipSync(d)); }
    res.writeHead(200, h); res.end(d); });
});
const os = require('os');
const lanIPs = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
const conns = new Set(), perIp = new Map(), roomMake = new Map(), rooms = new Map(), fails = new Map(), A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rid = n => Array.from(crypto.randomBytes(n), b => A[b % A.length]).join('');
const clean = (s, n = 16) => String(s || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, n);
const num = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : d; };
const send = (c, o) => { if (c && c.open) c.send(JSON.stringify(o)); };

const waitLeft = r => r.public && r.autoAt ? Math.max(0, Math.ceil((r.autoAt - Date.now()) / 1000)) : 0;
function lobbyMsg(r) {
  return { t: 'lobby', public: !!r.public, wait: waitLeft(r), room: r.id, code: r.id, host: r.hostId, state: r.state, cfg: r.cfg, locked: r.locked, cd: r.cd,
    players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, char: p.char, squad: p.squad, ready: p.ready, on: p.on })) };
}
const bcast = (r, o) => { const s = JSON.stringify(o); for (const p of r.players.values()) if (p.ws && p.ws.open) p.ws.send(s); };
const pushLobby = r => bcast(r, lobbyMsg(r));
function assignSquad(r, p) { const cap = Math.min(C.MAX_SQUAD, r.cfg.squadSize); for (let s = 0; s < r.cfg.squads; s++) { if ([...r.players.values()].filter(q => q !== p && q.squad === s).length < cap) { p.squad = s; return; } } p.squad = 0; }
function newRoom(mode) {
  let id; do id = String(100000 + crypto.randomInt(900000)); while (rooms.has(id));
  const cfg = mode === 'public' ? { mode, squads: 4, squadSize: 4, diff: 'normal' } : mode === 'solo' ? { mode, squads: 4, squadSize: 4, diff: 'normal' } : mode === 'custom' ? { mode, squads: 4, squadSize: 4, diff: 'normal' } : { mode: 'friends', squads: 3, squadSize: 5, diff: 'normal' };
  const r = { id, key: rid(6), cfg, hostId: null, players: new Map(), state: 'lobby', locked: false, match: null, cd: 0, timers: [], nextPid: 1, idle: Date.now(), public: mode === 'public', autoAt: 0 }; rooms.set(id, r); return r;
}
function addPlayer(r, c, name, char) {
  const p = { id: r.nextPid++, name: clean(name) || 'Player' + Math.floor(Math.random() * 900 + 100), char: num(char, 0, 5, 0), squad: 0, ready: false, ws: c, secret: crypto.randomBytes(12).toString('hex'), on: true, left: 0 };
  r.players.set(p.id, p); assignSquad(r, p); if (!r.hostId) r.hostId = p.id; return p;
}
function bind(c, r, p) { c.room = r; c.player = p; p.ws = c; p.on = true; }
function removePlayer(r, p, why) {
  r.players.delete(p.id); if (r.match) r.match.humanLeft(p.id);
  if (r.hostId === p.id) { const n = [...r.players.values()].find(q => q.on) || [...r.players.values()][0]; r.hostId = n ? n.id : null; }
  if (!r.players.size) { r.idle = Date.now(); } pushLobby(r);
}
function startMatch(r) {
  if (r.state !== 'lobby') return; r.state = 'countdown'; r.cd = C.COUNTDOWN; pushLobby(r);
  const iv = setInterval(() => { if (!rooms.has(r.id) || !r.players.size) { clearInterval(iv); r.state = 'lobby'; return; } r.cd--; pushLobby(r);
    if (r.cd <= 0) { clearInterval(iv); r.state = 'match'; r.match = new Match(r, send, () => { r.match = null; if (r.public) { r.state = 'ended'; } else { r.state = 'lobby'; for (const p of r.players.values()) p.ready = false; pushLobby(r); } }); r.match.start(); } }, 1000);
}
function handle(c, m) {
  if (!m || typeof m.t !== 'string') return;
  const now = Date.now(); c.mc = (c.mc || 0) + 1; if (now - (c.mt || 0) > 1000) { c.mt = now; c.mc = 1; } if (c.mc > 240) return;
  const r = c.room, p = c.player;
  switch (m.t) {
    case 'create': { if (r) return; if (rooms.size >= C.MAX_ROOMS) return send(c, { t: 'err', m: 'Server is full' });
      const mode = ['solo', 'friends', 'custom'].includes(m.mode) ? m.mode : 'friends', nr = newRoom(mode), np = addPlayer(nr, c, m.name, m.char); bind(c, nr, np);
      send(c, { t: 'joined', pid: np.id, secret: np.secret, room: nr.id, code: nr.id }); pushLobby(nr); if (mode === 'solo') { np.ready = true; startMatch(nr); } return; }
    case 'quick': { if (r) return; const nm = Math.floor(now / 60000), cnt = (roomMake.get(c.ip + ':' + nm) || 0);
      let room = [...rooms.values()].find(x => x.public && x.state === 'lobby' && x.players.size < C.MAX_PUBLIC && waitLeft(x) > 3);
      if (!room) { if (cnt >= C.ROOMS_PER_IP_MIN || rooms.size >= C.MAX_ROOMS) return send(c, { t: 'err', m: 'Server busy, try again in a minute' }); roomMake.set(c.ip + ':' + nm, cnt + 1); room = newRoom('public'); room.autoAt = now + C.PUBLIC_WAIT * 1000; }
      const np = addPlayer(room, c, m.name, m.char); bind(c, room, np); send(c, { t: 'joined', pid: np.id, secret: np.secret, room: room.id, code: room.id }); if (room.players.size >= C.MAX_PUBLIC) room.autoAt = Math.min(room.autoAt, now + 3000); pushLobby(room); return; }
    case 'join': { if (r) return; const ip = c.ip, f = fails.get(ip) || { n: 0, t: now }; if (now - f.t > 60000) { f.n = 0; f.t = now; }
      if (f.n >= C.JOIN_FAILS_PER_MIN) return send(c, { t: 'err', m: 'Too many attempts. Wait a minute.' });
      const id = String(m.code || '').replace(/\D/g, ''), room = rooms.get(id);
      if (!room || room.public) { f.n++; fails.set(ip, f); return send(c, { t: 'err', m: 'Invalid room PIN' }); }
      if (room.locked) return send(c, { t: 'err', m: 'Room is locked' }); if (room.state !== 'lobby') return send(c, { t: 'err', m: 'Match already started' });
      if (room.players.size >= C.MAX_HUMANS) return send(c, { t: 'err', m: 'Room is full' });
      const np = addPlayer(room, c, m.name, m.char); bind(c, room, np); send(c, { t: 'joined', pid: np.id, secret: np.secret, room: room.id, code: room.id }); pushLobby(room); return; }
    case 'resume': { if (r) return; const room = rooms.get(String(m.room || '').toUpperCase()), pl = room && room.players.get(+m.pid);
      if (!pl || pl.secret !== m.secret) return send(c, { t: 'err', m: 'Session expired', fatal: 1 });
      if (pl.ws && pl.ws !== c && pl.ws.open) { pl.ws.room = null; pl.ws.close(4000); } bind(c, room, pl);
      send(c, { t: 'joined', pid: pl.id, secret: pl.secret, room: room.id, code: room.id, resumed: 1 }); pushLobby(room);
      if (room.match) room.match.humanBack(pl.id, c); return; }
  }
  if (!r || !p) return;
  const host = r.hostId === p.id;
  if (r.state === 'match' && r.match) { r.match.onMsg(p.id, m); if (m.t !== 'leave' && m.t !== 'chat') return; }
  switch (m.t) {
    case 'ready': if (r.state === 'lobby') { p.ready = !!m.v; pushLobby(r); } break;
    case 'squad': if (r.state === 'lobby' && !r.public) { const s = num(m.v, 0, r.cfg.squads - 1, 0); if ([...r.players.values()].filter(q => q.squad === s && q !== p).length < Math.min(C.MAX_SQUAD, r.cfg.squadSize)) { p.squad = s; pushLobby(r); } } break;
    case 'char': p.char = num(m.v, 0, 5, 0); pushLobby(r); break;
    case 'name': p.name = clean(m.v) || p.name; pushLobby(r); break;
    case 'cfg': if (!r.public && host && r.state === 'lobby' && r.cfg.mode !== 'solo') { const c2 = r.cfg; if (r.cfg.mode === 'custom' || true) { c2.squads = num(m.squads, 2, 8, c2.squads); c2.squadSize = num(m.squadSize, 1, 5, c2.squadSize); if (['easy', 'normal', 'hard'].includes(m.diff)) c2.diff = m.diff; }
      for (const q of r.players.values()) if (q.squad >= c2.squads) assignSquad(r, q); pushLobby(r); } break;
    case 'lock': if (!r.public && host) { r.locked = !!m.v; pushLobby(r); } break;
    case 'kick': if (!r.public && host && r.state === 'lobby') { const q = r.players.get(+m.id); if (q && q !== p) { send(q.ws, { t: 'kicked' }); if (q.ws) { q.ws.room = null; q.ws.player = null; } removePlayer(r, q); } } break;
    case 'start': if (r.public) break; if (!host) { send(c, { t: 'err', m: 'Only the host can start the match' }); break; } if (r.state === 'lobby') { const sq = new Set([...r.players.values()].map(q => q.squad)); if ([...r.players.values()].every(q => q.ready || q.id === r.hostId)) startMatch(r); else send(c, { t: 'err', m: 'Everyone must be ready' }); } break;
    case 'leave': { c.room = null; c.player = null; removePlayer(r, p); send(c, { t: 'left' }); break; }
  }
}
ws.attach(server, '/ws', c => {
  const n = (perIp.get(c.ip) || 0) + 1; if (n > C.MAX_CONN_PER_IP) { c.close(1013); return; } perIp.set(c.ip, n); conns.add(c); c.on('close', () => { conns.delete(c); const k = (perIp.get(c.ip) || 1) - 1; if (k <= 0) perIp.delete(c.ip); else perIp.set(c.ip, k); });
  send(c, { t: 'hello', online: conns.size, v: 1, lan: lanIPs(), port: server.address() ? server.address().port : C.PORT });
  c.on('message', s => { if (s.length > 8192) return; let m; try { m = JSON.parse(s); } catch (e) { return; } try { handle(c, m); } catch (e) { console.error('handler', e); } });
  c.on('close', () => { const r = c.room, p = c.player; if (!r || !p || p.ws !== c) return; p.on = false; p.left = Date.now();
    if (r.match) r.match.humanAway(p.id); pushLobby(r); });
});
setInterval(() => { for (const c of conns) if (!c.room) send(c, { t: 'stats', online: conns.size }); }, 10000);
setInterval(() => { const now = Date.now(); for (const r of rooms.values()) if (r.public && r.state === 'lobby') { if (![...r.players.values()].some(p => p.on)) continue; if (r.autoAt && now >= r.autoAt) { r.autoAt = 0; startMatch(r); } else pushLobby(r); } }, 1000);
setInterval(() => { const now = Date.now();
  for (const [id, r] of rooms) {
    for (const p of [...r.players.values()]) { if (p.ws && p.ws.open && !p.ws.alive) p.ws.close(1001); if (p.ws && p.ws.open) p.ws.ping(); if (!p.on && now - p.left > C.GRACE_MS && r.state !== 'match') removePlayer(r, p); }
    if (r.match && [...r.players.values()].every(p => !p.on) && now - r.idle > C.ROOM_IDLE_MS) { r.match.stop(); }
    if (r.public && r.state === 'lobby' && !r.players.size) { rooms.delete(id); continue; }
    if (![...r.players.values()].some(p => p.on)) { if (!r.emptySince) r.emptySince = now; if (now - r.emptySince > C.ROOM_IDLE_MS || !r.players.size && now - r.idle > 30000) { if (r.match) r.match.stop(); rooms.delete(id); } } else r.emptySince = 0;
  } for (const [ip, f] of fails) if (now - f.t > 60000) fails.delete(ip); }, 10000);
async function ensureThree() { const f = path.join(ROOT, 'public', 'vendor', 'three.min.js'); try { if (fs.existsSync(f) && fs.statSync(f).size > 100000) return console.log('  three.js: offline copy OK (' + f + ')'); } catch (e) {}
  for (const u of ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js']) { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) continue; const b = Buffer.from(await r.arrayBuffer()); if (b.length < 100000) continue; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return console.log('  three.js: downloaded and saved for OFFLINE use.'); } catch (e) {} }
  console.log('  three.js: INTERNET NAHI - ekda internet var server chalu kara mhanje offline copy save hoil.'); }
if (require.main === module) ensureThree();
if (require.main === module) server.listen(C.PORT, C.HOST, () => { console.log('\n  TAUR ARENA 3D is running!\n  This device : http://localhost:' + C.PORT); for (const ip of lanIPs()) console.log('  Friends (same Wi-Fi / hotspot) open: http://' + ip + ':' + C.PORT); console.log('\n  Keep this window open while playing.\n'); });
module.exports = { server, rooms };
