// Bot brain: squad AI (follow/hold/attack/regroup), landing, looting, zone-following, cover, revive, combat with difficulty levels.
const TA = require('../shared/core.js'), { WEAPONS } = TA;
const DIFF = { easy: { view: 38, aim: .075, react: .9, spd: 5.2, burst: .55 }, normal: { view: 58, aim: .04, react: .55, spd: 6.0, burst: .75 }, hard: { view: 85, aim: .018, react: .28, spd: 6.8, burst: .92 } };
const PREF = { pistol: 12, smg: 15, ar: 26, shotgun: 7, sniper: 55 };
const rr = (m, a, b) => a + m.rn() * (b - a);
class Brain {
  constructor(m, a, diff) { this.m = m; this.a = a; this.D = DIFF[diff] || DIFF.normal; this.path = []; this.tgt = null; this.seen = -9; this.think = rr(m, 0, .3); this.strafe = 1; this.strafeT = 0; this.stuckT = 0; this.lx = a.x; this.lz = a.z; this.avoid = 0; this.avoidT = 0;
    this.coverP = null; this.coverT = 0; this.reactT = 0; this.cmdSeq = -1; this.hold = null; this.lootId = 0; this.wp = null; this.burstT = 0; this.jumpAt = rr(m, 2, 20); this.landing = null; this.mode = ''; this.chuteT = 0; this.lastCmd = 'follow'; }
  sq() { return this.m.squads[this.a.team]; }
  leader() { const m = this.m, a = this.a; let l = m.actors.find(x => x.team === a.team && x.human && x.alive && !x.away && !x.down); if (!l) l = m.actors.find(x => x.team === a.team && x.alive && !x.down && x.id !== a.id && !(x.brain && x.brain.fromHuman)); return l && l !== a ? l : null; }
  update(dt) {
    const m = this.m, a = this.a, w = m.world; if (!a.alive) return;
    if (a.veh >= 0) { a.veh = -1; }
    // ---------- parachute ----------
    if (a.air) {
      if (!this.landing) { const l = this.leader(), hs = w.houses[Math.floor(m.rn() * w.houses.length)]; const base = l && l.brain && l.brain.landing ? l.brain.landing : [hs.door[0], hs.door[1]]; this.landing = [base[0] + rr(m, -6, 6), base[1] + rr(m, -6, 6)]; }
      if (a.air === 1 && a.y < 55) a.air = 2; a.fallV = a.air === 2 ? 7 : 30; const dx = this.landing[0] - a.x, dz = this.landing[1] - a.z, l = Math.hypot(dx, dz) || 1, sp = Math.min(l, a.air === 2 ? 14 : 20);
      TA.stepActor(w, a, dx / l * sp, dz / l * sp, dt, false, false); a.yaw = Math.atan2(-dx, -dz); if (a.landed) { a.air = 0; m.ev({ e: 'land', id: a.id, x: a.x, z: a.z }); } return; }
    if (a.down) return; if (this.landedAt == null) this.landedAt = m.time;
    this.think -= dt; if (this.coverT > 0) this.coverT -= dt; if (this.avoidT > 0) this.avoidT -= dt; this.strafeT -= dt; this.burstT -= dt;
    if (this.think <= 0) { this.think = .22 + m.rn() * .1; this.decide(); }
    this.act(dt);
  }
  // ---- perception / decisions ----
  decide() {
    const m = this.m, a = this.a, w = m.world, ex = a.x, ey = a.y + 1.55, ez = a.z; let best = null, bd = 1e9; const calm = m.time - this.landedAt < 10 && m.time - a.lastHurt > 3;
    for (const t of m.actors) { if (calm || !t.alive || t.team === a.team || t.air || t.inPlane) continue; const d = Math.hypot(t.x - a.x, t.z - a.z); const aware = a.lastAtt === t.id && m.time - a.lastHurt < 4;
      if (d > (aware ? 95 : this.D.view) || d >= bd) continue; const dy = t.y + 1.1 - ey, dl = Math.hypot(t.x - ex, dy, t.z - ez); if (TA.rayWorld(w, ex, ey, ez, (t.x - ex) / dl, dy / dl, (t.z - ez) / dl, dl) >= dl - .4) { best = t; bd = d; } }
    if (best) { if (!this.tgt || this.tgt.id !== best.id) this.reactT = this.D.react * (.6 + m.rn() * .8); this.tgt = best; this.seen = m.time; }
    else if (this.tgt && (m.time - this.seen > 4 || !this.tgt.alive)) this.tgt = null;
    m.autoEquip(a); const s = a.slots[a.cur]; if (s && s.mag <= 0 && a.res[WEAPONS[s.k].ammo] <= 0) m.autoEquip(a);
    if (a.hp < 45 && a.med > 0 && !this.tgt && !a.healT) a.healT = 2.2;
    if (a.hp < 50 && this.tgt && this.coverT <= 0 && bd < 70) this.pickCover();
    if (!this.tgt) this.strategic();
  }
  pickCover() {
    const m = this.m, a = this.a, t = this.tgt, w = m.world; this.coverT = 1.2; let best = null, bd = 1e9; const seen = new Set();
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const b of w.grid.get(w.key(Math.floor(a.x / 6) + i, Math.floor(a.z / 6) + j)) || []) { if (seen.has(b)) continue; seen.add(b); if (b.y0 > 1 || b.y1 - b.y0 < 1.2 || b.k === 'bw' || b.k === 'rail') continue;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2, dx = cx - t.x, dz = cz - t.z, dl = Math.hypot(dx, dz) || 1, px = cx + dx / dl * (Math.max(hx, hz) + .9), pz = cz + dz / dl * (Math.max(hx, hz) + .9);
      const d = Math.hypot(px - a.x, pz - a.z); if (d > 18 || d >= bd || TA.blocked(w, px, pz, a.y)) continue; const ey = t.y + 1.5, dy = a.y + 1.1 - ey, dd = Math.hypot(px - t.x, dy, pz - t.z); if (TA.rayWorld(w, t.x, ey, t.z, (px - t.x) / dd, dy / dd, (pz - t.z) / dd, dd) < dd - .3) { best = [px, pz]; bd = d; } }
    this.coverP = best;
  }
  strategic() {
    const m = this.m, a = this.a, z = m.zone, sq = this.sq(), l = this.leader(); this.mode = ''; this.tight = 2.5;
    if (sq.cmdSeq !== this.cmdSeq) { this.cmdSeq = sq.cmdSeq; this.hold = [a.x, a.z]; this.path = []; }
    // revive downed mate
    const dn = m.actors.find(x => x.team === a.team && x.down && x.alive && Math.hypot(x.x - a.x, x.z - a.z) < 35);
    if (dn) { this.mode = 'revive'; this.goal = [dn.x, dn.z]; a.reviving = Math.hypot(dn.x - a.x, dn.z - a.z) < 2.2 ? dn.id : 0; return; } a.reviving = 0;
    // zone
    if (m.phase === 'battle' && z.ph >= 0) { const nx = z.stage === 'shrink' ? z.to : z; const tr = z.stage === 'shrink' ? z.to.r : z.r, d = Math.hypot(a.x - (nx.cx), a.z - (nx.cz)); if (d > tr - 7 || Math.hypot(a.x - z.cx, a.z - z.cz) > z.r - 4) { this.mode = 'zone'; this.goal = [nx.cx + rr(m, -4, 4), nx.cz + rr(m, -4, 4)]; return; } }
    const human = m.actors.some(x => x.team === a.team && x.human && !x.away);
    if (human && l) { // friendly bot under player command
      const cmd = sq.cmd; this.mode = cmd;
      if (cmd === 'hold') { this.goal = this.hold; return; }
      if (cmd === 'regroup') { this.goal = [l.x, l.z]; this.tight = 2.2; return; }
      if (cmd === 'attack') { let e = null, ed = 1e9; for (const t of m.actors) if (t.alive && t.team !== a.team && !t.air && !t.inPlane) { const d = Math.hypot(t.x - a.x, t.z - a.z); if (d < ed) { ed = d; e = t; } } if (e) { this.goal = [e.x, e.z]; this.tight = 0; return; } }
      const sib = m.squads[a.team].members.filter(id => m.byId.get(id).brain).indexOf(a.id), ang = sib * 1.7 + 1, rad = 3.5; this.goal = [l.x + Math.cos(ang) * rad, l.z + Math.sin(ang) * rad]; this.tight = 2; if (this.lootNear(l, 22)) return; return; }
    // enemy / leaderless: loot then patrol as squad
    const need = a.slots.length < 2 || a.res.heavy + a.res.light + a.res.shell < 30 || !a.armor && m.rn() < .5; if (this.lootId) { const it = m.loot[this.lootId - 1]; if (!it || !it.on) this.lootId = 0; }
    if (!this.lootId && (need || m.rn() < .15)) this.findLoot(l && l !== a ? l : null);
    if (this.lootId) { const it = m.loot[this.lootId - 1]; this.mode = 'loot'; this.goal = [it.x, it.z]; this.tight = .8; return; }
    if (l && l !== a && Math.hypot(l.x - a.x, l.z - a.z) > 9) { this.mode = 'follow'; this.goal = [l.x + rr(m, -3, 3), l.z + rr(m, -3, 3)]; return; }
    if (!this.wp || Math.hypot(this.wp[0] - a.x, this.wp[1] - a.z) < 3) { const w = m.world, h = w.houses[Math.floor(m.rn() * w.houses.length)]; this.wp = m.rn() < .6 ? [h.door[0], h.door[1]] : [z.cx + rr(m, -z.r * .6, z.r * .6), z.cz + rr(m, -z.r * .6, z.r * .6)]; this.wp[0] = TA.cl(this.wp[0], -TA.W + 4, TA.W - 4); this.wp[1] = TA.cl(this.wp[1], -TA.W + 4, TA.W - 4); }
    this.mode = 'patrol'; this.goal = this.wp;
  }
  lootNear(l, r) { const m = this.m, a = this.a; if (!this.lootId) { const need = a.slots.length < 2; if (need) this.findLoot(l, r); } if (this.lootId) { const it = m.loot[this.lootId - 1]; if (it && it.on) { this.goal = [it.x, it.z]; this.mode = 'loot'; this.tight = .8; return true; } this.lootId = 0; } return false; }
  findLoot(l, r) { const m = this.m, a = this.a; let best = 0, bd = r || 60; for (const it of m.loot) { if (!it.on || it.y > 1.5 && it.y > a.y + 1.5) continue; if (it.y > 1.2) continue; const d = Math.hypot(it.x - a.x, it.z - a.z); const wpn = TA.WEAPONS[it.k] && !a.slots.some(s => s.k === it.k); const sc = d - (wpn ? 22 : 0) - (it.k === 'armor' && !a.armor ? 10 : 0); if (sc < bd) { bd = sc; best = it.id; } } this.lootId = best; }
  // ---- acting ----
  act(dt) {
    const m = this.m, a = this.a, w = m.world; let mx = 0, mz = 0, speed = this.D.spd;
    if (this.reactT > 0) this.reactT -= dt;
    if (this.tgt && this.tgt.alive) {
      const t = this.tgt, dx = t.x - a.x, dz = t.z - a.z, dy = (t.y + 1.15) - (a.y + 1.55), d = Math.hypot(dx, dz) || 1, wp = m.weapon(a), pref = wp ? (PREF[a.slots[a.cur].k] || 15) : 12;
      const noise = this.D.aim * (1 + d / 45), yaw = Math.atan2(-dx, -dz), tp = Math.atan2(dy, d); a.yaw += angDiff(yaw + (m.rn() - .5) * 2 * noise, a.yaw) * Math.min(1, dt * 9); a.pitch += (tp - a.pitch) * Math.min(1, dt * 9);
      const vis = m.time - this.seen < .6; const ok = Math.abs(angDiff(yaw, a.yaw)) < .1 + noise;
      if (vis && this.reactT <= 0 && wp && d < wp.range * .85 && ok && this.burstT < 1) { const L = Math.hypot(dx, dy, dz), o = [a.x, a.y + 1.55, a.z], dir = [-Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), -Math.cos(a.yaw) * Math.cos(a.pitch)];
        if (m.fire(a, o, dir, d > 25)) { if (wp.auto && m.rn() < (1 - this.D.burst) * .12) this.burstT = rr(m, .3, .9) + 1; } }
      if (this.coverP && this.coverT > 0 && a.hp < 55) { const cx = this.coverP[0] - a.x, cz = this.coverP[1] - a.z, cl = Math.hypot(cx, cz); if (cl > .8) { mx = cx / cl; mz = cz / cl; } }
      else { if (this.strafeT <= 0) { this.strafe = m.rn() < .5 ? -1 : 1; this.strafeT = rr(m, .8, 2.2); } const fwd = d > pref * 1.25 ? 1 : d < pref * .6 ? -.8 : 0; mx = dx / d * fwd + (-dz / d) * this.strafe * .8; mz = dz / d * fwd + (dx / d) * this.strafe * .8; speed *= .85; }
      if (a.slots[a.cur] && a.slots[a.cur].mag <= 0) m.reload(a);
    } else if (this.goal) {
      const gx = this.goal[0] - a.x, gz = this.goal[1] - a.z, d = Math.hypot(gx, gz), tight = this.tight == null ? 2.5 : this.tight;
      if (this.mode === 'revive' && d < 1.8) { /* stand still reviving */ } else if (d > tight + (this.mode === 'hold' ? .4 : .3)) { mx = gx / d; mz = gz / d; speed *= d > 8 ? 1.1 : .75; a.yaw += angDiff(Math.atan2(-gx, -gz), a.yaw) * Math.min(1, dt * 6); a.pitch *= .9; }
      else { a.yaw += Math.sin(m.time * .5 + a.id) * dt * .5; if (this.lootId && d < 2.4) { if (m.pick(a, this.lootId, false)) this.lootId = 0; else this.lootId = 0; } }
      if (this.mode === 'patrol' && d < 3) this.wp = null; if (this.lootId && d < 2.4) { m.pick(a, this.lootId, false); this.lootId = 0; }
    }
    // obstacle avoidance
    if (this.avoidT > 0 && (mx || mz)) { const c = Math.cos(this.avoid * 1.2), s = Math.sin(this.avoid * 1.2); const nx = mx * c - mz * s, nz = mx * s + mz * c; mx = nx; mz = nz; }
    TA.stepActor(w, a, mx * speed, mz * speed, dt, this.jumpFlag, false); this.jumpFlag = false; a.swim = a.swim ? 1 : 0;
    this.stuckT += dt; if (this.stuckT > .7) { const mv = Math.hypot(a.x - this.lx, a.z - this.lz); if ((mx || mz) && mv < .25 * speed * .7 * .35) { this.avoid = m.rn() < .5 ? -1 : 1; this.avoidT = rr(m, .5, 1.4); if (m.rn() < .4) this.jumpFlag = true; } this.lx = a.x; this.lz = a.z; this.stuckT = 0; }
    a.crouch = 0; a.ads = 0;
  }
}
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
module.exports = { Brain, DIFF };
