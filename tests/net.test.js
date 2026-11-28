// Real network test: starts the HTTP+WebSocket server on a random port and drives it with independent WebSocket clients.
process.env.TA_FAST = '1'; process.env.PORT = '0';
const { server } = require('../server/index.js'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client(port) { return new Promise((res, rej) => { const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws'), c = { ws, got: [], last: {} }; ws.onmessage = e => { const m = JSON.parse(e.data); c.got.push(m); c.last[m.t] = m; };
  ws.onopen = () => res(c); ws.onerror = rej; c.send = o => ws.send(JSON.stringify(o)); c.wait = async (t, ms = 4000, f) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const m = c.got.find(x => x.t === t && (!f || f(x))); if (m) return m; await sleep(20); } return null; }; c.clear = () => { c.got = []; c.last = {}; }; }); }
server.listen(0, '127.0.0.1', async () => { const port = server.address().port;
  try {
    // static + health
    const h = await (await fetch(`http://127.0.0.1:${port}/healthz`)).json(); ok(h.ok, 'healthz endpoint');
    const idx = await fetch(`http://127.0.0.1:${port}/`); ok(idx.status === 200 && (await idx.text()).includes('TAUR ARENA'), 'serves game page'); ok((await fetch(`http://127.0.0.1:${port}/shared/core.js`)).status === 200, 'serves shared/core.js'); ok((await fetch(`http://127.0.0.1:${port}/../server/index.js`)).status !== 200, 'path traversal blocked');
    // host creates private room
    const A = await client(port); A.send({ t: 'create', mode: 'friends', name: 'HostA', char: 1 }); const j = await A.wait('joined'); ok(j && j.code && /^\d{6}$/.test(j.code), 'private room created, code ' + (j && j.code));
    // unauthorized joins
    const X = await client(port); const wrong = j.room.slice(0, 5) + ((+j.room[5] + 1) % 10); X.send({ t: 'join', code: wrong, name: 'Hacker' }); ok((await X.wait('err')) !== null, 'join with wrong PIN rejected'); X.send({ t: 'join', code: '000000', name: 'Hacker' }); ok((await X.wait('err', 1500, m => /Invalid/.test(m.m))) !== null, 'join with unknown room rejected');
    // friend joins with invitation code
    const B = await client(port); B.send({ t: 'join', code: j.code, name: 'FriendB', char: 3 }); const jb = await B.wait('joined'); ok(jb && jb.room === j.room, 'second browser joins via invitation code');
    const lb = await A.wait('lobby', 2000, l => l.players.length === 2); ok(lb && lb.players.length === 2 && lb.players.every(p => p.squad === 0) && lb.host === j.pid, 'lobby shows 2 players in squad 0, creator is host');
    B.send({ t: 'start' }); ok((await B.wait('err', 1500)) !== null, 'non-host cannot start match'); A.send({ t: 'start' }); ok((await A.wait('err', 1500, m => /ready/.test(m.m))) !== null, 'host start blocked until friends are ready');
    B.send({ t: 'ready', v: true }); await sleep(100); A.clear(); B.clear(); A.send({ t: 'start' });
    const sa = await A.wait('start', 8000), sb = await B.wait('start', 8000); ok(sa && sb && sa.seed === sb.seed, 'both browsers receive the same match start (seed ' + (sa && sa.seed) + ')');
    const t0 = sa.actors.filter(a => a.tm === 0); ok(t0.filter(a => a.h).length === 2 && t0.length === 5, `my squad: 2 humans + ${t0.length - 2} friendly bots (squad size 5)`); ok(sa.you !== sb.you, 'each player controls a different actor');
    // movement sync: A reports position; B must see it in snapshots (after plane phase when A jumps)
    A.send({ t: 'jump' }); let pa = null; for (let i = 0; i < 100 && !(pa && (pa[9] & 32)); i++) { await sleep(30); const sn = A.got.filter(m => m.t === 's').pop(); pa = sn && sn.a.find(x => x[0] === sa.you); } const tx = pa[1] + 1.3, tz = pa[3] + .6; A.send({ t: 'in', x: tx, y: pa[2] - 1, z: tz, yaw: 1, pitch: 0, ar: 1 });
    const seen = await (async () => { const t1 = Date.now(); while (Date.now() - t1 < 3000) { const s = B.got.filter(m => m.t === 's').pop(); if (s) { const a = s.a.find(x => x[0] === sa.you); if (a && Math.abs(a[1] - tx) < .1 && Math.abs(a[3] - tz) < .1) return a; } await sleep(50); } return null; })();
    ok(seen, 'player A position synchronized to player B via server snapshots'); ok(B.got.some(m => m.t === 's' && m.e && m.e.some(e => e.e === 'jump' && e.id === sa.you)), 'jump event broadcast to B');
    A.send({ t: 'in', x: 300, y: 70, z: 5, yaw: 0, pitch: 0, ar: 1 }); ok((await A.wait('corr', 2000)) !== null, 'server rejects teleport/speed hack (correction sent)');
    // zone + phases come through
    ok(B.got.some(m => m.t === 's' && m.z && m.z.length === 10), 'zone data in snapshots'); await sleep(6500); ok(B.got.some(m => m.t === 's' && m.ph === 'battle'), 'match reaches battle phase on all clients');
    // reconnect B
    B.ws.close(); await sleep(300); const B2 = await client(port); B2.send({ t: 'resume', room: j.room, pid: jb.pid, secret: jb.secret }); const rj = await B2.wait('joined'); const rs = await B2.wait('start', 3000); ok(rj && rj.resumed && rs && rs.you === sb.you, 'reconnect: dropped player resumes same actor with full state');
    const bad = await client(port); bad.send({ t: 'resume', room: j.room, pid: jb.pid, secret: 'deadbeef' }); ok((await bad.wait('err')) !== null, 'resume with wrong secret rejected');
    // leave
    B2.send({ t: 'leave' }); ok((await B2.wait('left', 2000)) !== null, 'leave room acknowledged');
    // public quick match: two strangers land in the same room, match auto-starts without a host
    const Q1 = await client(port), Q2 = await client(port); Q1.send({ t: 'quick', name: 'Rand1' }); const q1 = await Q1.wait('joined'); Q2.send({ t: 'quick', name: 'Rand2' }); const q2 = await Q2.wait('joined');
    ok(q1 && q2 && q1.room === q2.room, 'quick match: two random players are placed in the same public room'); const lq = await Q1.wait('lobby', 2000, l => l.public && l.players.length === 2); ok(lq && lq.cfg.mode === 'public', 'public lobby shows both players + wait timer');
    const qs1 = await Q1.wait('start', 12000), qs2 = await Q2.wait('start', 12000); ok(qs1 && qs2 && qs1.seed === qs2.seed, 'public match auto-starts after the wait timer (no host needed)');
    const P = await client(port); P.send({ t: 'join', code: q1.room, name: 'Sneaky' }); ok((await P.wait('err', 1500)) !== null, 'cannot join a public room by PIN');
    // solo
    const S = await client(port); S.send({ t: 'create', mode: 'solo', name: 'Solo' }); const ss = await S.wait('start', 8000); ok(ss && ss.actors.filter(a => a.tm === 0).length === 4 && ss.actors.length === 16, 'solo via server: me + 3 friendly bots vs 12 enemy bots');
    // snapshot size / rate
    const snaps = S.got.filter(m => m.t === 's').length; await sleep(1000); const snaps2 = S.got.filter(m => m.t === 's').length; ok(snaps2 - snaps >= 10 && snaps2 - snaps <= 20, `snapshot rate ${snaps2 - snaps} Hz`); const sz = JSON.stringify(S.got.filter(m => m.t === 's').pop()).length; ok(sz < 3500, `snapshot size ${sz} bytes for 16 actors`);
  } catch (e) { console.error(e); fails++; }
  console.log(fails ? `${fails} FAILED` : 'ALL NETWORK TESTS PASSED'); process.exit(fails ? 1 : 0); });
