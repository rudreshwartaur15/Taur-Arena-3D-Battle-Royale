/* TAUR ARENA 3D - shared core: constants, deterministic world (collision boxes, 2-floor houses, stairs),
   player physics and ray tests. Runs unchanged in Node (server) and in the browser (client). */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.TA = factory(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const W = 130, RZ = 18, R = .4, H = 1.7, RW = 5, WL = -.35, SWIM_Y = -1.45, FH = 3.4;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = t => { t = cl(t); return t * t * (3 - 2 * t); };
function rng(seed) { let s = (seed >>> 0) % 2147483647 || 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ---------- game data ----------
const WEAPONS = {
  pistol:  { name: 'Pistol',        dmg: 24, pellets: 1, cd: .22, mag: 12, reload: 1.4, range: 70,  spread: .012, auto: 0, ammo: 'light', rec: .018, idx: 0 },
  smg:     { name: 'SMG',           dmg: 14, pellets: 1, cd: .065, mag: 35, reload: 1.9, range: 75, spread: .03,  auto: 1, ammo: 'light', rec: .010, idx: 1 },
  ar:      { name: 'Assault Rifle', dmg: 22, pellets: 1, cd: .1,  mag: 30, reload: 2.3, range: 130, spread: .016, auto: 1, ammo: 'heavy', rec: .014, idx: 2 },
  shotgun: { name: 'Shotgun',       dmg: 11, pellets: 9, cd: .9,  mag: 6,  reload: 3.0, range: 32,  spread: .065, auto: 0, ammo: 'shell', rec: .06,  idx: 3 },
  sniper:  { name: 'Sniper Rifle',  dmg: 92, pellets: 1, cd: 1.4, mag: 5,  reload: 3.2, range: 320, spread: .0008, auto: 0, ammo: 'heavy', rec: .05, idx: 4 }
};
const VEH = {
  jeep:   { name: 'Off-road Jeep',  hp: 320, max: 21, acc: 11, turn: 1.9, seats: 4, r: 1.5 },
  sports: { name: 'Sports Car',     hp: 220, max: 36, acc: 19, turn: 2.3, seats: 2, r: 1.4 },
  suv:    { name: 'SUV',            hp: 380, max: 25, acc: 12, turn: 1.8, seats: 5, r: 1.6 },
  truck:  { name: 'Military Truck', hp: 650, max: 17, acc: 7,  turn: 1.25, seats: 6, r: 2.1 },
  bike:   { name: 'Motorcycle',     hp: 130, max: 29, acc: 15, turn: 2.7, seats: 2, r: .9 }
};
const LOOT_W = {
  0: { ammo: 24, medkit: 14, grenade: 12, pistol: 6, smg: 10, shotgun: 8, ar: 6, scope2: 4, armor: 7, bandage: 14, energy: 6, helmet: 4 },
  1: { ammo: 12, medkit: 12, grenade: 8, smg: 10, shotgun: 10, ar: 14, sniper: 7, scope2: 5, scope4: 9, scope8: 4, armor: 14, bandage: 8, energy: 8, helmet: 9 }
};
const ITEM_KINDS = ['pistol', 'smg', 'ar', 'shotgun', 'sniper', 'ammo', 'medkit', 'armor', 'grenade', 'scope2', 'scope4', 'scope8', 'bandage', 'energy', 'helmet'];
function pickWeighted(tbl, r) { let t = 0; for (const k in tbl) t += tbl[k]; let x = r * t; for (const k in tbl) { x -= tbl[k]; if (x <= 0) return k; } return 'ammo'; }

// ---------- terrain ----------
function carve(x, z) { const d = Math.abs(z - RZ), ex = 1 - sm((Math.abs(x) - (W - 9)) / 7); return -2.4 * sm((RW + 3 - d) / 4) * ex; }
function hills(x, z) { const o = Math.hypot(Math.max(Math.abs(x) - W, 0), Math.max(Math.abs(z) - W, 0)); if (o <= 0) return 0;
  const n = .5 + .5 * Math.sin(x * .045 + 1.3) * Math.cos(z * .04 + .4) + .25 * Math.sin(x * .11 + z * .09) + .12 * Math.sin(x * .23 - z * .19);
  return sm(o / 14) * (9 + 22 * cl(n, 0, 1.4) * cl(o / 70, .35, 1)); }
const groundY = (x, z) => carve(x, z) + hills(x, z);

// ---------- world ----------
const PAL = [0xe53935, 0x1e88e5, 0xfdd835, 0x43a047, 0x8e24aa, 0xfb8c00, 0x00acc1, 0xd81b60, 0x6d4c41, 0x3949ab];
const CELL = 6;
function buildWorld(seed) {
  const rn = rng(seed || 7), B = [], deco = [], houses = [], spots = [], vehSpawns = [], trees = [], rocks = [], roads = [];
  const bx = (x0, x1, y0, y1, z0, z1, c, k, nc) => { const b = { x0, x1, y0, y1, z0, z1, c, k: k || 'w' }; (nc ? deco : B).push(b); return b; };
  const bc = (cx, cz, w, d, y0, y1, c, k) => bx(cx - w / 2, cx + w / 2, y0, y1, cz - d / 2, cz + d / 2, c, k);
  // wall along an axis with openings (doors / windows); ops sorted by .a
  function wall(axis, fx, a0, a1, y0, y1, t, c, ops) {
    ops = (ops || []).slice().sort((p, q) => p.a - q.a); let cur = a0;
    const seg = (s, e, lo, hi, k, nc) => axis === 'x' ? bx(s, e, lo, hi, fx - t / 2, fx + t / 2, c, k, nc) : bx(fx - t / 2, fx + t / 2, lo, hi, s, e, c, k, nc);
    for (const o of ops) {
      if (o.a > cur) seg(cur, o.a, y0, y1);
      if (o.lo > y0) seg(o.a, o.b, y0, o.lo); if (o.hi < y1) seg(o.a, o.b, o.hi, y1);
      if (o.glass) { if (axis === 'x') bx(o.a, o.b, o.lo, o.hi, fx - .03, fx + .03, 0x9cd4ee, 'glass', 1); else bx(fx - .03, fx + .03, o.lo, o.hi, o.a, o.b, 0x9cd4ee, 'glass', 1); }
      else if (o.door) { if (axis === 'x') bx(o.a, o.a + .06, y0, o.hi, fx, fx + o.dir * .85, 0x6b4a2b, 'door', 1); else bx(fx, fx + o.dir * .85, y0, o.hi, o.a, o.a + .06, 0x6b4a2b, 'door', 1); }
      cur = o.b;
    }
    if (cur < a1) seg(cur, a1, y0, y1);
  }
  const win = (c, y) => ({ a: c - .75, b: c + .75, lo: y + .8, hi: y + 2.6, glass: 1 });
  const door = (c, y, dir, wd) => ({ a: c - (wd || .85), b: c + (wd || .85), lo: y, hi: y + 2.4, door: 1, dir: dir || 1 });

  function house(cx, cz, w, d, i) {
    const t = .35, x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, xi0 = x0 + t, xi1 = x1 - t, zi0 = z0 + t, zi1 = z1 - t;
    const wc = PAL[i % 10], ic = 0xe9e4d6, rc = 0x7d8087, sc = 0x9a9a9a, F2 = FH, RF = FH * 2;
    const zbot = zi0 + 5.0, sx0 = xi1 - 1.8, wx1 = xi0 + 1.8;
    // ---- walls, two floors ----
    for (let f = 0; f < 2; f++) {
      const y = f * FH, top = y + FH - .3;
      wall('x', z1 - t / 2, x0, x1, y, top, t, wc, f === 0 ? [win(cx - w * .38, y), door(cx + w * .25, y, -1)] : [win(cx + w * .02, y), door(x0 + 3.5, y, -1), win(cx + w * .3, y)]);
      wall('x', z0 + t / 2, x0, x1, y, top, t, wc, [win(cx - w * .3, y), win(cx + w * .02, y)]);
      wall('z', x0 + t / 2, z0 + t, z1 - t, y, top, t, wc, [win(cz - d * .25, y), win(cz + d * .25, y)]);
      wall('z', x1 - t / 2, z0 + t, z1 - t, y, top, t, wc, [win(cz + d * .3, y)]);
    }
    // ---- slabs (floor 2 with stair opening, roof with stair2 opening) ----
    bx(x0, sx0, F2 - .3, F2, z0, zbot, sc, 's'); bx(sx0, xi1, F2 - .3, F2, z0, zi0, sc, 's'); bx(xi1, x1, F2 - .3, F2, z0, zbot, sc, 's'); bx(x0, x1, F2 - .3, F2, zbot, z1, sc, 's');
    bx(x0, xi0, RF - .3, RF, z0, zbot, rc, 'roof'); bx(xi0, wx1, RF - .3, RF, z0, zi0, rc, 'roof'); bx(wx1, x1, RF - .3, RF, z0, zbot, rc, 'roof'); bx(x0, x1, RF - .3, RF, zbot, z1, rc, 'roof');
    // ---- stairs (10 steps each, 0.34 rise, 0.5 run: climbable via step-up rule) ----
    const n = 10, rise = FH / n;
    for (let s = 0; s < n; s++) {
      bx(sx0, xi1, 0, (s + 1) * rise, zbot - (s + 1) * .5, zbot - s * .5, 0xbfae92, 'stair');
      bx(xi0, wx1, F2, F2 + (s + 1) * rise, zbot - (s + 1) * .5, zbot - s * .5, 0xbfae92, 'stair');
    }
    // ---- interior walls (rooms + corridor) ----
    wall('z', cx - w / 6, zi0, zi1, 0, FH - .3, .25, ic, [door(cz + d / 4, 0, 1, .75)]);
    wall('x', cz + d / 6, cx - w / 6, xi1, 0, FH - .3, .25, ic, [door(cx + w / 4, 0, 1, .75)]);
    wall('z', cx + w / 6, zi0, zi1, F2, RF - .3, .25, ic, [door(cz + d / 4, F2, 1, .75)]);
    // ---- balcony (south, upper floor) + railings ----
    const bax0 = x0 + 1, bax1 = x0 + 6.2, bz1 = z1 + 1.9;
    bx(bax0, bax1, F2 - .3, F2, z1, bz1, sc, 's');
    bx(bax0, bax1, F2, F2 + 1.05, bz1 - .08, bz1, 0x8a6d4b, 'rail'); bx(bax0, bax0 + .08, F2, F2 + 1.05, z1, bz1, 0x8a6d4b, 'rail'); bx(bax1 - .08, bax1, F2, F2 + 1.05, z1, bz1, 0x8a6d4b, 'rail');
    // ---- roof parapet ----
    const ph = 1.05, pc = 0x8f8f8f;
    bx(x0, x1, RF, RF + ph, z1 - .2, z1, pc, 'rail'); bx(x0, x1, RF, RF + ph, z0, z0 + .2, pc, 'rail'); bx(x0, x0 + .2, RF, RF + ph, z0, z1, pc, 'rail'); bx(x1 - .2, x1, RF, RF + ph, z0, z1, pc, 'rail');
    bc(x1 - 2.3, z0 + 2, 1.6, 1.4, RF, RF + 1.3, 0x9aa0a6, 'ac'); bc(cx + w * .15, z1 - 1.5, 1.0, 1.0, RF, RF + .9, 0x8b6f47, 'crate');
    // ---- furniture (collidable; low items can be stepped on) ----
    const fl = (px, pz, sw, sd, h, c, k) => bc(px, pz, sw, sd, 0, h, c, k);
    fl(cx - w / 3, cz - d / 6, 1.5, .9, .75, 0x8b5a2b, 'table'); fl(x0 + 1.1, cz + d / 3, .9, 2.2, .85, 0x5a6e8c, 'couch'); fl(x0 + .6, cz - d / 3, .5, 1.6, 1.9, 0x6b4a2b, 'shelf');
    fl(cx, z1 - 1.0, 1.8, .7, .9, 0xcfd8dc, 'counter'); fl(cx + w * .1, cz - d / 3, .7, .7, .5, 0xa07a3c, 'crate');
    const up = (px, pz, sw, sd, h, c, k) => bc(px, pz, sw, sd, F2, F2 + h, c, k);
    up(x0 + 1.6, cz - d / 5, 2.0, 1.1, .55, 0xc9b79c, 'bed'); up(cx + w * .3, cz + d / 4, 2.0, 1.1, .55, 0xb0c4de, 'bed'); up(cx + w * .15, z0 + .7, 1.6, .6, 1.9, 0x6b4a2b, 'wardrobe'); up(cx - w * .02, cz - d * .15, 1.2, .8, .7, 0x8b5a2b, 'table');
    // ---- loot spots {x,y(floor),z,tier} ----
    spots.push({ x: cx - w / 3, y: .75, z: cz - d / 6, t: 0 }, { x: cx, y: .9, z: z1 - 1.0, t: 0 }, { x: cx + w * .05, y: 0, z: cz + d / 3, t: 0 }, { x: cx + w * .3, y: 0, z: cz - d / 10, t: 0 },
      { x: cx - w * .02, y: F2 + .7, z: cz - d * .15, t: 1 }, { x: cx + w * .3, y: F2 + .55, z: cz + d / 4, t: 1 }, { x: cx + w * .3, y: F2, z: cz - d / 3, t: 1 }, { x: bax0 + 2.5, y: F2, z: z1 + 1, t: 1 }, { x: cx + w * .1, y: RF, z: cz - d * .1, t: 1 });
    houses.push({ x: cx, z: cz, w, d, x0, x1, z0, z1, door: [cx + w / 4, z1 + 1.2], stairBot: [(sx0 + xi1) / 2, zbot + .4], stairTop: [(sx0 + xi1) / 2, zi0 + .3], stair2Bot: [(xi0 + wx1) / 2, zbot + .4], stair2Top: [(xi0 + wx1) / 2, zi0 + .3] });
  }
  // ---- boundary walls ----
  bx(-W, W, 0, 6, -W - 1, -W + 1, 0x8a8a8a, 'bw'); bx(-W, W, 0, 6, W - 1, W + 1, 0x8a8a8a, 'bw'); bx(-W - 1, -W + 1, 0, 6, -W, W, 0x8a8a8a, 'bw'); bx(W - 1, W + 1, 0, 6, -W, W, 0x8a8a8a, 'bw');
  const BX = [-80, -14, 24, 80], nearBX = (x, m) => BX.some(b => Math.abs(x - b) < m);
  const onRoad = (x, z, m) => Math.abs(z + 10) < 3 + m || nearBX(x, 3 + m) && Math.abs(z - RZ) > 7.5;
  for (const x of BX) { bx(x - 2.8, x + 2.8, .18, .5, RZ - 8, RZ + 8, 0x777777, 'bridge'); for (const sx of [-1, 1]) bx(x + sx * 2.7, x + sx * 2.9, .5, 1.2, RZ - 8, RZ + 8, 0x9a9a9a, 'rail'); }
  const NS0 = -W + 2, NS1 = RZ - 8.2, NS2 = RZ + 8.2, NS3 = W - 2;
  for (const x of BX) roads.push({ x, z: (NS0 + NS1) / 2, len: NS1 - NS0, ew: 0 }, { x, z: (NS2 + NS3) / 2, len: NS3 - NS2, ew: 0 });
  roads.push({ x: 0, z: -10, len: W * 2 - 4, ew: 1 });
  // ---- houses ----
  let tries = 0;
  while (houses.length < 34 && tries++ < 6000) {
    const w = 11 + Math.floor(rn() * 5), d = 10.5 + Math.floor(rn() * 3), cx = (rn() * 2 - 1) * (W - 20), cz = (rn() * 2 - 1) * (W - 20);
    if (Math.abs(cz - RZ) < d / 2 + 10 || Math.abs(cx) < 8 && Math.abs(cz) < 8) continue;
    if (Math.abs(cz + 10) < d / 2 + 6 || nearBX(cx, w / 2 + 6)) continue;
    if (houses.some(b => Math.abs(b.x - cx) < (b.w + w) / 2 + 7 && Math.abs(b.z - cz) < (b.d + d) / 2 + 6)) continue;
    house(cx, cz, w, d, houses.length);
  }
  const free = (x, z, m) => !houses.some(b => Math.abs(b.x - x) < b.w / 2 + m + 4 && Math.abs(b.z - z) < b.d / 2 + m + 6) && Math.abs(z - RZ) > 7 && !onRoad(x, z, m);
  for (let a = 0, n = 0; a < 1800 && n < 240; a++) { const x = (rn() * 2 - 1) * (W - 4), z = (rn() * 2 - 1) * (W - 4); if (!free(x, z, 2)) continue; n++; trees.push([x, z, n]); bc(x, z, .6, .6, 0, 3, 0x6b4423, 'tree'); }
  for (let a = 0, n = 0; a < 1200 && n < 90; a++) { const x = (rn() * 2 - 1) * (W - 4), z = (rn() * 2 - 1) * (W - 4); if (!free(x, z, 2)) continue; n++; const k = 1 + rn() * 1.6; rocks.push([x, z, k]); bc(x, z, k * .9, k * .9, 0, k * .9, 0x888888, 'rock'); }
  for (let a = 0, n = 0; a < 800 && n < 20; a++) { const x = (rn() * 2 - 1) * (W - 6), z = (rn() * 2 - 1) * (W - 6), r = rn() < .5; if (!free(x, z, 3)) continue; n++;
    const bw = r ? 4.2 : 2, bd = r ? 2 : 4.2; bc(x, z, bw, bd, .3, 1, PAL[(n * 2) % 10], 'cargo'); bc(x, z, r ? 2 : 1.8, r ? 1.8 : 2, 1, 1.6, 0xcfd8dc, 'cargo'); spots.push({ x: x + 2.6, y: 0, z, t: 0 }); }
  spots.push({ x: -14, y: .5, z: RZ - 2, t: 0 }, { x: 24, y: .5, z: RZ - 1, t: 0 }, { x: -80, y: .5, z: RZ - 2, t: 0 }, { x: 80, y: .5, z: RZ - 1, t: 0 });
  for (let a = 0; a < 900 && spots.length < 380; a++) { const x = (rn() * 2 - 1) * (W - 6), z = (rn() * 2 - 1) * (W - 6); if (free(x, z, 1)) spots.push({ x, y: 0, z, t: 0 }); }
  // ---- vehicle spawns on roads (heading 0 = +z) ----
  const vt = ['jeep', 'sports', 'suv', 'truck', 'bike'];
  let vi = 0; const vs = (x, z, h) => vehSpawns.push({ type: vt[vi++ % 5], x, z, h });
  for (const x of [-115, -90, -55, -30, 8, 45, 65, 100, 118]) vs(x, -10, 1.57);
  for (const x of BX) { vs(x, -45, 0); vs(x, 55, 0); vs(x, -95, 0); vs(x, 100, 0); }
  // ---- spatial grid ----
  const grid = new Map(), key = (i, j) => i * 4096 + j;
  for (const b of B) { const i0 = Math.floor((b.x0 - R) / CELL), i1 = Math.floor((b.x1 + R) / CELL), j0 = Math.floor((b.z0 - R) / CELL), j1 = Math.floor((b.z1 + R) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(b); } }
  return { seed, B, deco, houses, spots, vehSpawns, trees, rocks, roads, grid, key };
}
const EMPTY = [];
const cellOf = (w, x, z) => w.grid.get(w.key(Math.floor(x / CELL), Math.floor(z / CELL))) || EMPTY;
function floorY(w, x, z, y) { let f = groundY(x, z); for (const b of cellOf(w, x, z)) if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R && b.y1 <= y + .6 && b.y1 > f) f = b.y1; return f; }
function blocked(w, x, z, y) { for (const b of cellOf(w, x, z)) if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R && y + H > b.y0 && y < b.y1 - .6) return true; return false; }

// physics step for a humanoid (player or bot). a: {x,y,z,vy,air,fallV,swim}. mx,mz = world velocity (m/s)
function stepActor(w, a, mx, mz, dt, jump, dive) {
  const dx = mx * dt, dz = mz * dt;
  if (a.air) { a.x += dx; a.z += dz; } else { if (!blocked(w, a.x + dx, a.z, a.y)) a.x += dx; if (!blocked(w, a.x, a.z + dz, a.y)) a.z += dz; }
  a.x = cl(a.x, -W + 1.2, W - 1.2); a.z = cl(a.z, -W + 1.2, W - 1.2);
  const f0 = floorY(w, a.x, a.z, a.y), deep = groundY(a.x, a.z) < SWIM_Y, dv = deep && dive && a.y <= SWIM_Y + .3, f = (deep && !dv) ? Math.max(f0, SWIM_Y) : f0;
  a.swim = deep && a.y <= SWIM_Y + .3 && f <= SWIM_Y + .3; a.landed = 0;
  if (a.air) { a.y -= a.fallV * dt; if (a.y <= f) { a.y = f; a.air = 0; a.vy = 0; a.landed = 1; } }
  else if (a.swim || dv) { a.vy = 0; const tg = dv ? f0 + .05 : SWIM_Y; a.y += Math.max(-3 * dt, Math.min(3 * dt, tg - a.y)); }
  else { if (jump && a.y <= f + .01) a.vy = 7; a.vy -= 22 * dt; a.y += a.vy * dt; if (a.y <= f) { if (a.vy < -9) a.landed = 1; a.y = f; a.vy = 0; } }
}

// ---------- rays ----------
function rayBox(ox, oy, oz, dx, dy, dz, b, max) {
  let t0 = 0, t1 = max; const O = [ox, oy, oz], D = [dx, dy, dz], lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return Infinity; } else { let a = (lo[i] - O[i]) / D[i], c = (hi[i] - O[i]) / D[i]; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return Infinity; } }
  return t0;
}
function rayWorld(w, ox, oy, oz, dx, dy, dz, max) {
  let best = max; const seen = new Set();
  for (let t = 0; t <= max + CELL; t += CELL) { const x = ox + dx * t, z = oz + dz * t, ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const a = w.grid.get(w.key(i, j)); if (!a) continue; for (const b of a) { if (seen.has(b)) continue; seen.add(b); const r = rayBox(ox, oy, oz, dx, dy, dz, b, best); if (r < best) best = r; } } }
  for (let t = 1; t < best; t += 1.5) if (oy + dy * t < groundY(ox + dx * t, oz + dz * t)) { best = t; break; }
  return best;
}
// vertical cylinder (actor): feet y0, height h, radius r -> {t,hy} (hy = fraction of height) or null
function rayCyl(ox, oy, oz, dx, dy, dz, cx, y0, cz, h, r, max) {
  const fx = ox - cx, fz = oz - cz, a = dx * dx + dz * dz; if (a < 1e-9) return null;
  const bq = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, disc = bq * bq - a * c; if (disc < 0) return null;
  const s = Math.sqrt(disc); let t = (-bq - s) / a; if (t < 0) t = (-bq + s) / a; if (t < 0 || t > max) return null;
  const y = oy + dy * t; if (y < y0 || y > y0 + h) return null; return { t, hy: (y - y0) / h };
}
return { W, RZ, R, H, FH, WL, SWIM_Y, RW, cl, sm, rng, WEAPONS, VEH, LOOT_W, ITEM_KINDS, pickWeighted, groundY, carve, hills, PAL, buildWorld, floorY, blocked, stepActor, rayBox, rayWorld, rayCyl };
});
