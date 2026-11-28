/* Match lifecycle, snapshot/event handling, plane model, frame loop. */
(function () {
  const $ = G.$; let plane = null, raf = 0, fN = 0, fT = 0, underwater = false, ready = false;
  function planeModel() { const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c }); const f = new THREE.Mesh(new THREE.CylinderGeometry(2, 1.6, 22, 12), M(0xdfe6ea)); f.rotation.x = Math.PI / 2; g.add(f); const nose = new THREE.Mesh(new THREE.ConeGeometry(2, 5, 12), M(0xc4161c)); nose.rotation.x = -Math.PI / 2; nose.position.z = -13.5; g.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(34, .5, 5), M(0xc9d1d6)); wing.position.set(0, -.3, 1); g.add(wing); const tail = new THREE.Mesh(new THREE.BoxGeometry(10, .4, 3), M(0xc9d1d6)); tail.position.set(0, .5, 10); g.add(tail); const fin = new THREE.Mesh(new THREE.BoxGeometry(.4, 4.5, 3.4), M(0xc4161c)); fin.position.set(0, 2.6, 10); g.add(fin);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 3, 8), M(0x555b61)); e.rotation.x = Math.PI / 2; e.position.set(s * 9, -.9, -1); g.add(e); } const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, .8, 3), M(0x24415c)); win.position.set(0, 1.1, -7); g.add(win); g.scale.setScalar(.9); return g; }
  G.startMatch = function (msg) {
    const cd = $('cdown'); if (cd) cd.classList.add('hidden');
    const step = (n, f) => { try { return f(); } catch (e) { G.err('start:' + n, e); } };
    if (!G.initRenderer()) { G.fatal && G.fatal('WebGL is not available in this browser.'); return false; }
    if (!ready) { step('icons', () => G.makeIcons()); ready = true; }
    if (G.st) G.stopMatch(true);
    step('world', () => G.buildWorld(msg.seed)); if (!G.world) G.world = TA.buildWorld(msg.seed); G.resetMap && G.resetMap();
    const st = G.st = { playing: true, over: false, you: msg.you, myTeam: 0, char: 0, plane: msg.plane, planeT: msg.planeT, phase: msg.phase, T: msg.time, Trecv: performance.now(), zone: null, alive: 0, sqAlive: 0, spec: false, specId: 0, zoom: 1, zoomA: 1, camH: 1.6, lastSend: 0, lastVeh: 0, lastShot: 0, pickT: {}, cfg: msg.cfg, first: true, ents: new Map(), vehs: new Map(), gren: new Map(),
      me: { x: 0, y: 100, z: 0, vy: 0, yaw: 0, pitch: -.3, air: 0, fallV: 30, plane: true, wasPlane: true, crouch: false, veh: -1, seat: -1, reloadUntil: 0, speed: 0 }, my: { band: 0, energy: 0, helmet: 0, boost: 0, hp: 100, ar: 0, w: [['pistol', 12]], cur: 0, res: [24, 0, 0], ng: 1, med: 0, sc: [0, 0, 0], heal: 0, down: 0, dhp: 0, alive: 1 } };
    st.serverNow = () => st.T + (performance.now() - st.Trecv) / 1000; st.planeLeft = () => st.planeT - st.serverNow();
    st.planePos = () => { const t = Math.max(0, Math.min(st.planeT + 4, st.serverNow())), p = st.plane; return [p.sx + p.dx * p.spd * t, p.sz + p.dz * p.spd * t]; };
    step('actors', () => G.initActors(msg)); const meA = msg.actors.find(a => a.id === msg.you); st.char = meA.c; step('loot', () => { for (const l of msg.loot) G.addLoot(l[0], l[1], l[2], l[3], l[4], l[5], l[6]); }); step('drops', () => { for (const d of msg.drops || []) G.spawnDrop({ id: d[0], x: d[1], z: d[2], el: d[3], fall: d[4] }); });
    step('plane', () => { plane = planeModel(); G.add(plane); }); G.resetPlayer(); try { G.cam.fov = 75; G.cam.updateProjectionMatrix(); } catch (e) {}
    $('hud').classList.remove('hidden'); document.body.classList.remove('menu-open'); $('cdown').classList.add('hidden'); $('result').classList.add('hidden'); $('squadList').innerHTML = ''; $('feed').innerHTML = ''; st.over = false;
    if (G.isTouch) { document.body.classList.add('playing'); } else { $('pauseOv').classList.remove('hidden'); $('pauseT').textContent = 'CLICK TO DROP IN'; }
    G.msg(G.isTouch ? '✈ Tap JUMP to leave the plane' : '✈ Press SPACE to jump from the plane', 4000); Sfx.init(); if (!raf) raf = requestAnimationFrame(frame); return true;
  };
  G.err = function (where, e) { console.error(where, e); const b = $('errbox'); if (b) { b.textContent = '\u26A0 ' + where + ': ' + (e && e.message || e); b.style.display = 'block'; } };
  G.stopMatch = function (silent) { const st = G.st; if (!st) return; st.playing = false; G.exitLock && G.exitLock(); G.clearInput && G.clearInput(); G.clearDrops && G.clearDrops(); if (plane) { G.remove(plane); plane = null; } if (st.ents) for (const e of st.ents.values()) { G.remove(e.ch.root); if (e.tag) G.remove(e.tag); } if (st.vehs) for (const v of st.vehs.values()) G.remove(v.m); if (st.gren) for (const g of st.gren.values()) G.remove(g.m); G.disposeWorld(); Sfx.engine(false);
    G.cam.children.slice().forEach(c => G.cam.remove(c)); G.vm.root = null; G.vm.kind = ''; G.st = null; $('hud').classList.add('hidden'); $('pauseOv').classList.add('hidden'); $('result').classList.add('hidden'); $('scopeOv').classList.remove('on'); document.body.classList.remove('playing'); if (!silent) document.body.classList.add('menu-open'); };
  // ---------- network messages while in a match ----------
  G.onMsg = function (m) {
    const st = G.st; if (!st) return;
    switch (m.t) {
      case 's': snapshot(m); break;
      case 'me': { const my = st.my; Object.assign(my, { band: m.band, energy: m.energy, helmet: m.helmet, boost: m.boost, hp: m.hp, ar: m.ar, w: m.w, cur: m.cur, res: m.res, ng: m.ng, med: m.med, sc: m.sc, heal: m.heal, down: !!m.down, dhp: m.dhp, alive: !!m.alive }); if (st.zoom > 1 && !G.zoomLevels().includes(st.zoom)) st.zoom = 1; if (m.reload > 0 && st.me.reloadUntil < performance.now()) { st.me.reloadUntil = performance.now() + m.reload * 1000; st.me.reloadTotal = m.reload * 1000; } if (!m.reload) st.me.reloadUntil = 0; break; }
      case 'corr': st.me.x = m.x; st.me.y = m.y; st.me.z = m.z; st.me.vy = 0; break;
      case 'dead': { st.my.alive = false; G.msg(m.squadOut ? 'YOUR SQUAD WAS ELIMINATED — #' + m.place : '\u2620 You were eliminated — spectating teammates', 5000); Sfx.down(); if (m.by) st.specId = m.by; if (m.squadOut) setTimeout(() => G.msg('Press ESC to leave, or keep spectating', 4000), 5200); break; }
      case 'end': G.showResult(m); break;
    }
  };
  function snapshot(m) {
    const st = G.st; st.T = m.T != null ? m.T : st.T; st.Trecv = performance.now(); if (m.ph) st.phase = m.ph; st.alive = m.al; st.sqAlive = m.sq; st.zone = m.z; G.applyActors(m.a); G.applyVehs(m.v); G.applyGren(m.g);
    if (st.first && m.a.length) { st.first = false; const e = st.ents.get(st.you), f = e && e.flags; if (e && !(f & 512)) { st.me.plane = false; st.me.wasPlane = false; st.me.x = e.tx; st.me.y = e.ty; st.me.z = e.tz; st.me.air = f & 16 ? 2 : f & 32 ? 1 : 0; st.me.fallV = st.me.air === 2 ? 7 : 30; } }
    if (m.e) for (const e of m.e) event(e);
  }
  const nameOf = id => { const e = G.st.ents.get(id); return e ? e.name.replace(/</g, '') : (id ? '?' : 'the zone'); }, colOf = id => { const e = G.st.ents.get(id); return e ? '#' + G.teamColor(e.team).toString(16).padStart(6, '0') : '#aaa'; };
  const WNAME = ['Pistol', 'SMG', 'Rifle', 'Shotgun', 'Sniper'];
  function event(e) {
    const st = G.st, me = st.me;
    switch (e.e) {
      case 'shot': { if (e.id !== st.you) { const mz = e.o; for (const p of e.p) { G.tracer(mz, p); G.spark(p); } G.flashAt(mz[0], mz[1], mz[2], .4); Sfx.shot(e.w, Math.hypot(mz[0] - me.x, mz[2] - me.z)); const en = st.ents.get(e.id); if (en) en.fire = 1; } else if (e.hit) { let head = 0; for (const h of e.hit) if (h[2]) head = 1; G.hitConfirm(head); } break; }
      case 'hurt': if (e.id === st.you) { const s = st.ents.get(e.by); if (s) G.hitIndicator(s.x, s.z); else { $('dmg').style.opacity = .5; setTimeout(() => $('dmg').style.opacity = 0, 150); } Sfx.hurt(); } break;
      case 'kill': { const w = e.z ? 'the zone' : '', k = e.k ? `<b style="color:${colOf(e.k)}">${nameOf(e.k)}</b>` : '<b>the zone</b>', v = `<b style="color:${colOf(e.v)}">${nameOf(e.v)}</b>`; G.feed(`${k} \u2192 ${v}${e.h ? ' \u{1F3AF}' : ''}`, e.k === st.you ? '#ff8a2b' : e.v === st.you ? '#ff4d5e' : ''); if (e.k === st.you && e.v !== st.you) G.msg('Eliminated ' + nameOf(e.v), 1800); const ve = st.ents.get(e.v); if (ve) ve.dead = true; break; }
      case 'down': G.feed(`<b style="color:${colOf(e.id)}">${nameOf(e.id)}</b> was knocked down`, '#ff4d5e'); if (e.id === st.you) { G.msg('You are DOWN — a teammate can revive you', 4000); Sfx.down(); } break;
      case 'revived': G.feed(`<b>${nameOf(e.by)}</b> revived <b>${nameOf(e.id)}</b>`, '#43e08a'); if (e.id === st.you) G.msg('You were revived!', 2000); break;
      case 'boom': G.explosion(e.x, e.y, e.z, e.r || 8); break;
      case 'loot': { const l = G.loot[e.i]; if (l) { l.on = false; l.m.visible = false; } break; }
      case 'drop': { const it = e.it; G.addLoot(it[0], it[1], it[2], it[3], it[4], 1, 0); break; }
      case 'land': if (e.id !== st.you) { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < 60) Sfx.land(3); } break;
      case 'jump': if (e.id === st.you) { G.msg('Steer with WASD — SPACE opens the parachute', 3000); } break;
      case 'reload': if (e.id !== st.you) { const en = st.ents.get(e.id); if (en && Math.hypot(en.x - me.x, en.z - me.z) < 30) Sfx.reload(2); } break;
      case 'enter': if (e.id === st.you) Sfx.click(); break;
      case 'airdrop': G.spawnDrop(e); G.msg('\u2708 AIRDROP incoming — check the map!', 4000); Sfx.plane(1); break;
      case 'adland': G.msg('Airdrop landed — red smoke!', 3000); break;
      case 'zone': G.msg(e.st === 'shrink' ? '\u26A0 The safe zone is shrinking!' : 'New safe zone marked on the map', 3000); break;
      case 'phase': if (e.p === 'battle') G.msg('The battle begins!', 2500); break;
      case 'sqout': G.feed(`<b>${e.tm === st.myTeam ? 'Your squad' : 'Squad ' + (e.tm + 1)}</b> eliminated — #${e.place}`, '#ffc83d'); break;
      case 'cmd': if (e.tm === st.myTeam) { /* local msg shown when issuing */ } break;
    }
  }
  // ---------- frame ----------
  function frame(t) {
    raf = requestAnimationFrame(frame); const st = G.st; if (!st || !st.playing) return; const dt = Math.min(.05, (t - (frame.l || t)) / 1000); frame.l = t;
    try { G.updatePlayer(dt, t); G.updateActors(dt, t); } catch (e) { if (!frame.eN || frame.eN < 3) { frame.eN = (frame.eN || 0) + 1; G.err('frame', e); } }
    if (plane) { const show = st.phase === 'plane' || st.serverNow() < st.planeT + 3, p = st.planePos(), pl = st.plane; plane.visible = show; plane.position.set(p[0], pl.y + 2, p[1]); plane.rotation.y = Math.atan2(-pl.dx, -pl.dz); }
    const cam = G.cam, me = st.me; G.updateLoot(t, cam.position.x, cam.position.z); G.updateFx(dt); G.updateZone(st.zone, st.phase, dt); G.updateDrops(t); G.frameBase(t, dt, cam.position.x, cam.position.y, cam.position.z);
    const uw = cam.position.y < TA.WL && Math.abs(cam.position.z - TA.RZ) < 7.3 && Math.abs(cam.position.x) < TA.W - 3; if (uw !== underwater) { underwater = uw; st.underwater = uw; if (uw) G.setFog(0x1f6f86, .5, 20); else G.setFog(G.FOGC, G.Q.view * .35, G.Q.view); }
    G.updateHud(t); G.render();
    fN++; if (t - fT > 1000) { const fps = Math.round(fN * 1000 / (t - fT)); fN = 0; fT = t; if (G.showFps) $('fps').textContent = fps + ' FPS'; if (t > 4000) { const p = G.getPR(); if (fps < 28 && p > .55) G.setPR(p - .1); else if (fps > 57 && p < 1) G.setPR(Math.min(1, p + .05)); } }
  }
})();
