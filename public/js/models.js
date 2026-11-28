/* Original procedural 3D models (no external assets): humanoid characters, weapons, pickups, vehicles, and icon rendering. */
const Models = (function () {
  const mats = {}, geos = {};
  const M = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); return mats[k] || (mats[k] = new THREE.MeshLambertMaterial(Object.assign({ color: c }, o || {}))); };
  const G = (t, ...a) => { const k = t + a.join(','); return geos[k] || (geos[k] = new THREE[t + 'Geometry'](...a)); };
  function add(p, g, m, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); if (rx || ry || rz) o.rotation.set(rx || 0, ry || 0, rz || 0); p.add(o); return o; }
  const bx = (p, w, h, d, c, x, y, z, rx, ry, rz) => add(p, G('Box', w, h, d), M(c), x, y, z, rx, ry, rz);
  const cy = (p, rt, rb, h, c, x, y, z, rx, ry, rz, seg) => add(p, G('Cylinder', rt, rb, h, seg || 10), M(c), x, y, z, rx, ry, rz);
  const sp = (p, r, c, x, y, z, sx, sy, sz) => { const o = add(p, G('Sphere', r, 12, 9), M(c), x, y, z); if (sx) o.scale.set(sx, sy, sz); return o; };
  const grp = p => { const g = new THREE.Group(); if (p) p.add(g); return g; };

  // ================= CHARACTERS =================
  const OUTFITS = [
    { name: 'Ranger',   skin: 0xe0b48c, shirt: 0x4a6b3a, pants: 0x3b3f2e, boots: 0x2b2118, hat: 'cap',     hatc: 0x4a6b3a, vest: 0x2f3a28, hair: 0x2b1d14 },
    { name: 'Urban',    skin: 0xc68642, shirt: 0x2f4f7f, pants: 0x20242c, boots: 0x111111, hat: 'beanie',  hatc: 0xb03030, vest: 0x303030, hair: 0x111111 },
    { name: 'Desert',   skin: 0xf1c27d, shirt: 0xb39463, pants: 0x8a7650, boots: 0x4a3a22, hat: 'helmet',  hatc: 0x8a7650, vest: 0x5e5238, hair: 0x5a3b1a },
    { name: 'Shadow',   skin: 0x8d5524, shirt: 0x1d1d22, pants: 0x14141a, boots: 0x0a0a0a, hat: 'hood',    hatc: 0x1d1d22, vest: 0x2a2a33, hair: 0x0a0a0a },
    { name: 'Arctic',   skin: 0xffdbac, shirt: 0xdfe6ea, pants: 0x9aa7b0, boots: 0x4a5560, hat: 'helmet',  hatc: 0xe8eef2, vest: 0x7d8a94, hair: 0xc9a66b },
    { name: 'Crimson',  skin: 0xe5b887, shirt: 0x8e1f2a, pants: 0x2a2a2a, boots: 0x1a1010, hat: 'cap',     hatc: 0x111111, vest: 0x3a1015, hair: 0x6b2a12 }
  ];
  function character(oi, teamColor) {
    const o = OUTFITS[oi % OUTFITS.length], root = grp(), S = M(o.skin), SH = M(o.shirt), PA = M(o.pants), BO = M(o.boots), ch = { root, o };
    const hips = ch.hips = grp(root); hips.position.y = .95;
    bx(hips, .36, .2, .22, o.pants, 0, 0, 0);                                        // pelvis
    const spine = ch.spine = grp(hips); spine.position.y = .08;
    const tor = add(spine, G('Cylinder', .21, .17, .52, 12), SH, 0, .3, 0); tor.scale.z = .62;       // torso (tapered)
    bx(spine, .44, .14, .24, o.shirt, 0, .52, 0);                                              // shoulders
    const vest = bx(spine, .4, .38, .27, o.vest, 0, .34, 0); ch.vest = vest;                   // tactical vest
    bx(spine, .1, .12, .05, 0x222222, -.1, .26, -.15); bx(spine, .1, .12, .05, 0x222222, .1, .26, -.15); // pouches
    bx(spine, .43, .06, .26, 0x222222, 0, .12, 0);                                               // belt
    const band = ch.band = bx(spine, .1, .09, .27, teamColor || 0xffffff, .27, .42, 0);        // team armband
    const neck = cy(spine, .06, .07, .1, o.skin, 0, .62, 0, 0, 0, 0, 8);
    const head = ch.head = grp(spine); head.position.y = .76;
    sp(head, .13, o.skin, 0, 0, 0, .9, 1.08, 1); bx(head, .05, .04, .05, o.skin, 0, -.02, -.13);  // head + nose
    bx(head, .03, .02, .02, 0x111111, -.05, .03, -.12); bx(head, .03, .02, .02, 0x111111, .05, .03, -.12); // eyes
    sp(head, .03, o.skin, -.12, 0, 0); sp(head, .03, o.skin, .12, 0, 0);                         // ears
    if (o.hat === 'cap') { cy(head, .14, .14, .06, o.hatc, 0, .1, 0, 0, 0, 0, 12); bx(head, .2, .02, .12, o.hatc, 0, .08, -.15); sp(head, .02, o.hair, 0, -.1, .12); }
    else if (o.hat === 'beanie') { sp(head, .145, o.hatc, 0, .05, 0, .95, 1, 1); }
    else if (o.hat === 'helmet') { sp(head, .155, o.hatc, 0, .05, 0, 1, .9, 1.05); bx(head, .24, .02, .06, 0x222222, 0, .0, -.12); bx(head, .02, .06, .02, 0x222222, 0, .1, -.14); }
    else { sp(head, .15, o.hatc, 0, .02, .03, 1, 1.05, 1.08); }
    if (o.hat !== 'helmet' && o.hat !== 'hood') sp(head, .125, o.hair, 0, .04, .03, .95, .85, 1);
    // arms: shoulder pivot -> upper arm -> elbow pivot -> forearm -> hand
    function arm(side) { const sh = grp(spine); sh.position.set(side * .27, .5, 0); cy(sh, .05, .045, .3, o.shirt, 0, -.15, 0); sp(sh, .055, o.shirt, 0, 0, 0);
      const el = grp(sh); el.position.y = -.3; cy(el, .045, .038, .28, o.shirt, 0, -.14, 0); sp(el, .045, o.shirt, 0, 0, 0); const hand = grp(el); hand.position.y = -.3; sp(hand, .05, o.skin, 0, 0, 0); bx(hand, .09, .05, .08, 0x222222, 0, -.01, 0); return { sh, el, hand }; }
    ch.armL = arm(-1); ch.armR = arm(1);
    function leg(side) { const hp = grp(hips); hp.position.set(side * .1, -.02, 0); cy(hp, .075, .06, .45, o.pants, 0, -.23, 0); const kn = grp(hp); kn.position.y = -.46; sp(kn, .06, o.pants, 0, 0, 0); cy(kn, .06, .05, .42, o.pants, 0, -.2, 0);
      bx(kn, .11, .1, .26, o.boots, 0, -.42, -.05); bx(kn, .105, .05, .1, 0x222222, 0, -.46, -.1); return { hp, kn }; }
    ch.legL = leg(-1); ch.legR = leg(1);
    ch.gun = null; ch.t = Math.random() * 6; ch.speed = 0; ch.fire = 0; ch.land = 0;
    root.traverse(m => { if (m.isMesh) { m.castShadow = false; } });
    return ch;
  }
  // pose/animate. s = {speed, crouch, air(0/1/2), fire(0..1), reload(0..1), down, dead, swim, pitch, seated, jump}
  // three.js: model faces -Z. +rotation.x on a limb swings it FORWARD (toward -Z); knees fold with NEGATIVE x.
  function animate(ch, s, dt) {
    ch.t += dt * (1.5 + s.speed * .75); const t = ch.t, run = Math.min(1, s.speed / 3), sw = Math.sin(t * 2.2) * run, k = Math.min(1, dt * 12), L = (a, b) => a + (b - a) * k;
    const set = (o, x, y, z) => { o.rotation.x = L(o.rotation.x, x); o.rotation.y = L(o.rotation.y, y || 0); o.rotation.z = L(o.rotation.z, z || 0); };
    const crouch = s.crouch ? .38 : 0; let hy = .95 - crouch * .5;
    if (s.dead || s.down) { ch.root.rotation.x = L(ch.root.rotation.x, -1.45); ch.hips.position.y = L(ch.hips.position.y, .3); set(ch.armL.sh, 2.4, 0, 0); set(ch.armR.sh, 2.4, 0, 0); return; }
    if (s.prone && !s.swim && s.air === 0) { ch.root.rotation.x = L(ch.root.rotation.x, -1.52); set(ch.armL.sh, 2.9, .2, .15); set(ch.armR.sh, 2.9, -.2, -.15); set(ch.armL.el, .2); set(ch.armR.el, .2); set(ch.legL.hp, 0); set(ch.legR.hp, 0); set(ch.legL.kn, 0); set(ch.legR.kn, 0); set(ch.spine, 0); ch.head.rotation.x = L(ch.head.rotation.x, 1.4 + s.pitch * .5); ch.hips.position.y = L(ch.hips.position.y, .95); return; }
    if (s.seated) { ch.root.rotation.x = L(ch.root.rotation.x, 0); ch.hips.position.y = .55; set(ch.legL.hp, 1.45); set(ch.legR.hp, 1.45); set(ch.legL.kn, -1.4); set(ch.legR.kn, -1.4); set(ch.armL.sh, 1.2, 0, .1); set(ch.armR.sh, 1.2, 0, -.1); set(ch.armL.el, .3); set(ch.armR.el, .3); set(ch.spine, 0); set(ch.head, 0); return; }
    let rx = 0; if (s.swim) { hy = .6; rx = -.9; } if (s.air === 1) rx = -1.3; ch.root.rotation.x = L(ch.root.rotation.x, rx);
    ch.hips.position.y = L(ch.hips.position.y, hy + (s.air === 2 ? .15 : 0) - ch.land * .12 + Math.abs(Math.sin(t * 2.2)) * .03 * run); ch.land = Math.max(0, ch.land - dt * 4);
    if (s.air === 1) { set(ch.legL.hp, .5); set(ch.legR.hp, -.3); set(ch.legL.kn, -.6); set(ch.legR.kn, -.4); }
    else if (s.air === 2) { set(ch.legL.hp, .2); set(ch.legR.hp, .1); set(ch.legL.kn, -.3); set(ch.legR.kn, -.2); }
    else if (s.jump) { set(ch.legL.hp, .9); set(ch.legR.hp, .2); set(ch.legL.kn, -1.1); set(ch.legR.kn, -.3); }
    else if (s.swim) { set(ch.legL.hp, Math.sin(t * 3) * .5); set(ch.legR.hp, -Math.sin(t * 3) * .5); set(ch.legL.kn, -.3); set(ch.legR.kn, -.3); }
    else { const am = .75 * run + (s.crouch ? .15 : 0); set(ch.legL.hp, sw * am + crouch * 1.1); set(ch.legR.hp, -sw * am + crouch * 1.1); set(ch.legL.kn, -Math.max(0, -sw) * 1.1 * run - crouch * 2.1); set(ch.legR.kn, -Math.max(0, sw) * 1.1 * run - crouch * 2.1); }
    const aim = s.pitch * .55, rl = s.reload ? Math.sin(Math.min(1, s.reload) * Math.PI) : 0, kick = s.fire * .12;
    if (s.air === 2) { set(ch.armL.sh, 2.8, 0, .2); set(ch.armR.sh, 2.8, 0, -.2); set(ch.armL.el, .1); set(ch.armR.el, .1); set(ch.spine, 0); }
    else if (s.air === 1) { set(ch.armL.sh, 1.4, 0, -.9); set(ch.armR.sh, 1.4, 0, .9); set(ch.armL.el, .3); set(ch.armR.el, .3); set(ch.spine, 0); }
    else { set(ch.spine, -aim * .35 - kick * .2); set(ch.armR.sh, 1.35 + aim * .6 + kick - rl * .3, 0, -.18); set(ch.armR.el, .55 + rl * .3); set(ch.armL.sh, 1.3 + aim * .6 + kick + rl * .5, .35, .45 - rl * .2); set(ch.armL.el, .95 + rl * .5); }
    ch.head.rotation.x = L(ch.head.rotation.x, s.air === 1 ? .8 : aim * .5);
  }
  // ================= WEAPONS =================
  // oriented along -Z (muzzle at -Z). origin ~ pistol grip area. userData.muzzle = local muzzle position
  function weapon(kind) {
    const g = grp(), dark = 0x25272b, metal = 0x3a3d44, wood = 0x6b4423, steel = 0x7b8088;
    if (kind === 'ar') {
      bx(g, .06, .09, .42, dark, 0, 0, -.05); bx(g, .055, .055, .26, metal, 0, .005, -.38); cy(g, .013, .013, .3, steel, 0, .02, -.62, Math.PI / 2); cy(g, .02, .02, .06, dark, 0, .02, -.78, Math.PI / 2);
      bx(g, .05, .1, .22, dark, 0, -.01, .26, .12); bx(g, .045, .17, .075, metal, 0, -.13, -.05, .25); bx(g, .04, .1, .05, dark, 0, -.09, .12, -.3);
      bx(g, .035, .03, .3, 0x111111, 0, .065, -.08); bx(g, .045, .05, .07, 0x111111, 0, .1, -.12); bx(g, .01, .015, .005, 0xff2222, 0, .105, -.155); bx(g, .02, .03, .04, steel, 0, .045, -.33);
      g.userData.muzzle = [0, .02, -.82]; g.userData.sightY = .1;
    } else if (kind === 'sniper') {
      bx(g, .055, .08, .5, 0x2d3a2a, 0, 0, -.02); cy(g, .014, .014, .62, steel, 0, .015, -.65, Math.PI / 2); cy(g, .022, .022, .08, dark, 0, .015, -.97, Math.PI / 2);
      bx(g, .06, .12, .36, wood, 0, -.02, .36, .06); bx(g, .045, .1, .05, dark, 0, -.09, .08);
      cy(g, .032, .032, .34, 0x111111, 0, .1, -.08, Math.PI / 2); cy(g, .042, .042, .05, 0x111111, 0, .1, -.27, Math.PI / 2); cy(g, .04, .04, .03, 0x2a6fd6, 0, .1, -.285, Math.PI / 2); cy(g, .036, .036, .05, 0x111111, 0, .1, .1, Math.PI / 2); bx(g, .03, .06, .03, dark, 0, .06, -.1);
      bx(g, .01, .2, .01, metal, -.04, -.1, -.6, .4, 0, -.3); bx(g, .01, .2, .01, metal, .04, -.1, -.6, .4, 0, .3); bx(g, .035, .035, .08, dark, .045, .04, -.04);
      g.userData.muzzle = [0, .015, -1.01]; g.userData.sightY = .1;
    } else if (kind === 'shotgun') {
      bx(g, .06, .08, .3, dark, 0, 0, -.02); cy(g, .02, .02, .62, steel, 0, .02, -.45, Math.PI / 2); cy(g, .018, .018, .55, metal, 0, -.02, -.42, Math.PI / 2); bx(g, .065, .06, .2, wood, 0, -.025, -.32);
      bx(g, .06, .11, .3, wood, 0, -.02, .26, .1); bx(g, .045, .1, .05, wood, 0, -.09, .07); bx(g, .02, .02, .03, 0xffd54f, 0, .07, -.74);
      g.userData.muzzle = [0, .02, -.78]; g.userData.sightY = .07;
    } else if (kind === 'smg') {
      bx(g, .055, .085, .3, dark, 0, 0, -.02); cy(g, .015, .015, .2, steel, 0, .02, -.3, Math.PI / 2); cy(g, .022, .022, .09, dark, 0, .02, -.42, Math.PI / 2);
      bx(g, .04, .22, .06, metal, 0, -.16, -.02, .05); bx(g, .045, .1, .05, dark, 0, -.09, .1, -.25); bx(g, .01, .01, .22, steel, 0, .0, .24); bx(g, .04, .05, .03, dark, 0, .0, .34);
      bx(g, .03, .03, .1, 0x111111, 0, .06, -.05); bx(g, .006, .014, .006, 0xff2222, 0, .09, -.05);
      g.userData.muzzle = [0, .02, -.45]; g.userData.sightY = .09;
    } else if (kind === 'pistol') {
      bx(g, .04, .05, .2, steel, 0, .04, -.05); bx(g, .035, .045, .19, dark, 0, .0, -.04); bx(g, .045, .12, .06, dark, 0, -.07, .03, .2); bx(g, .01, .02, .01, 0x111111, 0, .075, -.14); bx(g, .01, .02, .01, 0x111111, 0, .075, .05);
      cy(g, .01, .01, .04, 0x111111, 0, .04, -.16, Math.PI / 2); g.userData.muzzle = [0, .04, -.18]; g.userData.sightY = .08;
    } else if (kind === 'grenade') {
      sp(g, .05, 0x3e5a2f, 0, 0, 0, 1, 1.15, 1); cy(g, .02, .02, .03, 0x555a60, 0, .07, 0); bx(g, .015, .06, .03, 0x777c82, .03, .06, 0, 0, 0, -.2); const r = add(g, G('Torus', .02, .005, 6, 10), M(0xc0c0c0), -.02, .09, 0, 0, Math.PI / 2, 0);
      for (let i = 0; i < 3; i++) bx(g, .1, .006, .004, 0x2a3f20, 0, -.02 + i * .03, .05);
      g.userData.muzzle = [0, 0, 0];
    }
    return g;
  }
  // ================= PICKUPS =================
  function pickup(kind) {
    const g = grp();
    if (['pistol', 'smg', 'ar', 'shotgun', 'sniper'].includes(kind)) { const w = weapon(kind); const s = kind === 'pistol' ? 2.0 : kind === 'sniper' ? 1.15 : 1.5; w.scale.set(s, s, s); w.rotation.y = Math.PI / 2; g.add(w); }
    else if (kind === 'medkit') { bx(g, .5, .34, .22, 0xf4f4f4, 0, 0, 0); bx(g, .3, .08, .23, 0xd32f2f, 0, 0, 0); bx(g, .08, .26, .23, 0xd32f2f, 0, 0, 0); bx(g, .16, .06, .1, 0x888888, 0, .2, 0); }
    else if (kind === 'armor') { bx(g, .46, .5, .2, 0x3d4b5c, 0, 0, 0); bx(g, .12, .16, .21, 0x2a3440, -.17, .26, 0); bx(g, .12, .16, .21, 0x2a3440, .17, .26, 0); bx(g, .34, .12, .22, 0x56677d, 0, .05, 0); bx(g, .1, .12, .22, 0x222b34, -.12, -.2, 0); bx(g, .1, .12, .22, 0x222b34, .12, -.2, 0); }
    else if (kind === 'ammo') { bx(g, .5, .3, .3, 0x55663a, 0, 0, 0); bx(g, .52, .04, .32, 0x3b4a28, 0, .15, 0); for (let i = 0; i < 4; i++) cy(g, .03, .03, .2, 0xd4a017, -.15 + i * .1, .24, 0, 0, 0, 0, 8); for (let i = 0; i < 4; i++) cy(g, .03, .005, .08, 0xb87333, -.15 + i * .1, .38, 0, 0, 0, 0, 8); }
    else if (kind === 'grenade') { const w = weapon('grenade'); w.scale.setScalar(2.5); g.add(w); }
    else if (kind === 'bandage') { cy(g, .12, .12, .22, 0xf2f2f2, 0, 0, 0, Math.PI / 2); cy(g, .125, .125, .07, 0xd32f2f, 0, 0, 0, Math.PI / 2); cy(g, .04, .04, .24, 0xe8e8e8, 0, 0, 0, Math.PI / 2); }
    else if (kind === 'energy') { cy(g, .07, .07, .26, 0x1ec8ff, 0, 0, 0); cy(g, .072, .072, .05, 0xc0c0c0, 0, .14, 0); cy(g, .072, .072, .03, 0xc0c0c0, 0, -.14, 0); bx(g, .05, .12, .01, 0xffe14a, 0, 0, .072, 0, 0, .3); }
    else if (kind === 'helmet') { sp(g, .2, 0x4d5a3a, 0, 0, 0, 1, .85, 1.1); bx(g, .36, .035, .2, 0x2a3320, 0, -.11, -.1); bx(g, .22, .05, .05, 0x111111, 0, -.03, -.2); }
    else if (kind.startsWith('scope')) { const n = +kind.slice(5), L = .22 + n * .02; cy(g, .06, .06, L, 0x15171a, 0, 0, 0, Math.PI / 2); cy(g, .085, .085, .06, 0x15171a, 0, 0, -L / 2, Math.PI / 2); cy(g, .075, .075, .02, 0x3d8bff, 0, 0, -L / 2 - .035, Math.PI / 2); cy(g, .07, .07, .04, 0x15171a, 0, 0, L / 2, Math.PI / 2); bx(g, .05, .08, .08, 0x2a2d33, 0, -.09, 0); g.scale.setScalar(1.3 + n * .05); g.rotation.y = Math.PI / 2; }
    return g;
  }
  // ================= VEHICLES =================
  function wheel(p, r, w, x, y, z) { const g = grp(p); g.position.set(x, y, z); const t = cy(g, r, r, w, 0x16161a, 0, 0, 0, 0, 0, Math.PI / 2, 14); cy(g, r * .55, r * .55, w + .02, 0x9aa0a8, 0, 0, 0, 0, 0, Math.PI / 2, 8); return g; }
  function vehicle(type) {
    const v = grp(), wheels = [], front = [];
    const W = (r, w, x, y, z, f) => { const o = wheel(v, r, w, x, y, z); wheels.push(o); if (f) front.push(o); };
    const glass = 0x233a52, hl = M(0xfff3b0, { emissive: 0xfff3b0 }), tl = M(0xff2020, { emissive: 0xaa0000 });
    function lights(zf, zb, y, wd) { for (const s of [-1, 1]) { add(v, G('Box', .22, .12, .06), hl, s * wd, y, zf); add(v, G('Box', .2, .1, .05), tl, s * wd, y, zb); } }
    if (type === 'jeep') {
      bx(v, 1.8, .55, 3.6, 0x4f6b2c, 0, .75, 0); bx(v, 1.7, .3, 1.2, 0x4f6b2c, 0, 1.1, -1.2); bx(v, 1.76, .1, 3.7, 0x2d3a1a, 0, .45, 0);
      bx(v, 1.6, .06, .9, glass, 0, 1.2, -.5, -.5); for (const s of [-1, 1]) { cy(v, .04, .04, 1.4, 0x222222, s * .8, 1.45, .55); cy(v, .04, .04, 1.6, 0x222222, s * .8, 1.45, 1.1, Math.PI / 2, 0, 0); }
      bx(v, 1.7, .05, .06, 0x222222, 0, 2.1, .55); bx(v, 1.7, .05, .06, 0x222222, 0, 2.1, 1.3); bx(v, .5, .12, .5, 0x333333, -.4, 1.05, .9); bx(v, .5, .12, .5, 0x333333, .4, 1.05, .9); bx(v, 1.6, .45, .1, 0x777777, 0, .75, -1.85);
      cy(v, .42, .42, .2, 0x16161a, 0, 1.0, 1.9, Math.PI / 2); cy(v, .25, .25, .22, 0x9aa0a8, 0, 1.0, 1.9, Math.PI / 2); lights(-1.82, 1.82, .85, .6); W(.46, .34, -1.0, .46, -1.15, 1); W(.46, .34, 1.0, .46, -1.15, 1); W(.46, .34, -1.0, .46, 1.15); W(.46, .34, 1.0, .46, 1.15);
    } else if (type === 'sports') {
      bx(v, 1.85, .4, 4.2, 0xc4161c, 0, .55, 0); bx(v, 1.7, .35, 1.4, 0xc4161c, 0, .85, -1.3, .1); bx(v, 1.5, .4, 1.7, glass, 0, .95, .15); bx(v, 1.4, .08, 1.4, 0xc4161c, 0, 1.17, .2); bx(v, 1.9, .06, .5, 0x111111, 0, 1.05, 2.0); bx(v, .08, .25, .12, 0x111111, -.7, .9, 1.95); bx(v, .08, .25, .12, 0x111111, .7, .9, 1.95);
      bx(v, .35, .02, 3.8, 0xf4f4f4, -.25, .76, 0); bx(v, .35, .02, 3.8, 0xf4f4f4, .25, .76, 0); bx(v, 1.9, .12, .2, 0x222222, 0, .38, -2.1); lights(-2.1, 2.1, .62, .65); W(.42, .3, -.93, .42, -1.35, 1); W(.42, .3, .93, .42, -1.35, 1); W(.44, .34, -.93, .44, 1.3); W(.44, .34, .93, .44, 1.3);
    } else if (type === 'suv') {
      bx(v, 1.95, .7, 4.4, 0x2a3b5c, 0, .85, 0); bx(v, 1.85, .7, 2.6, 0x2a3b5c, 0, 1.5, .5); bx(v, 1.87, .5, 2.4, glass, 0, 1.55, .5); bx(v, 1.8, .06, 2.6, 0x1c2840, 0, 1.9, .5); for (const s of [-1, 1]) bx(v, .05, .06, 2.3, 0x777777, s * .8, 1.96, .5);
      bx(v, 1.98, .18, .3, 0x222222, 0, .55, -2.25); bx(v, 1.98, .18, .3, 0x222222, 0, .55, 2.25); lights(-2.22, 2.22, .95, .7); W(.48, .36, -1.0, .48, -1.4, 1); W(.48, .36, 1.0, .48, -1.4, 1); W(.48, .36, -1.0, .48, 1.4); W(.48, .36, 1.0, .48, 1.4);
    } else if (type === 'truck') {
      bx(v, 2.4, .5, 6.2, 0x3b4a2a, 0, .85, .2); bx(v, 2.3, 1.1, 1.8, 0x3b4a2a, 0, 1.65, -2.1); bx(v, 2.1, .6, .06, glass, 0, 1.95, -3.02, .0); bx(v, 2.32, .1, 1.9, 0x2a3620, 0, 2.25, -2.1); bx(v, 2.5, .3, .3, 0x222222, 0, .6, -3.15);
      const cov = add(v, G('Cylinder', 1.15, 1.15, 3.9, 14, 1, false, 0, Math.PI), M(0x6b7a4a), 0, 1.75, 1.35, 0, 0, 0); cov.rotation.set(Math.PI / 2, 0, Math.PI / 2); cov.scale.set(1, 1, 1); bx(v, 2.35, .08, 4.0, 0x2a3620, 0, 1.12, 1.35); cy(v, .3, .3, .2, 0x222222, 0, 1.0, 3.4, Math.PI / 2);
      for (const s of [-1, 1]) bx(v, .1, .35, 3.9, 0x6b4a2b, s * 1.2, 1.25, 1.35); lights(-3.16, 3.3, .75, .85);
      W(.62, .5, -1.1, .62, -2.1, 1); W(.62, .5, 1.1, .62, -2.1, 1); W(.62, .5, -1.1, .62, .9); W(.62, .5, 1.1, .62, .9); W(.62, .5, -1.1, .62, 2.3); W(.62, .5, 1.1, .62, 2.3);
    } else if (type === 'bike') {
      bx(v, .16, .3, 1.2, 0x1a1a1a, 0, .7, 0); add(v, G('Cylinder', .18, .18, .5, 10), M(0x1565c0), 0, .95, -.15, 0, 0, 0).rotation.x = Math.PI / 2; bx(v, .22, .12, .7, 0x111111, 0, .95, .5); bx(v, .08, .08, .5, 0x777777, 0, .45, .5); cy(v, .04, .04, .8, 0x777777, 0, 1.05, -.85, .3, 0, Math.PI / 2); const hb = bx(v, .8, .04, .04, 0x222222, 0, 1.2, -.85); bx(v, .05, .6, .05, 0x888888, 0, .8, -.85, .3);
      bx(v, .24, .24, .1, 0xfff3b0, 0, 1.05, -1.0); cy(v, .06, .05, .5, 0x888888, .2, .45, .75, Math.PI / 2); W(.38, .14, 0, .38, -.9, 1); W(.4, .16, 0, .4, .9);
    }
    v.userData = { wheels, front, type };
    v.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
    return v;
  }
  // ================= ICONS (rendered from the real 3D models) =================
  function renderIcons(kinds, w, h) {
    const out = {};
    try {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(w, h); r.setPixelRatio(1); r.setClearColor(0, 0);
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.1)); const dl = new THREE.DirectionalLight(0xffffff, .9); dl.position.set(2, 3, 4); sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, w / h, .1, 20);
      for (const k of kinds) { const m = k.startsWith('o:') ? character(+k.slice(2), 0xffffff).root : pickup(k); const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
        sc.add(m); if (k.startsWith('o:')) { cam.position.set(c.x + 1.4, c.y + .3, c.z + 3.4); } else { m.rotation.y = -.5; box.setFromObject(m); box.getCenter(c); box.getSize(sz); cam.position.set(c.x + Math.max(sz.x, sz.z) * .4, c.y + sz.y * .4, c.z + Math.max(sz.x, sz.y, sz.z) * 2.4 + .5); }
        cam.lookAt(c); r.render(sc, cam); out[k] = r.domElement.toDataURL('image/png'); sc.remove(m); }
      r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
    } catch (e) { console.warn('icon render failed', e); }
    return out;
  }
  return { OUTFITS, character, animate, weapon, pickup, vehicle, renderIcons, M, bx, grp };
})();
