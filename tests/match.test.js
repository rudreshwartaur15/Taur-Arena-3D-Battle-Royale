// In-process simulation test: runs the real Match with a fake room and stepped time (no sockets).
process.env.TA_FAST = '1';
const TA = require('../shared/core.js'), { Match } = require('../server/match.js'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
function mkRoom(humans, cfg) { const players = new Map(); humans.forEach((h, i) => players.set(i + 1, { id: i + 1, name: h.name, char: i, squad: h.squad, on: true, ws: { open: true, sent: [], send(s) { this.sent.push(JSON.parse(s)); } } })); return { cfg, players }; }
let keepMe = null; function run(m, sec, each) { each = each || (keepMe && (() => { keepMe.hp = 100; keepMe.alive = 1; keepMe.down = 0; })); for (let i = 0; i < sec * 30; i++) { m.tick(1 / 30); if (each) each(i); if (m.ended) break; } }
// ---- 1. solo: me + 3 friendly bots vs 3 enemy squads ----
{ const room = mkRoom([{ name: 'Me', squad: 0 }], { mode: 'solo', squads: 4, squadSize: 4, diff: 'normal' }); const m = new Match(room, null, () => {}); m.start(); m.stop();
  const my = m.actors.filter(a => a.team === 0); ok(my.length === 4 && my.filter(a => a.human).length === 1 && my.filter(a => a.brain).length === 3, 'solo: my squad = 1 human + 3 friendly bots');
  ok(m.actors.filter(a => a.team !== 0).every(a => a.brain) && m.actors.length === 16, 'solo: 3 enemy squads of 4 bots (16 actors total)');
  const st = room.players.get(1).ws.sent.find(x => x.t === 'start'); ok(st && st.actors.length === 16 && st.loot.length > 100 && st.vehs.length === m.vehicles.length, `start msg: ${st.actors.length} actors, ${st.loot.length} loot, ${st.vehs.length} vehicles`);
  // plane -> jump -> parachute -> land (human acts as client would)
  const me = m.byPid.get(1); keepMe = me; run(m, 1); ok(me.inPlane === 1, 'human starts in plane'); m.onMsg(1, { t: 'jump' }); ok(me.air === 1 && me.y > 80, 'human can jump from plane');
  run(m, 6); ok(m.phase === 'battle', 'plane phase ends -> battle starts'); ok(m.actors.filter(a => a.brain).every(a => !a.inPlane), 'all bots left plane');
  // client-style parachute descent for the human
  let n = 0; for (; n < 3000 && me.air; n++) { me.lastIn = Date.now() - 33; me.y -= (me.air === 2 ? 7 : 30) / 30; if (me.y < 60 && me.air === 1) me.air = 2; if (me.y <= TA.groundY(me.x, me.z) + .1) { m.onMsg(1, { t: 'in', x: me.x, y: TA.groundY(me.x, me.z), z: me.z, yaw: 0, pitch: 0, ar: 0 }); } else m.onMsg(1, { t: 'in', x: me.x, y: me.y, z: me.z, yaw: 0, pitch: 0, ar: me.air }); m.tick(1 / 30); }
  ok(!me.air, 'human lands via parachute'); ok(m.actors.filter(a => a.brain).every(a => !a.air), 'bots all landed (air=0)');
  for (const a of m.actors) if (a.team !== 0) a.brain = null;   // freeze enemies so the unit checks below are deterministic
  // ---- weapons: pick up, fire, damage, ammo ----
  const ar = m.addLoot('ar', me.x, me.y, me.z); ok(m.pick(me, ar.id, true) && me.slots.some(s => s.k === 'ar'), 'pickup rifle'); const sc = m.addLoot('scope4', me.x, me.y, me.z); m.pick(me, sc.id, true); ok(me.sc[1] === 1, 'pickup 4x scope');
  me.res.heavy = 60; me.cur = me.slots.findIndex(s => s.k === 'ar'); let zc = 0; while (TA.rayWorld(m.world, -3, 1.5, zc, 1, 0, 0, 12) < 12 && zc < 40) zc += 3; me.x = -3; me.z = zc; me.y = TA.groundY(-3, zc); me.air = 0; const en = m.actors.find(a => a.team === 1); en.x = me.x + 10; en.z = me.z; en.y = TA.groundY(en.x, en.z); en.alive = 1; en.down = 0; en.air = 0; en.brain = null; m.byId.get(en.id).hp = 100;
  me.lastShot = -9; const hp0 = en.hp, mag0 = me.slots[me.cur].mag; const d = [1, 0, 0]; m.fire(me, [me.x, me.y + 1.5, me.z], d, false); ok(me.slots[me.cur].mag === mag0 - 1, 'firing consumes ammo (server-side)');
  // aim at target body repeatedly
  en.hp = 100; en.armor = 0; let hit = 0; for (let i = 0; i < 20; i++) { me.lastShot = -9; const hp = en.hp; m.fire(me, [me.x, me.y + 1.5, me.z], [1, (en.y + 1.1 - me.y - 1.5) / 10, 0], true); if (en.hp < hp || !en.alive || en.down) hit++; if (!en.alive) break; me.slots[me.cur].mag = 30; }
  ok(hit > 8, `server hit detection damages target (${hit}/20 shots landed)`); 
  // friendly fire disabled
  const mate = m.actors.find(a => a.team === 0 && a.id !== me.id); const hpm = mate.hp; m.hurt(mate, 50, me, {}); ok(mate.hp === hpm, 'friendly fire disabled');
  // down + revive
  m.stop(); const mate2 = m.actors.filter(a => a.team === 0 && a.id !== me.id)[1]; mate2.alive = 1; mate2.hp = 100; mate2.down = 0; mate2.air = 0; mate2.x = me.x + 1; mate2.z = me.z + 1; mate2.y = me.y; mate2.brain = null; const foe = m.actors.find(a => a.team === 2); m.hurt(mate2, 500, foe, {}); ok(mate2.down === 1 && mate2.alive, 'lethal damage with living squadmates -> downed (not dead)');
  me.reviving = mate2.id; run(m, 4.5); ok(!mate2.down && mate2.hp > 0, 'teammate revive works (hold 4s)');
  // grenade
  me.nades = 2; const victim = m.actors.find(a => a.team === 3); victim.air = 0; victim.brain = null; victim.x = me.x + 6; victim.z = me.z; victim.y = TA.floorY(m.world, victim.x, victim.z, 5); victim.hp = 100; victim.armor = 0; victim.alive = 1; victim.down = 0;
  m.onMsg(1, { t: 'nade', v: [8, 3, 0] }); ok(m.grenades.length === 1 && me.nades === 1, 'grenade thrown and tracked server-side'); run(m, 3); ok(m.grenades.length === 0, 'grenade detonates after fuse'); victim.hp = 100; victim.armor = 0; victim.alive = 1; victim.down = 0; victim.x = 0; victim.z = zc; victim.y = TA.groundY(0, zc); m.boom(-2, victim.y + .8, zc, me.id, 95, 8); ok(victim.hp < 100, 'grenade blast damages enemies in radius');
  // ---- vehicles ----
  me.alive = 1; me.hp = 100; me.down = 0; const v = m.vehicles.find(x => x.type === 'sports'); me.x = v.x + 2; me.z = v.z; me.y = v.y; me.air = 0; m.onMsg(1, { t: 'use' }); ok(me.veh === v.id && v.seats[0] === me.id, 'enter vehicle (driver seat)');
  const x0 = v.x, z0 = v.z; for (let i = 0; i < 90; i++) { m.onMsg(1, { t: 'veh', th: 1, st: 0, br: 0 }); m.tick(1 / 30); me.hp = 100; me.alive = 1; me.down = 0; } const dist = Math.hypot(v.x - x0, v.z - z0); ok(dist > 10 && v.spd > 8, `car accelerates and drives (moved ${dist.toFixed(1)} m, ${v.spd.toFixed(1)} m/s)`);
  const h0 = v.h; for (let i = 0; i < 30; i++) { m.onMsg(1, { t: 'veh', th: 1, st: 1, br: 0 }); m.tick(1 / 30); } ok(Math.abs(v.h - h0) > .2, 'steering changes heading'); ok(Math.hypot(me.x - v.x, me.z - v.z) < .1, 'occupant moves with vehicle');
  for (let i = 0; i < 60; i++) { m.onMsg(1, { t: 'veh', th: 0, st: 0, br: 1 }); m.tick(1 / 30); } ok(Math.abs(v.spd) < 1, 'brakes stop the vehicle'); m.onMsg(1, { t: 'use' }); ok(me.veh === -1, 'exit vehicle');
  // drive into a wall: collision should stop + damage
  const wallH = m.world.houses[0]; v.x = wallH.x1 + 8; v.z = wallH.z; v.h = -1.5708; v.spd = 20; v.hp = 220; me.x = v.x + 2; me.z = v.z; me.y = v.y; m.onMsg(1, { t: 'use' }); for (let i = 0; i < 60; i++) { m.onMsg(1, { t: 'veh', th: 1, st: 0, br: 0 }); m.tick(1 / 30); } ok(v.x > wallH.x1, 'vehicle collides with building (cannot pass through wall)');
  m.stop();
}
// ---- 1b. zone shrink + outside-zone damage with idle actors ----
{ const room = mkRoom([{ name: 'Z', squad: 0 }], { mode: 'custom', squads: 2, squadSize: 2, diff: 'easy' }); const m = new Match(room, null, () => {}); m.zs = 1; m.botOnly = true; m.start(); m.stop(); for (const a of m.actors) a.brain = null; run(m, 6);
  for (const a of m.actors) { a.inPlane = 0; a.air = 0; a.x = 55; a.z = 55; a.y = TA.groundY(55, 55); } const t = m.actors[0]; run(m, 110);
  ok(m.zone.r < 150, 'safe zone shrinks (r=' + m.zone.r.toFixed(1) + ', phase ' + m.zone.ph + ')');
  t.hp = 100; t.armor = 0; t.x = 128; t.z = 128; t.y = TA.groundY(128, 128); const h0 = t.hp; run(m, 3); ok(t.hp < h0, 'outside-zone damage applies (hp ' + h0 + ' -> ' + Math.round(t.hp) + ')'); m.stop(); }
keepMe = null;
// ---- 2. full AI match: all bots, runs to a winner; zone shrinks and damages; no friendly fire between bots of one squad ----
{ const room = mkRoom([{ name: 'Idle', squad: 0 }], { mode: 'custom', squads: 4, squadSize: 3, diff: 'hard' }); const m = new Match(room, null, () => {}); m.zs = 1; m.botOnly = true; m.start(); m.stop(); const me = m.byPid.get(1); m.humanAway(1);
  const t0 = Date.now(); let zoneShrunk = false, kills = 0, lootTaken = 0, ffViolation = 0; const origHurt = m.hurt.bind(m);
  m.hurt = (t, a, s, o) => { if (s && s !== t && s.team === t.team) ffViolation++; return origHurt(t, a, s, o); };
  let lootAt50 = 0; run(m, 1500, () => { if (m.time >= 50 && !lootAt50) lootAt50 = m.loot.filter(l => !l.on).length || 0; });
  kills = m.actors.reduce((s, a) => s + a.kills, 0); lootTaken = Math.max(lootAt50, m.loot.filter(l => !l.on).length);
  ok(m.ended, `AI match finishes by itself (sim time ${m.time.toFixed(0)}s, wall ${(Date.now() - t0)} ms)`); ok(kills > 3, `bots fight (${kills} kills)`); ok(lootTaken > 3, `bots pick up loot (${lootTaken} items taken)`); ok(ffViolation === 0, 'bots never damage own squad');
  const sent = room.players.get(1).ws.sent, end = sent.find(x => x.t === 'end'); ok(end && end.squads.length === 4, 'end/results message sent with placements: ' + (end ? JSON.stringify(end.squads.map(s => s.place)) : '-')); }
console.log(fails ? `${fails} FAILED` : 'ALL MATCH TESTS PASSED'); process.exit(fails ? 1 : 0);
