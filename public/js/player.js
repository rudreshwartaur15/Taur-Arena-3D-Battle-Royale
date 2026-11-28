/* Local player: input (keyboard/mouse/touch), physics, parachute, combat, scopes/ADS, viewmodel, cameras. */
(function () {
  const $ = G.$, W = TA.WEAPONS, WK = ['pistol', 'smg', 'ar', 'shotgun', 'sniper'], isTouch = G.isTouch;
  const keys = {}, mv = { x: 0, y: 0 }; let firing = false, wantJump = false, fireLatch = false, locked = false, fb = false, fbOn = false, dragging = false, started = false, sensK = 1, adsHeld = false, adsToggle = false, lastMouse = 0, useHeld = false;
  try { const v = parseFloat(localStorage.getItem('taurSens')); if (v >= .2 && v <= 3) sensK = v; } catch (e) {}
  G.setSens = v => { sensK = v; try { localStorage.setItem('taurSens', v); } catch (e) {} }; G.getSens = () => sensK;
  G.input = { keys, mv, get firing() { return firing; } };
  const active = () => G.st && G.st.playing && (isTouch || locked || fbOn);
  G.inputActive = active;
  // ---------- pointer lock / pause ----------
  const cvEl = () => G.ren.domElement;
  G.requestPlay = function () { if (isTouch) { started = true; document.body.classList.add('playing'); $('pauseOv').classList.add('hidden'); return; } if (fb) { fbOn = true; enter(); return; } const c = cvEl(); try { const p = c.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { c.requestPointerLock(); } catch (e) { fbFail(); } }); } catch (e) { try { c.requestPointerLock(); } catch (e2) { fbFail(); } } setTimeout(() => { if (!locked && !fbOn && G.st && G.st.playing && !fb) fbFail(); }, 800); };
  function fbFail() { fb = true; document.body.classList.add('fb'); $('pauseT').textContent = 'DRAG-TO-LOOK MODE'; } function enter() { started = true; $('pauseOv').classList.add('hidden'); document.body.classList.add('playing'); Sfx.init(); }
  function leave() { fbOn = false; clearInput(); document.body.classList.remove('playing'); if (G.st && G.st.playing && !G.st.over) { $('pauseOv').classList.remove('hidden'); $('pauseT').textContent = 'PAUSED'; } }
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cvEl(); if (locked) enter(); else if (was) leave(); });
  function clearInput() { for (const k in keys) keys[k] = 0; firing = false; dragging = false; mv.x = mv.y = 0; wantJump = false; adsHeld = false; if (G.st && G.st.me) setRevive(false); }
  G.clearInput = clearInput; G.exitLock = () => { try { document.exitPointerLock(); } catch (e) {} fbOn = false; started = false; document.body.classList.remove('playing'); };
  // ---------- keyboard ----------
  addEventListener('keydown', e => { if (!active() || e.target.tagName === 'INPUT') return; if (e.code === 'Escape' && fbOn) { leave(); return; } if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; const me = G.st.me;
    switch (e.code) { case 'KeyG': throwNade(); break; case 'KeyR': reload(); break; case 'KeyH': Net.send({ t: 'heal' }); break; case 'KeyF': useVehicle(); break; case 'KeyE': useAction(true); break; case 'Space': if (me.plane) jumpPlane(); else if (me.air === 1) deployChute(); else wantJump = true; break;
      case 'Digit1': case 'Digit2': case 'Digit3': switchTo(+e.code.slice(5) - 1); break; case 'KeyQ': switchTo((G.st.my.cur + 1) % G.st.my.w.length); break; case 'KeyB': cycleScope(); break; case 'KeyC': me.crouch = !me.crouch; if (me.crouch) me.prone = false; break; case 'KeyZ': me.prone = !me.prone; if (me.prone) me.crouch = false; break; case 'KeyJ': Net.send({ t: 'boost' }); break; case 'Digit7': cmd('follow'); break; case 'Digit8': cmd('hold'); break; case 'Digit9': cmd('attack'); break; case 'Digit0': cmd('regroup'); break; } });
  addEventListener('keyup', e => { keys[e.code] = 0; if (e.code === 'KeyE') setRevive(false); });
  addEventListener('blur', clearInput); document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
  addEventListener('wheel', e => { if (!active()) return; switchTo((G.st.my.cur + (e.deltaY > 0 ? 1 : G.st.my.w.length - 1)) % G.st.my.w.length); });
  // ---------- mouse ----------
  const fromTouch = e => isTouch || (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents);
  addEventListener('contextmenu', e => { if (!isTouch) e.preventDefault(); });
  addEventListener('mousedown', e => { if (fromTouch(e) || !G.st || !G.st.playing || (e.target.closest && e.target.closest('button,input,select,#cmdbar'))) return;
    if (!active()) { if (e.button === 0) G.requestPlay(); return; } if (locked) { if (e.button === 0) { firing = true; if (G.st.spec) cycleSpec(); } else if (e.button === 2) adsHeld = true; } else { if (e.button === 0) dragging = true; else if (e.button === 2) firing = true; } });
  addEventListener('mouseup', e => { if (fromTouch(e)) return; if (locked) { if (e.button === 0) { firing = false; fireLatch = false; } else if (e.button === 2) adsHeld = false; } else { if (e.button === 0) dragging = false; if (e.button === 2) firing = false; } });
  addEventListener('mousemove', e => { if (isTouch || !(locked || (fbOn && dragging)) || !G.st) return; const dx = e.movementX || 0, dy = e.movementY || 0; if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return; const me = G.st.me, k = .0022 * sensK * (G.fovK || 1); me.yaw -= dx * k; me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - dy * k)); lastMouse = performance.now(); });
  // ---------- touch ----------
  let joyId = null, jx = 0, jy = 0, lookId = null, lx = 0, ly = 0; const knob = $('knob');
  if (isTouch) { document.body.classList.add('touch');
    $('joy').addEventListener('pointerdown', e => { joyId = e.pointerId; jx = e.clientX; jy = e.clientY; knob.classList.add('on'); knob.style.left = jx - 45 + 'px'; knob.style.top = jy - 45 + 'px'; });
    $('look').addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; });
    addEventListener('pointermove', e => { if (!G.st || !G.st.me) return; if (e.pointerId === joyId) { let dx = (e.clientX - jx) / 45, dy = (e.clientY - jy) / 45; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } mv.x = dx; mv.y = dy; knob.style.transform = `translate(${dx * 30}px,${dy * 30}px)`; } else if (e.pointerId === lookId) { const me = G.st.me, k = .006 * sensK * (G.fovK || 1); me.yaw -= (e.clientX - lx) * k; me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - (e.clientY - ly) * k)); lx = e.clientX; ly = e.clientY; } });
    const up = e => { if (e.pointerId === joyId) { joyId = null; mv.x = mv.y = 0; knob.classList.remove('on'); knob.style.transform = ''; } if (e.pointerId === lookId) lookId = null; if (e.target && e.target.id === 'fire') { firing = false; fireLatch = false; } if (e.target && e.target.id === 'tAds') adsHeld = false; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    const tb = (id, fn, release) => { $(id).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); }); if (release) $(id).addEventListener('pointerup', release); };
    tb('fire', () => { firing = true; }); tb('jump', () => { const me = G.st.me; if (me.plane) jumpPlane(); else if (me.air === 1) deployChute(); else wantJump = true; }); tb('bomb', throwNade); tb('tAds', () => { adsHeld = true; }); tb('tRel', reload); tb('tCrouch', () => { const me = G.st.me; if (!me.crouch && !me.prone) me.crouch = true; else if (me.crouch) { me.crouch = false; me.prone = true; } else me.prone = false; }); tb('tBoost', () => Net.send({ t: 'boost' })); tb('tUse', () => { if (G.st.me.veh >= 0) useVehicle(); else if (downMate()) useAction(true); else if (nearVeh()) useVehicle(); else useAction(true); }, () => setRevive(false)); tb('tHeal', () => Net.send({ t: 'heal' })); tb('tSwap', () => switchTo((G.st.my.cur + 1) % G.st.my.w.length)); tb('tScope', cycleScope); tb('tCmd', () => $('cmdbar').classList.toggle('on')); }
  document.querySelectorAll('#cmdbar button').forEach(b => b.addEventListener('click', () => cmd(b.dataset.cmd)));
  // ---------- actions ----------
  const my = () => G.st.my;
  function cmd(c) { Net.send({ t: 'cmd', c }); G.msg('Squad: ' + c.toUpperCase(), 1200); }
  function switchTo(i) { const m = my(); if (i < 0 || i >= m.w.length || i === m.cur) return; m.cur = i; G.vm.swap = 1; Net.send({ t: 'wpn', i }); Sfx.click(); }
  function reload() { const m = my(), s = m.w[m.cur]; if (!s || G.st.me.reloadUntil > performance.now()) return; const w = W[s[0]]; if (s[1] >= w.mag) return; const res = m.res[{ light: 0, heavy: 1, shell: 2 }[w.ammo]]; if (res <= 0) { G.msg('No ammo', 800); return; } G.st.me.reloadUntil = performance.now() + w.reload * 1000; G.st.me.reloadTotal = w.reload * 1000; Sfx.reload(w.idx); Net.send({ t: 'reload' }); }
  function throwNade() { const me = G.st.me, m = my(); if (m.ng < 1 || me.air || me.plane || me.veh >= 0 || m.down) return; const d = fwd(me); Net.send({ t: 'nade', v: [d[0] * 14, d[1] * 14 + 4, d[2] * 14] }); m.ng--; Sfx.jump(); }
  function jumpPlane() { Net.send({ t: 'jump' }); } function deployChute() { const me = G.st.me; me.air = 2; me.fallV = 7; Net.send({ t: 'chute' }); Sfx.chute(); }
  function nearVeh() { const me = G.st.me; let b = null, bd = 5; for (const v of G.st.vehs.values()) { if (v.wreck) continue; const d = Math.hypot(v.x - me.x, v.z - me.z); if (d < bd) { bd = d; b = v; } } return b; }
  function useVehicle() { const me = G.st.me; if (me.veh >= 0 || nearVeh()) Net.send({ t: 'use' }); }
  let reviveOn = 0; function setRevive(on, id) { if (on) { if (reviveOn !== id) { reviveOn = id; Net.send({ t: 'revive', on: 1, id }); } } else if (reviveOn) { reviveOn = 0; Net.send({ t: 'revive', on: 0 }); } }
  const lootNear = r => { const me = G.st.me; let best = null, bd = r; for (const l of G.loot) { if (!l || !l.on) continue; const d = Math.hypot(l.x - me.x, l.z - me.z); if (d < bd && Math.abs(l.y - me.y) < 2.4) { bd = d; best = l; } } return best; };
  function useAction(press) { const me = G.st.me; if (me.air || me.plane || me.veh >= 0) return; const dn = downMate(); if (dn) { setRevive(true, dn.id); return; } const l = lootNear(2.5); if (l) { Net.send({ t: 'pick', id: l.id }); Sfx.pickup(); } }
  function downMate() { const st = G.st, me = st.me; for (const e of st.ents.values()) if (e.team === st.myTeam && e.id !== st.you && e.down && !e.dead && Math.hypot(e.x - me.x, e.z - me.z) < 2.8) return e; return null; }
  G.downMate = downMate; G.nearVeh = nearVeh; G.lootNear = lootNear;
  function zoomLevels() { const m = my(), z = [1]; if (m.sc[0]) z.push(2); if (m.sc[1]) z.push(4); if (m.sc[2]) z.push(8); return z; }
  function cycleScope() { const z = zoomLevels(); const i = z.indexOf(G.st.zoom); G.st.zoom = z[(i + 1) % z.length]; G.msg('Scope ' + G.st.zoom + 'x', 800); Sfx.click(); }
  G.zoomLevels = zoomLevels;
  function fwd(me) { const cp = Math.cos(me.pitch); return [-Math.sin(me.yaw) * cp, Math.sin(me.pitch), -Math.cos(me.yaw) * cp]; }
  // ---------- viewmodel ----------
  G.vm = { g: null, kind: '', kick: 0, swap: 0, bob: 0, root: null };
  function setVM(kind, zoom) { const vm = G.vm; if (vm.root) { G.cam.remove(vm.root); vm.root = null; } vm.kind = kind; vm.key = kind ? kind + '|' + (zoom || 1) : ''; if (!kind) return; const root = new THREE.Group(), g = Models.weapon(kind), O = Models.OUTFITS[G.st.char % 6];
    root.add(g); g.rotation.y = 0; vm.sy = g.userData.sightY || .1; if (zoom > 1 && kind !== 'pistol') { const sc = Models.pickup('scope' + zoom); sc.rotation.set(0, 0, 0); sc.scale.setScalar(.5); sc.position.set(0, vm.sy + .05, -.05); g.add(sc); vm.sy += .085; } const hand = new THREE.Mesh(new THREE.SphereGeometry(.04, 8, 6), new THREE.MeshLambertMaterial({ color: O.skin })); hand.position.set(0, -.05, .02); root.add(hand);
    const fa = new THREE.Mesh(new THREE.BoxGeometry(.075, .075, .5), new THREE.MeshLambertMaterial({ color: O.shirt })); fa.position.set(.02, -.12, .3); fa.rotation.x = -.25; root.add(fa); const hand2 = hand.clone(); hand2.position.set(-.01, -.03, -.28); root.add(hand2); const fa2 = fa.clone(); fa2.position.set(-.1, -.15, -.05); fa2.rotation.set(-.2, -.35, 0); fa2.scale.z = 1.2; root.add(fa2);
    root.traverse(o => { if (o.isMesh) o.renderOrder = 5; }); vm.root = root; G.cam.add(root); }
  // ---------- per-frame local update ----------
  G.updatePlayer = function (dt, t) {
    const st = G.st, me = st.me, m = st.my, ent = st.ents.get(st.you), world = G.world; if (!ent) return;
    const inPlane = !!(ent.flags & 512);
    if (inPlane !== me.plane) { me.plane = inPlane; if (!inPlane && me.wasPlane) { /* ejected/jumped: take over from server position */ me.x = ent.tx; me.y = ent.ty; me.z = ent.tz; me.air = 1; me.fallV = 30; me.vy = 0; Sfx.jump(); } me.wasPlane = inPlane || me.wasPlane; }
    if (ent.veh >= 0 && me.veh < 0) { me.veh = ent.veh; me.seat = ent.seat; G.msg(me.seat === 0 ? 'Driving — WASD, Space = handbrake, F = exit' : 'Passenger — F to exit', 2200); }
    if (ent.veh < 0 && me.veh >= 0) { me.veh = -1; me.x = ent.tx; me.y = ent.ty; me.z = ent.tz; me.vy = 0; }
    me.down = m.down; me.dead = !m.alive;
    const on = active() || (isTouch && st.playing);
    if (!m.alive) { G.spectate(dt); return; } st.spec = false;
    if (me.plane) { const p = st.planePos(); me.x = p[0]; me.z = p[1]; me.y = st.plane.y; if (on) { /* look around from plane */ } return planeCam(p); }
    let ix = mv.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), iy = mv.y + (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0); if (!on) { ix = iy = 0; } const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
    G.fpv = !(me.veh >= 0) && !m.down;
    if (me.veh >= 0) { vehDrive(ix, iy, dt); } else {
      const ads = adsHeld || adsToggle, zoom = st.zoom, wk = m.w[m.cur] ? m.w[m.cur][0] : null; me.ads = ads && !me.air && !m.down;
      const sw0 = TA.groundY(me.x, me.z) < TA.SWIM_Y && me.y <= TA.SWIM_Y + .3; let sp = me.air === 1 ? 18 : me.air === 2 ? 12 : m.down ? 1.3 : sw0 ? 3 : me.y < TA.WL ? 4.5 : 7; if (me.crouch && !me.air) sp *= .55; if (me.prone && !me.air) sp *= .3; if (m.boost > 0) sp *= 1.12; if (me.ads) sp *= .65; if (!me.air && wk === 'sniper') sp *= .95;
      const c = Math.cos(me.yaw), sn = Math.sin(me.yaw); let vx = (ix * c + iy * sn) * sp, vz = (-ix * sn + iy * c) * sp;
      if (me.air === 2 && me.y < 60) { /* parachute steering already applied */ } if (me.air === 1 && me.y < 52) { deployChute(); }
      if (me.air) { me.fallV = me.air === 1 ? 30 : 7; if (me.air === 1) { me.pitch = Math.max(me.pitch, -1.45); } }
      TA.stepActor(world, me, vx, vz, dt, (wantJump || keys.Space) && !m.down && !me.air && on, !!keys.KeyC && !me.air); wantJump = false;
      if (me.landed) { Sfx.land(Math.abs(me.vy)); ent.ch.land = 1; G.cam.position.y -= .15; if (me.air === 0 && st.wasAir) {} }
      st.wasAir = me.air; if (!me.air && me.air !== st.lastAir) st.lastAir = me.air; const spd = Math.hypot(vx, vz); me.speed = spd; if (spd > 1 && !me.air && !me.swim) Sfx.step(spd, false); else if (spd > 1 && me.swim) Sfx.step(spd, true);
      // pick-ups (auto for consumables / free weapon slot)
      for (const l of G.loot) { if (!l || !l.on || me.air) continue; if (Math.abs(l.x - me.x) > 1.7 || Math.abs(l.z - me.z) > 1.7 || Math.abs(l.y - me.y) > 2.2) continue; if (st.pickT[l.id] > t) continue; const w = W[l.k]; if (w && m.w.length >= 3 && !m.w.some(s => s[0] === l.k)) continue; if (l.k === 'armor' && m.ar >= 100) continue; if (l.k === 'medkit' && m.med >= 5) continue; if (l.k.startsWith('scope') && m.sc[{ scope2: 0, scope4: 1, scope8: 2 }[l.k]]) continue; if (l.k === 'grenade' && m.ng >= 6) continue; if (l.k === 'bandage' && m.band >= 10) continue; if (l.k === 'energy' && m.energy >= 5) continue; if (l.k === 'helmet' && m.helmet >= 3) continue; st.pickT[l.id] = t + 700; Net.send({ t: 'pick', id: l.id }); Sfx.pickup(); }
      if (m.down) setRevive(false); else if (reviveOn && !keys.KeyE && !(isTouch && reviveOn)) setRevive(false);
      combat(dt, t, ads, wk); cameraFP(dt, t, ads, wk);
    }
    // network position (20 Hz)
    if (me.veh < 0 && t - st.lastSend > 50) { st.lastSend = t; Net.send({ t: 'in', x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), pitch: +me.pitch.toFixed(3), c: me.crouch ? 1 : 0, p: me.prone ? 1 : 0, a: me.ads ? 1 : 0, sw: me.swim ? 1 : 0, ar: me.air || 0 }); }
    // prompts
    let pr = ''; if (!me.air && me.veh < 0 && !m.down) { const dn = downMate(), l = lootNear(2.5), v = nearVeh(); if (dn) pr = (isTouch ? '[Hold USE]' : '[Hold E]') + ' Revive ' + dn.name + (dn.rev > 0 ? ' ' + Math.round(dn.rev * 100) + '%' : '') + (m.med > 0 ? (isTouch ? '  |  [+] Medkit = instant' : '  |  [H] Medkit = instant') : ''); else if (v) pr = (isTouch ? '[USE]' : '[F]') + ' Enter ' + TA.VEH[v.type].name; else if (l) pr = (isTouch ? '[USE]' : '[E]') + ' ' + G.itemName(l.k); } else if (me.veh >= 0) pr = isTouch ? '[USE] Exit' : '[F] Exit vehicle'; if (me.air === 1) pr = isTouch ? '[JUMP] Open parachute' : '[SPACE] Open parachute'; G.setPrompt(pr);
  };
  function vehDrive(ix, iy, dt) {
    const st = G.st, me = st.me, v = st.vehs.get(me.veh); if (!v) return; me.x = v.x; me.y = v.y; me.z = v.z; me.crouch = false; me.prone = false; me.ads = false;
    if (me.seat === 0 && st.playing && (active() || isTouch)) { if (performance.now() - st.lastVeh > 50) { st.lastVeh = performance.now(); Net.send({ t: 'veh', th: Math.max(-1, Math.min(1, -iy)), st: Math.max(-1, Math.min(1, ix)), br: keys.Space ? 1 : 0 }); } }
    const idle = performance.now() - lastMouse > 1800; if (idle && Math.abs(v.spd) > 2) { let d = (v.h + Math.PI) - me.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; me.yaw += d * Math.min(1, dt * 2.2); me.pitch += (-.22 - me.pitch) * Math.min(1, dt * 2); }
    const dist = v.type === 'truck' ? 10 : 7.5, cp = Math.cos(me.pitch), cx = v.x + Math.sin(me.yaw) * cp * dist, cz = v.z + Math.cos(me.yaw) * cp * dist, cy = v.y + 2.6 - Math.sin(me.pitch) * dist;
    G.cam.position.set(cx, Math.max(cy, TA.groundY(cx, cz) + .8), cz); G.cam.rotation.set(-.12 + me.pitch * .3, me.yaw, 0); G.setFov(75 + Math.min(18, Math.abs(v.spd) * .5)); Sfx.engine(true, Math.min(1, Math.abs(v.spd) / TA.VEH[v.type].max), v.type);
    G.vehHud(v); G.fpv = false; setVM(''); st.lastAir = 0;
  }
  function planeCam(p) { const me = G.st.me; G.cam.position.set(p[0], G.st.plane.y + 4, p[1]); G.cam.rotation.set(me.pitch, me.yaw, 0); G.setFov(75); G.fpv = false; setVM(''); }
  function cameraFP(dt, t, ads, wk) {
    const st = G.st, me = st.me, m = st.my, cam = G.cam, vm = G.vm; Sfx.engine(false);
    const bob = me.speed > 1 && !me.air ? Math.sin(t / 130) * .02 * Math.min(1, me.speed / 7) : 0, h = m.down ? .5 : me.prone ? .45 : me.crouch ? 1.15 : 1.6;
    st.camH += (h - st.camH) * Math.min(1, dt * 12); G.shake = Math.max(0, (G.shake || 0) - dt * 1.5); const sh = G.shake || 0;
    cam.position.set(me.x + (Math.random() - .5) * sh * .3, me.y + st.camH + bob + (me.swim ? Math.sin(t / 400) * .05 : 0), me.z + (Math.random() - .5) * sh * .3); cam.rotation.set(me.pitch + (Math.random() - .5) * sh * .05, me.yaw, me.air === 2 ? Math.sin(t / 700) * .04 : 0);
    let z = st.zoom; if (wk === 'sniper' && z < 2) z = 2; st.zoomA += ((ads ? z : 1) - st.zoomA) * Math.min(1, dt * 14); const fov = 2 * Math.atan(Math.tan(75 * Math.PI / 360) / (1 + (st.zoomA - 1) * 1)) * 180 / Math.PI; G.setFov(Math.max(5, fov)); G.fovK = Math.tan(fov * Math.PI / 360) / Math.tan(75 * Math.PI / 360);
    const scoped = ads && z >= 2 && st.zoomA > 1 + (z - 1) * .75; $('scopeOv').classList.toggle('on', scoped); $('scopeOv').style.setProperty('--r', (z >= 8 ? 47 : z >= 4 ? 44 : 39) + 'vmin'); $('scopeX').textContent = z + 'x'; $('cross').classList.toggle('hide', scoped || m.down); $('cross').classList.toggle('ads', ads);
    const vk = wk ? wk + '|' + (st.zoom || 1) : ''; if (vk !== vm.key && !me.air && !m.down) setVM(wk, st.zoom); if (me.air || m.down) { if (vm.key) setVM(''); }
    if (vm.root) { vm.root.visible = !scoped; vm.kick *= Math.max(0, 1 - dt * 14); vm.swap = Math.max(0, vm.swap - dt * 4); const rl = me.reloadUntil > t ? 1 - (me.reloadUntil - t) / me.reloadTotal : 0, rd = rl > 0 ? Math.sin(rl * Math.PI) : 0, a = ads ? 1 : 0, g = vm.root;
      const tx = .17 * (1 - a) + .0 * a + Math.sin(t / 260) * .004 * (me.speed > 1 ? 1 : 0), ty = -.19 * (1 - a) - (vm.sy || .1) * a + bob * .6 - vm.swap * .25 - rd * .12, tz = -.4 + vm.kick * .09 + a * .08;
      g.position.set(tx, ty, tz); g.rotation.set(vm.kick * .12 + rd * .7 - vm.swap * .5, -.04 * (1 - a) + rd * .2, rd * -.4); }
    ent_hide();
  }
  function ent_hide() { const e = G.st.ents.get(G.st.you); if (e) e.ch.root.visible = false; }
  // ---------- combat ----------
  function combat(dt, t, ads, wk) {
    const st = G.st, me = st.me, m = st.my; if (me.air || m.down || !wk || me.veh >= 0) return; const w = W[wk], s = m.w[m.cur]; if (me.reloadUntil > t) return;
    if (!firing) { fireLatch = false; return; } if (!w.auto && fireLatch) return; if (t - st.lastShot < w.cd * 1000 * .95) return;
    if (s[1] <= 0) { if (!fireLatch) { Sfx.empty(); reload(); } fireLatch = true; return; } fireLatch = true; st.lastShot = t; s[1]--;
    const d = fwd(me), o = [me.x, me.y + 1.55, me.z]; Net.send({ t: 'fire', o, d, ads: ads ? 1 : 0 });
    // local cosmetic: tracer + sparks + sound + recoil
    const sp = w.spread * (ads ? .55 : 1); let end = TA.rayWorld(G.world, o[0], o[1], o[2], d[0], d[1], d[2], Math.min(w.range, 200)); const e = [o[0] + d[0] * end, o[1] + d[1] * end, o[2] + d[2] * end]; const mz = [o[0] + d[0] * .9 - Math.cos(me.yaw) * -.15, o[1] - .12, o[2] + d[2] * .9]; G.tracer(mz, e); if (end < Math.min(w.range, 200) - .5) G.spark(e); G.flashAt(mz[0], mz[1], mz[2], .45);
    G.vm.kick = 1; me.pitch += w.rec * (ads ? .6 : 1) * (.8 + Math.random() * .4); me.yaw += (Math.random() - .5) * w.rec * .5; Sfx.shot(w.idx, 0); G.shake = Math.max(G.shake || 0, w.idx === 3 || w.idx === 4 ? .35 : .08); const me_e = st.ents.get(st.you); if (me_e) me_e.fire = 1;
  }
  G.hitConfirm = head => { const h = $('hitm'); h.className = 'on' + (head ? ' head' : ''); Sfx.hit(); setTimeout(() => h.className = '', 120); };
  // ---------- spectate ----------
  G.spectate = function (dt) {
    const st = G.st; st.spec = true; G.fpv = false; setVM(''); let tg = st.ents.get(st.specId); if (!tg || tg.dead || tg.ty > 190) { tg = null; for (const e of st.ents.values()) if (e.team === st.myTeam && !e.dead && e.id !== st.you && e.ty < 190) { tg = e; break; } if (!tg) for (const e of st.ents.values()) if (!e.dead && e.ty < 190) { tg = e; break; } if (tg) st.specId = tg.id; }
    $('scopeOv').classList.remove('on'); Sfx.engine(false); if (!tg) return; const me = st.me, cp = Math.cos(me.pitch), d = 4.5; const cx = tg.x + Math.sin(me.yaw) * cp * d, cz = tg.z + Math.cos(me.yaw) * cp * d; G.cam.position.set(cx, Math.max(tg.y + 2 - Math.sin(me.pitch) * d, TA.groundY(cx, cz) + .5), cz); G.cam.rotation.set(me.pitch, me.yaw, 0); G.setFov(75); G.setPrompt('Spectating ' + tg.name + (isTouch ? '' : ' — click to switch'));
  };
  function cycleSpec() { const st = G.st, l = [...st.ents.values()].filter(e => !e.dead && e.ty < 190); if (!l.length) return; const i = l.findIndex(e => e.id === st.specId); st.specId = l[(i + 1) % l.length].id; }
  G.resetPlayer = function () { const me = G.st.me; me.x = me.z = 0; me.y = 100; me.vy = 0; me.yaw = 0; me.pitch = -.3; me.air = 0; me.plane = true; me.wasPlane = true; me.crouch = false; me.veh = -1; me.reloadUntil = 0; me.prone = false; adsToggle = false; setVM(''); clearInput(); };
  G.firingNow = () => firing;
})();
