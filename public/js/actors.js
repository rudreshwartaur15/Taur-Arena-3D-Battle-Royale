/* Remote/local actors, vehicles, grenades, visual effects, name tags. Uses G (render.js). */
(function () {
  const TC = [0x35d0ff, 0xff4d5e, 0xffc83d, 0xb06bff, 0x5fe08a, 0xff8a2b, 0xff6bd6, 0xcfd8dc], WK = ['pistol', 'smg', 'ar', 'shotgun', 'sniper'];
  const SEAT = { jeep: [[-.45, .55, -.1], [.45, .55, -.1], [-.45, .55, .9], [.45, .55, .9]], sports: [[-.45, .3, .1], [.45, .3, .1]], suv: [[-.5, .65, -.1], [.5, .65, -.1], [-.5, .65, .9], [0, .65, .9], [.5, .65, .9]], truck: [[-.5, 1.0, -2.0], [.5, 1.0, -2.0], [-.8, 1.1, 0], [.8, 1.1, 0], [-.8, 1.1, 1.5], [.8, 1.1, 1.5]], bike: [[0, .55, .25], [0, .65, .85]] };
  G.TEAMC = TC; G.teamColor = t => t === G.st.myTeam ? TC[0] : TC[1 + ((t - (t > G.st.myTeam ? 1 : 0)) % 7)];
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,200,100,.7)'); r.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const fxs = []; G.fxs = fxs;
  G.fx = (obj, life, upd) => { G.add(obj); fxs.push({ obj, t: 0, life, upd }); };
  G.updateFx = dt => { for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i]; f.t += dt; if (f.upd) f.upd(f.obj, f.t / f.life, dt); if (f.t >= f.life) { G.remove(f.obj); if (f.obj.material) f.obj.material.dispose(); if (f.obj.geometry && f.obj.geometry.dispose && !f.obj.userData.shared) f.obj.geometry.dispose(); fxs.splice(i, 1); } } };
  G.flashAt = (x, y, z, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.set(x, y, z); sp.scale.setScalar(s || .5); G.fx(sp, .07); };
  G.tracer = (a, b) => { const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffee88, transparent: true })); G.fx(l, .1, (o, p) => { o.material.opacity = 1 - p; }); };
  G.spark = (p) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffd9a0 })); sp.position.set(p[0], p[1], p[2]); sp.scale.setScalar(.35); G.fx(sp, .15, (o, k) => o.scale.setScalar(.35 * (1 - k))); };
  G.explosion = (x, y, z, r) => { // non-graphic: fireball + smoke puffs + shockwave ring
    const fb = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff8a22, transparent: true, opacity: .85, depthWrite: false })); fb.position.set(x, y, z); G.fx(fb, .55, (o, k) => { o.scale.setScalar(.5 + k * r * .55); o.material.opacity = .85 * (1 - k); o.material.color.setHex(k < .3 ? 0xffd25a : 0xff6a1a); });
    const rg = new THREE.RingGeometry(.9, 1, 32); rg.rotateX(-Math.PI / 2); const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide })); ring.position.set(x, y + .2, z); G.fx(ring, .5, (o, k) => { o.scale.setScalar(1 + k * r); o.material.opacity = .5 * (1 - k); });
    for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, color: 0x555555, depthWrite: false, opacity: .6 })); s.position.set(x + (Math.random() - .5) * 2, y + .5, z + (Math.random() - .5) * 2); const vy = 1.5 + Math.random() * 2; G.fx(s, 1.6, (o, k, dt) => { o.position.y += vy * dt; o.scale.setScalar(2 + k * 5); o.material.opacity = .5 * (1 - k); }); }
    const d = Math.hypot(G.cam.position.x - x, G.cam.position.z - z); Sfx.boom(d); G.shake = Math.max(G.shake || 0, Math.max(0, 1 - d / 30) * .5); };
  G.hitPuff = (x, y, z) => G.spark([x, y, z]);
  // ---- name tag sprite ----
  function makeTag(ent) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const t = new THREE.CanvasTexture(c), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); sp.scale.set(1.6, .4, 1); sp.renderOrder = 20; ent.tagCv = c; ent.tagTex = t; ent.tag = sp; ent.tagKey = ''; return sp; }
  function drawTag(ent) { const key = ent.name + ent.hp + ent.down; if (key === ent.tagKey) return; ent.tagKey = key; const c = ent.tagCv, g = c.getContext('2d'); g.clearRect(0, 0, 256, 64); g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000a'; const col = '#' + G.teamColor(ent.team).toString(16).padStart(6, '0'); g.strokeText(ent.name, 128, 26); g.fillStyle = col; g.fillText(ent.name, 128, 26);
    g.fillStyle = '#000a'; g.fillRect(48, 40, 160, 12); g.fillStyle = ent.down ? '#ff4d5e' : '#43e08a'; g.fillRect(50, 42, 156 * Math.max(0, Math.min(1, (ent.down ? ent.dhp : ent.hp) / 100)), 8); ent.tagTex.needsUpdate = true; }
  // ---- actors ----
  G.initActors = function (msg) {
    const st = G.st; st.ents = new Map(); st.vehs = new Map(); st.gren = new Map(); const me = msg.actors.find(a => a.id === msg.you); st.myTeam = me.tm;
    for (const a of msg.actors) { const ch = Models.character(a.c, G.teamColor(a.tm)); G.add(ch.root); const e = { id: a.id, name: a.n, team: a.tm, human: a.h, ch, x: 0, y: 200, z: 0, yaw: 0, pitch: 0, tx: 0, ty: 200, tz: 0, hp: 100, ar: 0, w: 0, gunK: -1, flags: 0, veh: -1, seat: -1, kills: 0, down: 0, dhp: 0, rev: 0, speed: 0, vis: false, inVeh: -1, fire: 0 }; ch.root.visible = false; st.ents.set(a.id, e); if (a.tm === st.myTeam && a.id !== msg.you) { G.add(makeTag(e)); } }
    for (const [id, type] of msg.vehs) { const m = Models.vehicle(type); m.visible = true; m.userData.wheels.forEach(w => w.rotation.order = 'YXZ'); G.add(m); st.vehs.set(id, { id, type, m, x: 0, y: 0, z: 0, h: 0, tx: 0, ty: 0, tz: 0, th: 0, hp: 100, spd: 0, wreck: 0, lh: 0, steer: 0, burn: null }); }
  };
  G.applyActors = function (arr) {
    const st = G.st; for (const a of arr) { const e = st.ents.get(a[0]); if (!e) continue; const first = e.ty === 200;
      e.tx = a[1]; e.ty = a[2]; e.tz = a[3]; e.tyaw = a[4]; e.pitch = a[5]; e.hp = a[6]; e.ar = a[7]; e.w = a[8]; e.flags = a[9]; e.veh = a[10]; e.seat = a[11]; e.kills = a[12]; e.dhp = a[13]; e.rev = a[14]; e.down = !!(a[9] & 64); e.dead = !!(a[9] & 128);
      if (first || e.id === st.you) { if (first) { e.x = e.tx; e.y = e.ty; e.z = e.tz; e.yaw = e.tyaw; } } }
  };
  G.applyVehs = function (arr) { const st = G.st; for (const a of arr) { const v = st.vehs.get(a[0]); if (!v) continue; const first = v.ty === 0 && v.tx === 0; v.tx = a[1]; v.ty = a[2]; v.tz = a[3]; v.th = a[4]; v.pitchT = a[5]; v.hp = a[6]; v.spd = a[7]; v.wreck = a[8]; if (first) { v.x = v.tx; v.y = v.ty; v.z = v.tz; v.h = v.th; } } };
  G.applyGren = function (arr) { const st = G.st, seen = new Set(); for (const g of arr) { seen.add(g[0]); let o = st.gren.get(g[0]); if (!o) { const m = Models.weapon('grenade'); m.scale.setScalar(2.2); G.add(m); o = { m }; st.gren.set(g[0], o); } o.m.position.set(g[1], g[2], g[3]); o.m.rotation.x += .3; } for (const [id, o] of st.gren) if (!seen.has(id)) { G.remove(o.m); st.gren.delete(id); } };
  const lerpA = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
  G.updateActors = function (dt, t) {
    const st = G.st; for (const v of st.vehs.values()) { const k = 1 - Math.exp(-dt * 12); v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k; const dh = lerpA(v.h, v.th, k) - v.h; v.h += dh; v.steer += ((dh / Math.max(dt, .001)) * .12 - v.steer) * .2;
      v.m.position.set(v.x, v.y, v.z); v.m.rotation.y = v.h + Math.PI; v.m.rotation.x = v.wreck ? .05 : 0; const wr = v.m.userData.wheels, f = v.m.userData.front; wr.forEach(w => { w.rotation.x += v.spd * dt / .45; }); f.forEach(w => { w.rotation.y = Math.max(-.5, Math.min(.5, v.steer)); });
      if (v.wreck && !v.burn) { v.burn = true; v.m.traverse(o => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(.2); } }); } }
    for (const e of st.ents.values()) {
      const isMe = e.id === st.you, ch = e.ch, k = 1 - Math.exp(-dt * (isMe ? 30 : 13)); const px = e.x, pz = e.z, py = e.y;
      if (isMe && !st.spec) { e.x = st.me.x; e.y = st.me.y; e.z = st.me.z; e.yaw = st.me.yaw; e.pitch = st.me.pitch; e.flags = (st.me.crouch ? 1 : 0) | (st.me.air === 2 ? 16 : st.me.air === 1 ? 32 : 0) | (st.me.swim ? 256 : 0) | (st.me.prone ? 2048 : 0) | (e.flags & ~(1 | 16 | 32 | 256 | 2048)); }
      else { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.z += (e.tz - e.z) * k; e.yaw = lerpA(e.yaw, e.tyaw || 0, k); }
      const inPlane = !!(e.flags & 512), vis = !inPlane && e.ty < 190; ch.root.visible = vis && !(isMe && G.fpv);
      // vehicle seating (reparent into vehicle mesh)
      if (e.veh >= 0 && st.vehs.get(e.veh)) { const v = st.vehs.get(e.veh), s = (SEAT[v.type] || SEAT.jeep)[e.seat] || [0, .6, 0]; if (e.inVeh !== e.veh) { v.m.add(ch.root); e.inVeh = e.veh; } ch.root.position.set(s[0], s[1], s[2]); ch.root.rotation.y = 0; ch.root.scale.setScalar(.92); }
      else { if (e.inVeh >= 0) { G.add(ch.root); ch.root.scale.setScalar(1); e.inVeh = -1; } ch.root.position.set(e.x, e.y + ((e.flags & 2048) && !(e.flags & (16 | 32)) ? .22 : 0), e.z); ch.root.rotation.y = e.yaw; }
      const spd = Math.hypot(e.x - px, e.z - pz) / Math.max(dt, .001); e.speed += (Math.min(9, spd) - e.speed) * .25; if (dt > 0) { if (e.fire > 0) e.fire -= dt * 5; }
      if (e.flags & 4) e.fire = 1;
      const wk = e.w ? WK[e.w - 1] : null; if (wk !== e.gunK) { if (ch.gun) ch.armR.hand.remove(ch.gun); ch.gun = null; e.gunK = wk; if (wk) { const g = Models.weapon(wk); g.rotation.x = -Math.PI / 2; g.position.set(0, -.04, -.02); g.scale.setScalar(1); ch.armR.hand.add(g); ch.gun = g; } }
      if (ch.gun) ch.gun.visible = !(e.flags & 16) && !(e.flags & 32) && e.veh < 0;
      const prevLand = ch.landFlag; if (!isMe) { const land = e.flags & (16 | 32); if (prevLand && !land) { ch.land = 1; } ch.landFlag = land; }
      Models.animate(ch, { speed: e.speed, crouch: !!(e.flags & 1), air: e.flags & 32 ? 1 : e.flags & 16 ? 2 : 0, fire: Math.max(0, e.fire), reload: e.flags & 8 ? ((t / 1000) % 1.5) / 1.5 : 0, down: e.down, dead: e.dead, swim: !!(e.flags & 256), pitch: e.pitch || 0, seated: e.veh >= 0, prone: !!(e.flags & 2048), jump: Math.abs(e.y - py) > .05 && e.speed > 0 && !(e.flags & (16 | 32)) && e.ty - e.y > .02 }, dt);
      if (e.dead && !e.deadT) { e.deadT = t; } if (e.dead) ch.root.visible = ch.root.visible && (t - e.deadT < 8000 || true);
      if (e.tag) { drawTag(e); e.tag.visible = !e.dead && vis && e.veh < 0 || false; e.tag.position.set(e.x, e.y + 2.15, e.z); }
    }
  };
  // ---- airdrops (supply crate on a parachute, red smoke when landed) ----
  G.spawnDrop = function (d) { const st = G.st; if (!st.drops) st.drops = []; if (st.drops.some(x => x.id === d.id)) return; const g = new THREE.Group(), M = Models.M; Models.bx(g, 1.3, 1.1, 1.3, 0x2e7d32, 0, .55, 0); Models.bx(g, 1.34, .2, 1.34, 0xffd54f, 0, .55, 0); Models.bx(g, .3, 1.12, 1.34, 0xffd54f, 0, .55, 0);
    const can = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe53935, side: THREE.DoubleSide })); can.position.y = 5.2; g.add(can); const wh = new THREE.Mesh(new THREE.SphereGeometry(3.42, 18, 8, 0, Math.PI / 3, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })); wh.position.y = 5.2; g.add(wh);
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(sx * .6, 1.1, sz * .6), new THREE.Vector3(sx * 2.4, 5.4, sz * 2.4)]), new THREE.LineBasicMaterial({ color: 0xeeeeee })); g.add(l); }
    g.userData.can = [can, wh]; G.add(g); st.drops.push({ id: d.id, x: d.x, z: d.z, g, t0: performance.now() - (d.el || 0) * 1000, fall: d.fall, landed: false, smoke: null }); };
  G.updateDrops = function (now) { const st = G.st; if (!st.drops) return; for (const d of st.drops) { const el = (now - d.t0) / 1000, gy = TA.groundY(d.x, d.z);
      if (el < d.fall) { d.g.position.set(d.x + Math.sin(el * .8) * .8, gy + 120 * (1 - el / d.fall), d.z); } else { d.g.position.set(d.x, gy, d.z); if (!d.landed) { d.landed = true; d.g.userData.can.forEach(c => d.g.remove(c)); d.smoke = []; for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff2a2a, transparent: true, depthWrite: false, opacity: .55 })); s.scale.set(3 + i * .5, 3 + i * .5, 1); s.position.set(d.x, gy + 1.5 + i * 2.6, d.z); G.add(s); d.smoke.push(s); } }
        if (d.smoke) d.smoke.forEach((s, i) => { s.position.x = d.x + Math.sin(now / 700 + i) * .5; s.material.opacity = .45 + Math.sin(now / 500 + i) * .12; }); } } };
  G.clearDrops = function () { const st = G.st; if (!st || !st.drops) return; for (const d of st.drops) { G.remove(d.g); if (d.smoke) d.smoke.forEach(s => G.remove(s)); } st.drops = []; };
  G.eyeOf = e => ({ x: e.x, y: e.y + 1.55, z: e.z });
})();
