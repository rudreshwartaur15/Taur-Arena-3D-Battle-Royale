// Authoritative battle-royale simulation. Server owns: health/armor, damage, kills, ammo, loot, vehicles, grenades,
// bots, zone, plane/landing state. Human movement is client-reported but speed/bounds-validated (see README).
const TA = require('../shared/core.js'), C = require('./config'), { Brain } = require('./bots');
const { WEAPONS, VEH } = TA, r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
const ZONES = [{ wait: 60, shrink: 40, r: 125, dmg: 1.5 }, { wait: 45, shrink: 32, r: 85, dmg: 2.5 }, { wait: 40, shrink: 26, r: 52, dmg: 4 }, { wait: 35, shrink: 22, r: 28, dmg: 6 }, { wait: 30, shrink: 18, r: 12, dmg: 9 }, { wait: 25, shrink: 15, r: 2, dmg: 12 }];
const ZS = process.env.TA_FAST ? .1 : 1;
const BOTNAMES = ['Arjun', 'Rudra', 'Shiva', 'Veer', 'Kabir', 'Dhruv', 'Aarav', 'Neel', 'Ishaan', 'Zoya', 'Meera', 'Tara', 'Kavya', 'Riya', 'Vihaan', 'Yash', 'Omkar', 'Sahil', 'Nikhil', 'Pranav', 'Rohan', 'Anaya', 'Diya', 'Kian', 'Sumit', 'Tejas', 'Vedant', 'Shreya', 'Aditi', 'Ravi', 'Mohan', 'Sagar', 'Jai', 'Lakshya', 'Hriday', 'Parth'];
const FL = { crouch: 1, ads: 2, fire: 4, reload: 8, chute: 16, free: 32, down: 64, dead: 128, swim: 256, plane: 512, away: 1024 };

class Match {
  constructor(room, send, onEnd) { this.room = room; this.sendRaw = send; this.onEnd = onEnd; this.seed = (Math.random() * 2e9) | 0; this.world = TA.buildWorld(this.seed); this.rn = TA.rng(this.seed ^ 0x5bd1e995);
    this.actors = []; this.byId = new Map(); this.byPid = new Map(); this.loot = []; this.vehicles = []; this.grenades = []; this.phase = 'plane'; this.time = 0; this.tick_ = 0; this.nextId = 1; this.nextLoot = 1; this.events = []; this.squads = []; this.outOrder = 0; this.ended = false; this.iv = null; this.nextG = 1; this.zs = ZS; this.drops = []; this.nextDrop = 0; this.nextDropId = 1; }
  start() {
    const cfg = this.room.cfg, humans = [...this.room.players.values()];
    // plane path (random line across the map)
    const th = this.rn() * Math.PI * 2, L = 2 * (TA.W + 30), off = (this.rn() * 2 - 1) * 25, dx = Math.cos(th), dz = Math.sin(th);
    this.plane = { sx: -dx * L / 2 - dz * off, sz: -dz * L / 2 + dx * off, dx, dz, spd: L / C.PLANE_TIME, y: 85 };
    for (let s = 0; s < cfg.squads; s++) {
      const sq = { team: s, cmd: 'follow', cmdSeq: 0, out: 0, place: 0, kills: 0, members: [] }; this.squads.push(sq);
      const hs = humans.filter(h => h.squad === s).slice(0, C.MAX_SQUAD);
      for (const h of hs) { const a = this.mkActor(h.name, s, h.id, h.char); sq.members.push(a.id); }
      const names = BOTNAMES.slice().sort(() => this.rn() - .5);
      while (sq.members.length < cfg.squadSize) { const a = this.mkActor(names.pop() + (s === 0 ? '' : ''), s, 0, Math.floor(this.rn() * 6)); a.brain = new Brain(this, a, cfg.diff); sq.members.push(a.id); }
    }
    // loot
    for (const sp of this.world.spots) { const k = TA.pickWeighted(TA.LOOT_W[sp.t] || TA.LOOT_W[0], this.rn()); this.addLoot(k, sp.x, sp.y, sp.z); }
    // vehicles
    this.world.vehSpawns.forEach((v, i) => this.vehicles.push({ id: i + 1, type: v.type, x: v.x, y: TA.groundY(v.x, v.z), z: v.z, h: v.h, spd: 0, hp: VEH[v.type].hp, seats: [], inp: { th: 0, st: 0, br: 0 }, wreck: 0, pitch: 0, roll: 0, hit: {} }));
    // zone
    this.zone = { ph: -1, cx: 0, cz: 0, r: 190, from: { cx: 0, cz: 0, r: 190 }, to: { cx: 0, cz: 0, r: 190 }, stage: 'pre', t: 0, dmg: 0, tick: 0 };
    for (const a of this.actors) { a.x = this.plane.sx; a.z = this.plane.sz; a.y = this.plane.y; a.inPlane = 1; }
    for (const h of humans) this.sendStart(h.id, h.ws);
    this.iv = setInterval(() => { try { this.tick(1 / C.TICK); } catch (e) { console.error('tick error', e); } }, 1000 / C.TICK);
  }
  stop() { clearInterval(this.iv); this.iv = null; }
  mkActor(name, team, pid, char) {
    const a = { id: this.nextId++, name, team, pid, human: !!pid, char, x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, armor: 0, alive: 1, down: 0, dhp: 0, rev: 0, kills: 0, dmgDone: 0, slots: [{ k: 'pistol', mag: 12 }], cur: 0, res: { light: 24, heavy: 0, shell: 0 }, nades: 1, med: 0, sc: [0, 0, 0],
      band: 0, energy: 0, helmet: 0, boostT: 0, prone: 0, healKind: '', reloadT: 0, lastShot: -9, firedT: 0, flags: 0, crouch: 0, ads: 0, air: 0, fallV: 0, inPlane: 0, veh: -1, seat: -1, away: 0, healT: 0, dirty: 1, lastIn: Date.now(), reviving: 0, lastHurt: 0, lastAtt: 0, swim: 0, brain: null, place: 0 };
    this.actors.push(a); this.byId.set(a.id, a); if (pid) this.byPid.set(pid, a); return a;
  }
  addLoot(k, x, y, z, n) { const it = { id: this.nextLoot++, k, x: r2(x), y: r2(y), z: r2(z), on: 1, n: n || 0 }; this.loot.push(it); return it; }
  // ---------- messaging ----------
  humans() { return this.actors.filter(a => a.human); }
  conn(a) { const p = this.room.players.get(a.pid); return p && p.ws && p.ws.open && p.on ? p.ws : null; }
  toAll(o) { const s = JSON.stringify(o); for (const p of this.room.players.values()) if (p.ws && p.ws.open && p.on) p.ws.send(s); }
  toA(a, o) { const c = this.conn(a); if (c) c.send(JSON.stringify(o)); }
  ev(o) { this.events.push(o); }
  sendStart(pid, ws) {
    const a = this.byPid.get(pid); if (!a || !ws || !ws.open) return;
    ws.send(JSON.stringify({ t: 'start', seed: this.seed, you: a.id, cfg: this.room.cfg, plane: this.plane, planeT: C.PLANE_TIME, phase: this.phase, time: this.time,
      actors: this.actors.map(x => ({ id: x.id, n: x.name, tm: x.team, h: x.human ? 1 : 0, c: x.char })), loot: this.loot.map(l => [l.id, l.k, l.x, l.y, l.z, l.on, l.n]), vehs: this.vehicles.map(v => [v.id, v.type]), drops: this.drops.filter(d => !d.landed).map(d => [d.id, d.x, d.z, r1(this.time - d.t0), d.fall]) }));
    this.sendMe(a, true);
  }
  humanAway(pid) { const a = this.byPid.get(pid); if (!a) return; a.away = 1; if (a.alive && !a.brain) { a.brain = new Brain(this, a, this.room.cfg.diff); a.brain.fromHuman = 1; } }
  humanBack(pid, ws) { const a = this.byPid.get(pid); if (!a) return; a.away = 0; if (a.brain && a.brain.fromHuman) a.brain = null; this.sendStart(pid, ws); }
  humanLeft(pid) { const a = this.byPid.get(pid); if (!a) return; a.pid = 0; a.human = false; this.byPid.delete(pid); a.name += ' (bot)'; if (a.alive && !a.brain) a.brain = new Brain(this, a, this.room.cfg.diff); this.checkEnd(); }
  // ---------- incoming ----------
  onMsg(pid, m) {
    const a = this.byPid.get(pid); if (!a || this.ended) return;
    switch (m.t) {
      case 'in': return this.onIn(a, m);
      case 'veh': { if (a.veh < 0) return; const v = this.vehicles[a.veh - 1]; if (v && v.seats[0] === a.id) v.inp = { th: TA.cl(+m.th || 0, -1, 1), st: TA.cl(+m.st || 0, -1, 1), br: m.br ? 1 : 0 }; return; }
      case 'fire': { if (!a.alive || a.down || a.air || a.inPlane || a.veh >= 0) return; const o = m.o, d = m.d; if (!Array.isArray(o) || !Array.isArray(d) || !o.every(Number.isFinite) || !d.every(Number.isFinite)) return;
        if (Math.hypot(o[0] - a.x, o[1] - (a.y + 1.5), o[2] - a.z) > 3) return; const l = Math.hypot(...d) || 1; this.fire(a, o, [d[0] / l, d[1] / l, d[2] / l], !!m.ads); return; }
      case 'reload': return this.reload(a);
      case 'wpn': { const i = m.i | 0; if (i >= 0 && i < a.slots.length && i !== a.cur) { a.cur = i; a.reloadT = 0; a.dirty = 1; } return; }
      case 'nade': { if (!a.alive || a.down || a.air || a.inPlane || a.nades < 1 || a.veh >= 0 || !Array.isArray(m.v)) return; a.nades--; a.dirty = 1; let v = m.v.map(Number); if (!v.every(Number.isFinite)) return; const sp = Math.hypot(...v); if (sp > 24) v = v.map(c => c / sp * 24);
        this.grenades.push({ id: this.nextG++, x: a.x, y: a.y + 1.5, z: a.z, vx: v[0], vy: v[1], vz: v[2], t: 2.1, by: a.id }); return; }
      case 'pick': return this.pick(a, m.id | 0, true);
      case 'heal': { if (!a.alive || a.down || a.veh >= 0 || a.air) return; const dn = this.actors.find(t => t.team === a.team && t.down && t.alive && Math.hypot(t.x - a.x, t.z - a.z) < 3.8);
        if (dn && a.med > 0) { a.med--; dn.down = 0; dn.hp = 50; dn.rev = 0; dn.dirty = 1; a.dirty = 1; this.ev({ e: 'revived', id: dn.id, by: a.id }); return; }
        if (a.healT || a.hp >= 100) return; if (a.band > 0 && a.hp < 75 && (a.hp >= 55 || a.med < 1)) { a.healKind = 'band'; a.healT = 1.5; } else if (a.med > 0) { a.healKind = 'med'; a.healT = 2.2; } return; }
      case 'boost': if (a.alive && !a.down && a.energy > 0 && a.boostT <= 0) { a.energy--; a.boostT = 20; a.dirty = 1; } return;
      case 'use': return this.useVeh(a);
      case 'jump': if (a.inPlane) this.leavePlane(a); else if (a.air === 1) { a.air = 2; } return;
      case 'chute': if (a.air === 1) a.air = 2; return;
      case 'cmd': if (['follow', 'hold', 'attack', 'regroup'].includes(m.c) && a.alive) { const sq = this.squads[a.team]; sq.cmd = m.c; sq.cmdSeq++; sq.cmdBy = a.id; this.ev({ e: 'cmd', tm: a.team, c: m.c }); } return;
      case 'revive': a.reviving = m.on ? (m.id | 0) : 0; return;
      case 'down': return;
    }
  }
  onIn(a, m) {
    if (!a.alive || a.inPlane || a.veh >= 0 || a.down) return; const now = Date.now(), dt = Math.min(.6, Math.max(.02, (now - a.lastIn) / 1000)); a.lastIn = now;
    if (![m.x, m.y, m.z, m.yaw, m.pitch].every(Number.isFinite)) return;
    const air = a.air > 0, max = air ? 48 : 11, dxz = Math.hypot(m.x - a.x, m.z - a.z);
    if (dxz > max * dt + 1.6 || Math.abs(m.x) > (air ? TA.W + 70 : TA.W + 2) || Math.abs(m.z) > (air ? TA.W + 70 : TA.W + 2) || m.y > 100 || (!air && m.y - a.y > 9 * dt + 2.5)) { this.toA(a, { t: 'corr', x: a.x, y: a.y, z: a.z }); return; }
    a.x = m.x; a.y = m.y; a.z = m.z; a.yaw = m.yaw; a.pitch = TA.cl(m.pitch, -1.5, 1.5); a.crouch = m.c ? 1 : 0; a.prone = m.p ? 1 : 0; a.ads = m.a ? 1 : 0; a.swim = m.sw ? 1 : 0;
    const was = a.air; a.air = m.ar === 2 ? 2 : m.ar === 1 ? 1 : 0; if (was && !a.air) this.ev({ e: 'land', id: a.id, x: r2(a.x), z: r2(a.z) });
  }
  // ---------- plane / landing ----------
  planePos(t) { const p = this.plane; return [p.sx + p.dx * p.spd * t, p.sz + p.dz * p.spd * t]; }
  leavePlane(a) { const [px, pz] = this.planePos(this.time); a.inPlane = 0; a.air = 1; a.x = px; a.z = pz; a.y = this.plane.y; a.fallV = 30; a.dirty = 1; this.ev({ e: 'jump', id: a.id }); }
  // ---------- items ----------
  pick(a, id, human) {
    const it = this.loot[id - 1]; if (!it || !it.on || !a.alive || a.down || a.air || a.inPlane || a.veh >= 0) return false;
    if (Math.hypot(it.x - a.x, it.z - a.z) > 2.6 || Math.abs(it.y - a.y) > 2.6) return false;
    const k = it.k;
    if (WEAPONS[k]) {
      const have = a.slots.find(s => s.k === k);
      if (have) { const t = WEAPONS[k].ammo; a.res[t] += WEAPONS[k].mag; }
      else if (a.slots.length < 3) { a.slots.push({ k, mag: WEAPONS[k].mag }); if (!human || a.slots.length === 2 && a.slots[0].k === 'pistol') a.cur = a.slots.length - 1; }
      else if (human) { const old = a.slots[a.cur]; if (old.k !== 'pistol' || true) { this.addLoot(old.k, a.x, a.y, a.z); this.ev({ e: 'drop', it: [this.loot.length, old.k, r2(a.x), r2(a.y), r2(a.z), 1, 0] }); } a.slots[a.cur] = { k, mag: WEAPONS[k].mag }; }
      else return false;
      if (!human) this.autoEquip(a);
    } else if (k === 'ammo') { a.res.light += 24; a.res.heavy += 30; a.res.shell += 6; }
    else if (k === 'medkit') { if (a.med >= 5) return false; a.med++; }
    else if (k === 'armor') { if (a.armor >= 100) return false; a.armor = 100; }
    else if (k === 'grenade') { if (a.nades >= 6) return false; a.nades = Math.min(6, a.nades + 2); }
    else if (k === 'bandage') { if (a.band >= 10) return false; a.band = Math.min(10, a.band + 3); }
    else if (k === 'energy') { if (a.energy >= 5) return false; a.energy++; }
    else if (k === 'helmet') { if (a.helmet >= 3) return false; a.helmet = 3; }
    else if (k.startsWith('scope')) { const i = k === 'scope2' ? 0 : k === 'scope4' ? 1 : 2; if (a.sc[i]) return false; a.sc[i] = 1; }
    it.on = 0; a.dirty = 1; this.ev({ e: 'loot', i: it.id, by: a.id, k }); return true;
  }
  autoEquip(a) { const pr = { sniper: 3, ar: 5, smg: 3.5, shotgun: 3.2, pistol: 1 }; let b = a.cur, bs = -1; a.slots.forEach((s, i) => { const w = WEAPONS[s.k], sc = pr[s.k] + (s.mag > 0 || a.res[w.ammo] > 0 ? 10 : 0); if (sc > bs) { bs = sc; b = i; } }); if (b !== a.cur) { a.cur = b; a.reloadT = 0; } }
  weapon(a) { const s = a.slots[a.cur]; return s ? WEAPONS[s.k] : null; }
  reload(a) { const s = a.slots[a.cur]; if (!s || a.reloadT > 0 || !a.alive || a.down) return; const w = WEAPONS[s.k]; if (s.mag >= w.mag || a.res[w.ammo] <= 0) return; a.reloadT = w.reload; this.ev({ e: 'reload', id: a.id }); }
  sendMe(a, force) {
    if (!a.human || (!a.dirty && !force)) return; a.dirty = 0;
    this.toA(a, { t: 'me', hp: Math.ceil(a.hp), ar: Math.ceil(a.armor), w: a.slots.map(s => [s.k, s.mag]), cur: a.cur, res: [a.res.light, a.res.heavy, a.res.shell], ng: a.nades, med: a.med, sc: a.sc, heal: a.healT, down: a.down, dhp: Math.ceil(a.dhp), reload: a.reloadT, alive: a.alive, band: a.band, energy: a.energy, helmet: a.helmet, boost: Math.ceil(a.boostT) });
  }
  // ---------- combat ----------
  fire(a, o, d, ads) {
    const s = a.slots[a.cur]; if (!s || a.reloadT > 0) return false; const w = WEAPONS[s.k], now = this.time;
    if (now - a.lastShot < w.cd * .88) return false;
    if (s.mag <= 0) { this.reload(a); return false; }
    a.lastShot = now; a.firedT = .2; s.mag--; a.dirty = 1; const ends = [], hitsOut = [];
    for (let p = 0; p < w.pellets; p++) {
      const sp = w.spread * (ads ? .55 : 1) * (a.crouch ? .8 : 1) * (p === 0 && w.pellets === 1 ? .6 : 1);
      let dx = d[0] + (this.rn() * 2 - 1) * sp, dy = d[1] + (this.rn() * 2 - 1) * sp, dz = d[2] + (this.rn() * 2 - 1) * sp; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      let best = TA.rayWorld(this.world, o[0], o[1], o[2], dx, dy, dz, w.range), tgt = null, head = false, vt = null;
      for (const t of this.actors) { if (t === a || !t.alive || t.team === a.team || t.inPlane || t.air || t.veh >= 0) continue; const h = t.prone ? .8 : t.crouch ? 1.3 : 1.75;
        const r = TA.rayCyl(o[0], o[1], o[2], dx, dy, dz, t.x, t.y, t.z, h, .5, best); if (r && r.t < best) { best = r.t; tgt = t; head = r.hy > .84; vt = null; } }
      for (const v of this.vehicles) { if (v.wreck) continue; const r = TA.rayCyl(o[0], o[1], o[2], dx, dy, dz, v.x, v.y, v.z, 1.8, VEH[v.type].r * .8, best); if (r && r.t < best) { best = r.t; vt = v; tgt = null; } }
      ends.push([r1(o[0] + dx * best), r1(o[1] + dy * best), r1(o[2] + dz * best)]);
      const fall = best > w.range * .6 ? Math.max(.55, 1 - (best - w.range * .6) / (w.range * .8)) : 1;
      if (tgt) { let hm = 1; if (head) { if (tgt.helmet > 0) { tgt.helmet--; tgt.dirty = 1; hm = 1.25; } else hm = 2; } const dm = w.dmg * fall * hm; hitsOut.push({ t: tgt.id, d: Math.round(dm), h: head ? 1 : 0 }); this.hurt(tgt, dm, a, { head, w: s.k }); }
      else if (vt) { vt.hp -= w.dmg * fall * .8; this.vehDmg(vt, a); }
    }
    this.ev({ e: 'shot', id: a.id, w: w.idx, o: [r1(o[0]), r1(o[1]), r1(o[2])], p: ends.slice(0, 3), hit: hitsOut.length ? hitsOut.map(h => [h.t, h.d, h.h]) : 0 });
    if (s.mag <= 0) this.reload(a); return true;
  }
  hurt(t, amt, src, o) {
    o = o || {}; if (!t.alive || t.air || t.inPlane || amt <= 0) return; if (src && src !== t && src.team === t.team) return;
    if (src && src !== t) { src.dmgDone += amt; t.lastAtt = src.id; t.lastHurt = this.time; }
    t.dirty = 1; t.healT = 0;
    if (t.down) { t.dhp -= amt; if (t.dhp <= 0) this.die(t, src, o); return; }
    const ab = Math.min(t.armor, amt * .5); t.armor -= ab; t.hp -= amt - ab;
    this.ev({ e: 'hurt', id: t.id, by: src ? src.id : 0, d: Math.round(amt) });
    if (t.hp <= 0) { const mates = this.actors.some(x => x !== t && x.team === t.team && x.alive && !x.down);
      if (mates && !o.zoneFinal) { t.hp = 0; t.down = 1; t.dhp = 100; t.rev = 0; if (t.veh >= 0) this.exitVeh(t, true); this.ev({ e: 'down', id: t.id, by: src ? src.id : 0 }); } else this.die(t, src, o); }
  }
  die(t, src, o) {
    if (!t.alive) return; t.alive = 0; t.down = 0; t.hp = 0; t.dirty = 1; if (t.veh >= 0) this.exitVeh(t, true);
    const drops = []; for (const s of t.slots) if (s.k !== 'pistol') drops.push(s.k); if (t.med) drops.push('medkit'); if (t.nades) drops.push('grenade'); if (t.armor > 20) drops.push('armor'); if (t.res.light + t.res.heavy + t.res.shell > 20) drops.push('ammo');
    drops.forEach((k, i) => { const it = this.addLoot(k, t.x + Math.cos(i * 1.9) * .8, t.y, t.z + Math.sin(i * 1.9) * .8); this.ev({ e: 'drop', it: [it.id, it.k, it.x, it.y, it.z, 1, 0] }); });
    if (src && src !== t) { src.kills++; this.squads[src.team].kills++; src.dirty = 1; }
    this.ev({ e: 'kill', k: src ? src.id : 0, v: t.id, w: o && o.w || (o && o.z ? 'zone' : ''), h: o && o.head ? 1 : 0, z: o && o.z ? 1 : 0 });
    const sq = this.squads[t.team];
    if (!this.actors.some(x => x.team === t.team && x.alive)) { sq.out = 1; sq.place = this.squads.filter(q => !q.out).length + 1; this.ev({ e: 'sqout', tm: t.team, place: sq.place }); for (const m of this.actors) if (m.team === t.team) m.place = sq.place; }
    this.toA(t, { t: 'dead', by: src ? src.id : 0, place: sq.out ? sq.place : 0, squadOut: sq.out ? 1 : 0, kills: t.kills }); this.checkEnd();
  }
  boom(x, y, z, by, dmg, rad) {
    this.ev({ e: 'boom', x: r1(x), y: r1(y), z: r1(z), r: rad });
    for (const t of this.actors) { if (!t.alive || t.air || t.inPlane) continue; const d = Math.hypot(t.x - x, t.y + .9 - y, t.z - z); if (d > rad) continue;
      const dx = t.x - x, dz = t.z - z, dy = t.y + 1 - y, dl = Math.hypot(dx, dy, dz) || 1; if (d > .8 && TA.rayWorld(this.world, x, y + .3, z, dx / dl, dy / dl, dz / dl, dl) < dl - .6) continue;
      const src = this.byId.get(by); this.hurt(t, dmg * (1 - d / rad), src && src.id === t.id ? null : src, { w: 'grenade' }); }
    for (const v of this.vehicles) { if (v.wreck) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < rad + 2) { v.hp -= dmg * 1.6 * (1 - d / (rad + 2)); this.vehDmg(v, this.byId.get(by)); } }
  }
  // ---------- vehicles ----------
  vehDmg(v, src) { if (v.hp > 0 || v.wreck) return; v.wreck = 1; v.spd = 0; const occ = v.seats.slice(); this.boom(v.x, v.y + 1, v.z, src ? src.id : 0, 55, 7); for (const id of occ) { const a = this.byId.get(id); if (a && a.alive) { this.exitVeh(a, true); this.hurt(a, 70, src, { w: 'vehicle' }); } } v.seats = []; }
  useVeh(a) {
    if (!a.alive || a.down || a.air || a.inPlane) return;
    if (a.veh >= 0) return this.exitVeh(a, false);
    let best = null, bd = 5; for (const v of this.vehicles) { if (v.wreck) continue; const d = Math.hypot(v.x - a.x, v.z - a.z); if (d < bd && v.seats.length < VEH[v.type].seats) { bd = d; best = v; } }
    if (best) { const seat = [0, 1, 2, 3, 4, 5].find(i => i < VEH[best.type].seats && !best.seats[i] && !this.byId.get(best.seats[i])); best.seats[seat] = a.id; a.veh = best.id; a.seat = seat; a.reviving = 0; a.reloadT = 0; this.ev({ e: 'enter', id: a.id, v: best.id, s: seat }); }
  }
  exitVeh(a, force) {
    const v = this.vehicles[a.veh - 1]; if (v) { v.seats[a.seat] = 0; while (v.seats.length && !v.seats[v.seats.length - 1]) v.seats.pop(); if (a.seat === 0) v.inp = { th: 0, st: 0, br: 1 };
      const side = a.seat % 2 ? 1 : -1, ex = v.x + Math.cos(v.h) * 2.4 * side, ez = v.z - Math.sin(v.h) * 2.4 * side; if (!TA.blocked(this.world, ex, ez, v.y)) { a.x = ex; a.z = ez; } else { a.x = v.x; a.z = v.z + 2.4; } a.y = TA.floorY(this.world, a.x, a.z, v.y + 1); }
    this.ev({ e: 'exit', id: a.id, v: a.veh }); a.veh = -1; a.seat = -1; a.vy = 0; a.dirty = 1;
  }
  vcol(v, x, z) {
    const P = VEH[v.type], r = P.r * .75, pts = [[0, 0], [Math.sin(v.h) * r, Math.cos(v.h) * r], [-Math.sin(v.h) * r, -Math.cos(v.h) * r], [Math.cos(v.h) * r * .7, -Math.sin(v.h) * r * .7], [-Math.cos(v.h) * r * .7, Math.sin(v.h) * r * .7]];
    for (const p of pts) { const px = x + p[0], pz = z + p[1];
      if (Math.abs(px) > TA.W - 1.5 || Math.abs(pz) > TA.W - 1.5) return 1;
      let fy = TA.groundY(px, pz); for (const b of this.world.grid.get(this.world.key(Math.floor(px / 6), Math.floor(pz / 6))) || []) { if (px > b.x0 - .3 && px < b.x1 + .3 && pz > b.z0 - .3 && pz < b.z1 + .3) { if (b.y1 <= .7 && b.y0 < .6) { if (b.y1 > fy) fy = b.y1; } else if (b.y0 < 2.2 && b.y1 > .7) return 1; } }
      if (fy < -.55) return 1; } return 0;
  }
  stepVeh(v, dt) {
    if (v.wreck) { v.spd *= .9; return; } const P = VEH[v.type], drv = this.byId.get(v.seats[0]), i = drv && drv.alive && !drv.down ? v.inp : { th: 0, st: 0, br: 1 };
    if (i.th > 0) v.spd += (v.spd < 0 ? P.acc * 2.2 : P.acc * (1 - Math.max(0, v.spd) / (P.max * 1.05))) * i.th * dt; else if (i.th < 0) v.spd += (v.spd > 0 ? P.acc * 2.4 : P.acc * .6) * i.th * dt;
    if (i.br) v.spd -= Math.sign(v.spd) * Math.min(Math.abs(v.spd), 28 * dt); if (!i.th) v.spd -= Math.sign(v.spd) * Math.min(Math.abs(v.spd), 4 * dt);
    v.spd = TA.cl(v.spd, -P.max * .35, P.max); v.h -= i.st * P.turn * dt * TA.cl(v.spd / 5, -1, 1) * (1 - Math.abs(v.spd) / (P.max * 2.2));
    const nx = v.x + Math.sin(v.h) * v.spd * dt, nz = v.z + Math.cos(v.h) * v.spd * dt;
    if (!this.vcol(v, nx, nz)) { v.x = nx; v.z = nz; } else if (!this.vcol(v, nx, v.z)) { v.x = nx; v.spd *= .6; } else if (!this.vcol(v, v.x, nz)) { v.z = nz; v.spd *= .6; } else { const imp = Math.abs(v.spd); if (imp > 6) { v.hp -= imp * 1.6; this.vehDmg(v, null); for (const id of v.seats) { const a = this.byId.get(id); if (a && imp > 14) this.hurt(a, imp * .6, null, { w: 'crash' }); } } v.spd *= -.25; }
    let fy = TA.groundY(v.x, v.z); for (const b of this.world.grid.get(this.world.key(Math.floor(v.x / 6), Math.floor(v.z / 6))) || []) if (b.k === 'bridge' && v.x > b.x0 && v.x < b.x1 && v.z > b.z0 && v.z < b.z1) fy = Math.max(fy, b.y1);
    v.y += (fy - v.y) * Math.min(1, dt * 12); v.pitch = (fy - v.y) * .2;
    if (Math.abs(v.spd) > 7) for (const t of this.actors) { if (!t.alive || t.veh >= 0 || t.air || t.inPlane || (drv && t.team === drv.team)) continue; if (Math.hypot(t.x - v.x - Math.sin(v.h) * 1.8, t.z - v.z - Math.cos(v.h) * 1.8) < 1.5 && Math.abs(t.y - v.y) < 2 && this.time - (v.hit[t.id] || -9) > .6) { v.hit[t.id] = this.time; this.hurt(t, Math.abs(v.spd) * 3.2, drv || null, { w: 'vehicle' }); } }
    for (let s = 0; s < v.seats.length; s++) { const a = this.byId.get(v.seats[s]); if (a) { a.x = v.x; a.y = v.y; a.z = v.z; } }
  }
  // ---------- zone ----------
  stepZone(dt) {
    const z = this.zone; if (this.phase !== 'battle') return;
    if (z.stage === 'pre') { z.ph = 0; this.zoneNext(); }
    z.t -= dt;
    if (z.stage === 'wait') { if (z.t <= 0) { z.stage = 'shrink'; z.t = ZONES[z.ph].shrink * this.zs; z.from = { cx: z.cx, cz: z.cz, r: z.r }; this.ev({ e: 'zone', ph: z.ph, st: 'shrink' }); } }
    else if (z.stage === 'shrink') { const k = 1 - Math.max(0, z.t) / (ZONES[z.ph].shrink * this.zs); z.cx = z.from.cx + (z.to.cx - z.from.cx) * k; z.cz = z.from.cz + (z.to.cz - z.from.cz) * k; z.r = z.from.r + (z.to.r - z.from.r) * k;
      if (z.t <= 0) { z.cx = z.to.cx; z.cz = z.to.cz; z.r = z.to.r; if (z.ph + 1 < ZONES.length) { z.ph++; this.zoneNext(); } else { z.stage = 'final'; z.t = 1e9; } } }
    z.dmg = ZONES[Math.min(z.ph, ZONES.length - 1)].dmg; z.tick += dt;
    if (z.tick >= 1) { z.tick = 0; for (const a of this.actors) { if (!a.alive || a.air || a.inPlane) continue; if (Math.hypot(a.x - z.cx, a.z - z.cz) > z.r) this.hurt(a, z.dmg, null, { z: 1, w: 'zone' }); } }
  }
  zoneNext() { const z = this.zone, S = ZONES[z.ph], pr = z.r, mx = Math.max(0, pr - S.r) * .8, ang = this.rn() * 6.28, d = this.rn() * mx;
    z.to = { cx: TA.cl(z.cx + Math.cos(ang) * d, -TA.W + S.r, TA.W - S.r), cz: TA.cl(z.cz + Math.sin(ang) * d, -TA.W + S.r, TA.W - S.r), r: S.r }; z.stage = 'wait'; z.t = S.wait * this.zs; this.ev({ e: 'zone', ph: z.ph, st: 'wait' }); }
  // ---------- main tick ----------
  tick(dt) {
    if (this.ended) return; this.tick_++; this.time += dt;
    if (this.phase === 'plane') {
      const [px, pz] = this.planePos(this.time);
      for (const a of this.actors) if (a.inPlane) { a.x = px; a.z = pz; a.y = this.plane.y; if (this.time >= C.PLANE_TIME - .3 || (a.brain && this.time > a.brain.jumpAt)) this.leavePlane(a); }
      if (this.time >= C.PLANE_TIME) { this.phase = 'battle'; this.ev({ e: 'phase', p: 'battle' }); }
    }
    this.stepZone(dt);
    for (const a of this.actors) {
      if (!a.alive) continue;
      if (a.brain && !a.inPlane) a.brain.update(dt);
      if (a.air && a.brain) { /* bot air physics done by brain via stepActor */ }
      if (a.air && a.human && !a.away) { /* client driven; auto-open chute below 40m handled client side, server enforces */ }
      if (a.firedT > 0) a.firedT -= dt; if (a.reloadT > 0) { a.reloadT -= dt; if (a.reloadT <= 0) { a.reloadT = 0; const s = a.slots[a.cur]; if (s) { const w = WEAPONS[s.k], n = Math.min(w.mag - s.mag, a.res[w.ammo]); s.mag += n; a.res[w.ammo] -= n; a.dirty = 1; } } }
      if (a.healT > 0) { a.healT -= dt; if (a.healT <= 0) { a.healT = 0; if (a.alive && !a.down) { if (a.healKind === 'band') { if (a.band > 0) { a.band--; a.hp = Math.min(Math.max(a.hp, 75), a.hp + 15); } } else if (a.med > 0) { a.med--; a.hp = Math.min(100, a.hp + 55); } a.healKind = ''; a.dirty = 1; } } }
      if (a.boostT > 0) { a.boostT -= dt; if (a.hp < 100 && !a.down) a.hp = Math.min(100, a.hp + 1.5 * dt); if (this.tick_ % 15 === 0) a.dirty = 1; }
      if (a.down) { a.dhp -= 2 * dt; a.dirty = 1; if (a.dhp <= 0) this.die(a, this.byId.get(a.lastAtt) && this.time - a.lastHurt < 12 ? this.byId.get(a.lastAtt) : null, { w: 'bleed' }); }
    }
    // revive
    for (const a of this.actors) { if (!a.alive || a.down || !a.reviving) { if (a.reviving && (a.down || !a.alive)) a.reviving = 0; continue; }
      const t = this.byId.get(a.reviving); if (!t || !t.alive || !t.down || t.team !== a.team || Math.hypot(t.x - a.x, t.z - a.z) > 4 || a.veh >= 0) { a.reviving = 0; continue; }
      t.rev += dt / 4; if (t.rev >= 1) { t.down = 0; t.hp = 45; t.rev = 0; t.dirty = 1; a.reviving = 0; this.ev({ e: 'revived', id: t.id, by: a.id }); } }
    if (this.phase === 'battle') { if (!this.nextDrop) this.nextDrop = this.time + 45 * this.zs + 5; if (this.time >= this.nextDrop && this.drops.length < 5 && this.zone.r > 20) { const z = this.zone, ang = this.rn() * 6.28, d = this.rn() * z.r * .6, dx = TA.cl(z.cx + Math.cos(ang) * d, -TA.W + 10, TA.W - 10), dz = TA.cl(z.cz + Math.sin(ang) * d, -TA.W + 10, TA.W - 10), D = { id: this.nextDropId++, x: r1(dx), z: r1(dz), t0: this.time, fall: 20, landed: 0 }; this.drops.push(D); this.ev({ e: 'airdrop', id: D.id, x: D.x, z: D.z, fall: D.fall }); this.nextDrop = this.time + 70 * this.zs + 10; } }
    for (const D of this.drops) if (!D.landed && this.time - D.t0 >= D.fall) { D.landed = 1; const gy = TA.groundY(D.x, D.z), pool = ['sniper', 'ar', 'armor', 'helmet', 'scope8', 'medkit', 'energy', 'smg', 'shotgun', 'grenade', 'scope4']; this.ev({ e: 'adland', id: D.id });
      for (let i = 0; i < 6; i++) { const k = i === 0 ? (this.rn() < .5 ? 'sniper' : 'ar') : pool[Math.floor(this.rn() * pool.length)], it = this.addLoot(k, D.x + Math.cos(i * 1.05) * 1.6, gy, D.z + Math.sin(i * 1.05) * 1.6); this.ev({ e: 'drop', it: [it.id, it.k, it.x, it.y, it.z, 1, 0] }); } }
    for (const v of this.vehicles) this.stepVeh(v, dt);
    // grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) { const g = this.grenades[i]; g.vy -= 18 * dt; g.t -= dt;
      const nx = g.x + g.vx * dt, nz = g.z + g.vz * dt; if (TA.blocked(this.world, nx, g.z, g.y - 1.2)) g.vx *= -.4; else g.x = nx; if (TA.blocked(this.world, g.x, nz, g.y - 1.2)) g.vz *= -.4; else g.z = nz;
      g.y += g.vy * dt; const f = TA.floorY(this.world, g.x, g.z, g.y) + .2; if (g.y < f) { g.y = f; g.vy *= -.3; g.vx *= .6; g.vz *= .6; }
      if (g.t <= 0) { this.grenades.splice(i, 1); this.boom(g.x, g.y, g.z, g.by, 95, 8); } }
    // vehicles near respawn etc. skipped. send private state
    for (const a of this.actors) if (a.human) { if (a.dirty && this.tick_ % 3 === 0 || a.down && this.tick_ % 6 === 0) this.sendMe(a); }
    if (this.tick_ % C.SNAP_EVERY === 0) this.snapshot();
    // all humans dead -> end quickly
    if (this.phase === 'battle' && this.tick_ % 30 === 0) this.checkEnd();
  }
  flagsOf(a) { let f = 0; if (a.crouch) f |= 1; if (a.ads) f |= 2; if (a.firedT > 0) f |= 4; if (a.reloadT > 0) f |= 8; if (a.air === 2) f |= 16; if (a.air === 1) f |= 32; if (a.down) f |= 64; if (!a.alive) f |= 128; if (a.swim) f |= 256; if (a.inPlane) f |= 512; if (a.prone) f |= 2048; if (a.away) f |= 1024; return f; }
  snapshot() {
    const z = this.zone, s = { t: 's', k: this.tick_, T: r1(this.time), ph: this.phase, a: this.actors.map(a => [a.id, r2(a.x), r2(a.y), r2(a.z), r2(a.yaw), r2(a.pitch), Math.ceil(a.hp), Math.ceil(a.armor), a.slots[a.cur] ? WEAPONS[a.slots[a.cur].k].idx + 1 : 0, this.flagsOf(a), a.veh, a.seat, a.kills, a.down ? Math.ceil(a.dhp) : 0, r2(a.rev)]),
      v: this.vehicles.map(v => [v.id, r2(v.x), r2(v.y), r2(v.z), r2(v.h), r2(v.pitch), Math.max(0, Math.ceil(v.hp)), r1(v.spd), v.wreck]), g: this.grenades.map(g => [g.id, r1(g.x), r1(g.y), r1(g.z)]),
      z: [r1(z.cx), r1(z.cz), r1(z.r), r1(z.to.cx), r1(z.to.cz), r1(z.to.r), z.ph, z.stage, Math.max(0, Math.ceil(Math.min(z.t, 9999))), z.dmg], al: this.actors.filter(x => x.alive).length, sq: this.squads.filter(q => !q.out).length };
    if (this.events.length) { s.e = this.events; this.events = []; }
    this.toAll(s);
  }
  // ---------- end ----------
  checkEnd() {
    if (this.ended) return; const alive = this.squads.filter(q => this.actors.some(a => a.team === q.team && a.alive));
    const humansAlive = this.actors.some(a => a.human && a.alive);
    if (alive.length <= 1 || (!humansAlive && !this.botOnly && this.phase === 'battle')) this.finish(alive.length === 1 ? alive[0].team : -1);
  }
  finish(win) {
    this.ended = true; if (win >= 0) { const sq = this.squads[win]; sq.place = 1; for (const a of this.actors) if (a.team === win) a.place = 1; }
    for (const q of this.squads) if (!q.place) q.place = this.squads.filter(x => !x.out).length || 2;
    const res = { t: 'end', win, squads: this.squads.map(q => ({ tm: q.team, place: q.place, kills: q.kills })), players: this.actors.map(a => ({ id: a.id, n: a.name, tm: a.team, k: a.kills, d: Math.round(a.dmgDone), h: a.human ? 1 : 0, alive: a.alive ? 1 : 0 })) };
    this.toAll({ t: 's', k: this.tick_, a: [], v: [], g: [], z: [0, 0, 0, 0, 0, 0, 0, '', 0, 0], e: this.events }); this.events = []; this.toAll(res);
    setTimeout(() => { this.stop(); this.onEnd(); }, 9000);
  }
}
module.exports = { Match, FL, ZONES };
