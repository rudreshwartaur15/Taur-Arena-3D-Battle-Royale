/* Renderer, base scene (sky/terrain/water), per-match world meshes (instanced), loot pickups. Namespace: G */
const G = { $: id => document.getElementById(id), isTouch: matchMedia('(hover:none) and (pointer:coarse)').matches, icons: {}, loot: [], st: null };
(function () {
  const W = TA.W, RZ = TA.RZ, QP = {
    low: { pr: 1, shadow: 0, map: 0, aa: false, grass: 250, clouds: 6, view: 120 }, medium: { pr: 1.25, shadow: 1, map: 1024, aa: false, grass: 800, clouds: 10, view: 160 },
    high: { pr: 1.5, shadow: 1, map: 2048, aa: true, grass: 1500, clouds: 14, view: 210 }, ultra: { pr: 2, shadow: 1, map: 4096, aa: true, grass: 2600, clouds: 16, view: 250 } };
  let qn = 'auto'; G.showFps = false; try { qn = localStorage.getItem('taurQ') || 'auto'; G.showFps = localStorage.getItem('taurFps') === '1'; } catch (e) {}
  const Q = G.Q = QP[qn === 'auto' ? (G.isTouch ? 'low' : 'high') : qn] || QP.high; G.qn = qn;
  const FOGC = 0xbcd6ef; let zoneWall, zoneRing, zTex, ren, scene, cam, sun, sky, waterU, clouds = [], worldG = null, prScale = 1; const SUNV = new THREE.Vector3(.4, .8, .27).normalize();
  const mk = o => Q.shadow ? new THREE.MeshLambertMaterial(o) : new THREE.MeshLambertMaterial(o);
  function ctex(sz, fn) { const c = document.createElement('canvas'); c.width = c.height = sz; fn(c.getContext('2d'), sz); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  G.initRenderer = function () {
    if (ren) return true;
    try { ren = new THREE.WebGLRenderer({ antialias: Q.aa, powerPreference: 'high-performance' }); } catch (e) { return false; }
    ren.domElement.id = 'gl'; document.body.prepend(ren.domElement); ren.setPixelRatio(Math.min(devicePixelRatio, Q.pr)); ren.setSize(innerWidth, innerHeight);
    ren.shadowMap.enabled = Q.shadow > 0; ren.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(FOGC, Q.view * .35, Q.view); cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .08, 600); cam.rotation.order = 'YXZ'; scene.add(cam);
    scene.add(new THREE.HemisphereLight(0xdfeeff, 0x4a5a3a, .95)); sun = new THREE.DirectionalLight(0xfff1d6, .85); sun.position.set(30, 60, 20);
    if (Q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(Q.map, Q.map); const sc = sun.shadow.camera; sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 200; sun.shadow.bias = -.0007; }
    scene.add(sun, sun.target); G.ren = ren; G.scene = scene; G.cam = cam; G.sun = sun; buildBase();
    addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); ren.setSize(innerWidth, innerHeight); });
    return true;
  };
  G.setPR = s => { prScale = s; ren.setPixelRatio(Math.min(devicePixelRatio, Q.pr) * s); ren.setSize(innerWidth, innerHeight); }; G.getPR = () => prScale;
  function buildBase() {
    // ---- terrain (flat play area, river carved, mountains outside walls) ----
    const xs = [], zs = []; let v = -W - 120; while (v < W + 120) { xs.push(v); v += Math.abs(v) <= W + 4 ? 2.5 : 8; } xs.push(W + 120); v = -W - 120; while (v < W + 120) { zs.push(v); v += (v >= RZ - 11 && v < RZ + 11) ? 1 : (Math.abs(v) <= W + 4 ? 3.5 : 8); } zs.push(W + 120);
    const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = [], sm = TA.sm;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = xs[i], z = zs[j], h = TA.groundY(x, z), k = j * nx + i; pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      let r = .36, g = .6, b = .27; const n = .88 + Math.random() * .24, o = Math.max(Math.abs(x) - W, Math.abs(z) - W);
      if (h < TA.WL + .35) { r = .55; g = .5; b = .36; } else if (h < .12 && Math.abs(z - RZ) < 10) { const t = sm((h - (TA.WL + .35)) / .5); r = .55 + (.36 - .55) * t; g = .5 + (.6 - .5) * t; b = .36 + (.27 - .36) * t; }
      if (o > 0) { const t = sm(h / 18); r += (.5 - r) * t; g += (.48 - g) * t; b += (.45 - b) * t; if (h > 26) r = g = b = .62; } col[k * 3] = r * n; col[k * 3 + 1] = g * n; col[k * 3 + 2] = b * n; }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const terr = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); terr.receiveShadow = true; scene.add(terr);
    // ---- sky ----
    sky = new THREE.Mesh(new THREE.SphereGeometry(380, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTop: { value: new THREE.Color(0x2f6fc4) }, uHor: { value: new THREE.Color(FOGC) }, uSun: { value: SUNV } },
      vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 uTop;uniform vec3 uHor;uniform vec3 uSun;varying vec3 vD;void main(){float h=clamp(vD.y,0.0,1.0);vec3 c=mix(uHor,uTop,pow(h,0.55));float s=max(dot(normalize(vD),uSun),0.0);c+=vec3(1.0,0.85,0.55)*(pow(s,600.0)*2.0+pow(s,8.0)*0.25);gl_FragColor=vec4(c,1.0);}' }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
    const ct = ctex(128, (g, z) => { for (let i = 0; i < 9; i++) { const x = 24 + Math.random() * 80, y = 48 + Math.random() * 34, r = 20 + Math.random() * 22, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, z, z); } }); ct.wrapS = ct.wrapT = THREE.ClampToEdgeWrapping;
    for (let i = 0; i < Q.clouds; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, fog: false, depthWrite: false, opacity: .85 })); sp.scale.set(70 + Math.random() * 70, 28 + Math.random() * 18, 1); sp.position.set((Math.random() * 2 - 1) * 340, 95 + Math.random() * 50, (Math.random() * 2 - 1) * 340); sp.userData.sp = 1.2 + Math.random() * 1.8; scene.add(sp); clouds.push(sp); }
    // ---- river water ----
    const WG = new THREE.PlaneGeometry((W - 2) * 2, 18, 80, 14); WG.rotateX(-Math.PI / 2);
    waterU = { uTime: { value: 0 }, uRZ: { value: RZ }, uSky: { value: new THREE.Color(0x9cc9f0) }, uDeep: { value: new THREE.Color(0x0e5a73) }, uShallow: { value: new THREE.Color(0x3fa7a0) }, uSun: { value: SUNV } };
    const water = new THREE.Mesh(WG, new THREE.ShaderMaterial({ uniforms: waterU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'uniform float uTime;varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);w.y+=sin(w.x*.35+uTime*1.3)*.05+sin(w.z*.6+uTime*1.7)*.04;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: 'uniform float uTime;uniform float uRZ;uniform vec3 uSky;uniform vec3 uDeep;uniform vec3 uShallow;uniform vec3 uSun;varying vec3 vW;void main(){vec2 p=vW.xz;float t=uTime;vec3 N=normalize(vec3(cos(p.x*.8+t*1.1)*.09+cos(p.x*3.1-t*2.3)*.03,1.0,cos(p.y*1.3-t*1.4)*.09+cos(p.y*2.7+t*2.1)*.03));vec3 V=normalize(cameraPosition-vW);float fres=pow(1.0-clamp(dot(N,V),0.0,1.0),3.0);float e=abs(vW.z-uRZ);float depth=smoothstep(6.8,3.5,e);vec3 c=mix(uShallow,uDeep,depth);c=mix(c,uSky,clamp(fres*.8+.08,0.0,1.0));float spec=pow(max(dot(reflect(-uSun,N),V),0.0),90.0);c+=vec3(1.0,.95,.8)*spec*.9;float foam=smoothstep(6.1,6.9,e)*(.55+.45*sin(p.x*2.7+t*2.2));c=mix(c,vec3(.95,.98,1.0),clamp(foam,0.0,1.0)*.75);gl_FragColor=vec4(c,clamp(mix(.62,.92,depth)+foam*.1+fres*.15,0.0,1.0));}' }));
    water.position.set(0, TA.WL, RZ); water.renderOrder = 2; scene.add(water);
    // ---- BGMI-style blue zone wall + white next-zone ring (visible in the 3D world) ----
    zTex = ctex(64, (g, z) => { g.fillStyle = 'rgba(70,150,255,.20)'; g.fillRect(0, 0, z, z); for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(150,210,255,.75)'; g.fillRect(i * 16, 0, 2, z); } const gr = g.createLinearGradient(0, 0, 0, z); gr.addColorStop(0, 'rgba(120,190,255,0)'); gr.addColorStop(.5, 'rgba(120,190,255,.25)'); gr.addColorStop(1, 'rgba(120,190,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, z, z); }); zTex.repeat.set(70, 1);
    zoneWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 200, 128, 1, true), new THREE.MeshBasicMaterial({ map: zTex, color: 0x66b3ff, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false })); zoneWall.position.y = 60; zoneWall.frustumCulled = false; zoneWall.renderOrder = 3; scene.add(zoneWall);
    zoneRing = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 40, 96, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false, fog: false })); zoneRing.position.y = 15; zoneRing.visible = false; zoneRing.frustumCulled = false; scene.add(zoneRing);
  }
  // ---- per-match world ----
  const DUM = new THREE.Object3D(), TC = new THREE.Color();
  function inst(geo, mat, list, shadow) { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); list.forEach((a, i) => { DUM.position.set(a.x, a.y, a.z); DUM.rotation.set(a.rx || 0, a.ry || 0, a.rz || 0); DUM.scale.set(a.sx, a.sy, a.sz); DUM.updateMatrix(); im.setMatrixAt(i, DUM.matrix); im.setColorAt(i, TC.setHex(a.c)); });
    im.count = list.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; im.castShadow = !!shadow && Q.shadow > 0; im.receiveShadow = Q.shadow > 0; worldG.add(im); return im; }
  G.buildWorld = function (seed) {
    G.disposeWorld(); const w = TA.buildWorld(seed); G.world = w; worldG = new THREE.Group(); scene.add(worldG); let hs = 1;
    const rb = b => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2, sx: b.x1 - b.x0, sy: b.y1 - b.y0, sz: b.z1 - b.z0, c: b.c });
    const solid = [], glass = [];
    for (const b of w.B) if (b.k !== 'tree' && b.k !== 'rock') { const r = rb(b), sh = .93 + ((hs = (hs * 16807) % 2147483647) / 2147483647) * .14; TC.setHex(b.c).multiplyScalar(sh); r.c = TC.getHex(); solid.push(r); }
    for (const b of w.deco) (b.k === 'glass' ? glass : solid).push(rb(b));
    const UB = new THREE.BoxGeometry(1, 1, 1); inst(UB, new THREE.MeshLambertMaterial({ color: 0xffffff }), solid, true);
    inst(UB, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .38, depthWrite: false }), glass, false);
    // roads
    const rm = new THREE.MeshLambertMaterial({ map: ctex(128, (g, z) => { g.fillStyle = '#3b3c41'; g.fillRect(0, 0, z, z); for (let i = 0; i < 1800; i++) { const v = 40 + Math.random() * 55 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * z, Math.random() * z, 2, 2); } g.fillStyle = '#e0b93a'; g.fillRect(z / 2 - 3, 0, 6, z / 2); g.fillStyle = '#d8d8d8'; g.fillRect(8, 0, 4, z); g.fillRect(z - 12, 0, 4, z); }), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const r of w.roads) { const g = new THREE.PlaneGeometry(6, r.len); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, rm.clone()); m.material.map = rm.map.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(1, r.len / 8); m.position.set(r.x, .04, r.z); if (r.ew) m.rotation.y = Math.PI / 2; m.receiveShadow = true; worldG.add(m); }
    for (const x of [-14, 24]) { const g = new THREE.PlaneGeometry(5.4, 16); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, rm); m.position.set(x, .53, RZ); worldG.add(m); }
    // trees
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.25, .3, 3, 6), new THREE.MeshLambertMaterial({ color: 0x6b4423 }), Math.max(1, w.trees.length)); const layers = [[1.9, 2.6, 3.0], [1.5, 2.3, 4.3], [1.05, 2.0, 5.5]], GR = [0x2e7d32, 0x388e3c, 0x1b5e20, 0x2f8f46];
    const cones = layers.map(l => new THREE.InstancedMesh(new THREE.ConeGeometry(l[0], l[1], 7), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, w.trees.length)));
    w.trees.forEach((p, i) => { const sc = .85 + Math.random() * .45; DUM.rotation.set(0, Math.random() * 6, 0); DUM.scale.set(sc, sc, sc); DUM.position.set(p[0], 1.5 * sc, p[1]); DUM.updateMatrix(); trunk.setMatrixAt(i, DUM.matrix); cones.forEach((c, li) => { DUM.position.set(p[0], layers[li][2] * sc, p[1]); DUM.updateMatrix(); c.setMatrixAt(i, DUM.matrix); c.setColorAt(i, TC.setHex(GR[p[2] % 4])); }); });
    [trunk, ...cones].forEach(m => { m.count = w.trees.length; m.frustumCulled = false; m.castShadow = Q.shadow > 0; worldG.add(m); });
    const rk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.6, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, w.rocks.length)), RC = [0x888888, 0x777777, 0x9a9a9a, 0x6f7378];
    w.rocks.forEach((p, i) => { DUM.position.set(p[0], TA.groundY(p[0], p[1]) + p[2] * .45, p[1]); DUM.rotation.set(Math.random() * 3, Math.random() * 6, Math.random() * 3); DUM.scale.set(p[2] * 1.05, p[2] * .85, p[2] * 1.05); DUM.updateMatrix(); rk.setMatrixAt(i, DUM.matrix); rk.setColorAt(i, TC.setHex(RC[i % 4])); }); rk.count = w.rocks.length; rk.frustumCulled = false; rk.castShadow = Q.shadow > 0; worldG.add(rk);
    const gl = []; const GN = Math.round(Q.grass * 2.2); for (let a = 0; a < GN * 3 && gl.length < GN; a++) { const x = (Math.random() * 2 - 1) * (W - 3), z = (Math.random() * 2 - 1) * (W - 3); if (Math.abs(z - RZ) < 7 || w.houses.some(h => Math.abs(h.x - x) < h.w / 2 + 2 && Math.abs(h.z - z) < h.d / 2 + 2)) continue; gl.push({ x, y: TA.groundY(x, z) + .2, z, sx: .7 + Math.random() * .6, sy: .7 + Math.random() * .9, sz: .7 + Math.random() * .6, ry: Math.random() * 6, c: [0x4f8f3a, 0x5fa045, 0x3f7a30, 0x6aa84f][gl.length % 4] }); }
    inst(new THREE.ConeGeometry(.09, .55, 4), new THREE.MeshLambertMaterial({ color: 0xffffff }), gl, false);
    return w;
  };
  G.disposeWorld = function () { if (worldG) { worldG.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); scene.remove(worldG); worldG = null; } for (const l of G.loot) if (l && l.m && l.inScene) scene.remove(l.m); G.loot = []; };
  G.add = o => scene.add(o); G.remove = o => scene.remove(o);
  // ---- loot pickups ----
  const RAR = { pistol: 0xffffff, smg: 0x5fe08a, shotgun: 0x4aa8ff, ar: 0xb06bff, sniper: 0xffc83d, scope2: 0x4aa8ff, scope4: 0xb06bff, scope8: 0xffc83d, armor: 0x4aa8ff, medkit: 0x5fe08a, grenade: 0xff9a3d, ammo: 0xffe16b, bandage: 0xffffff, energy: 0x1ec8ff, helmet: 0xb06bff };
  const ringG = new THREE.RingGeometry(.45, .6, 24); ringG.rotateX(-Math.PI / 2);
  G.addLoot = function (id, k, x, y, z, on, n) { const m = new THREE.Group(), item = Models.pickup(k); item.position.y = .55; m.add(item); const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: RAR[k] || 0xffffff, transparent: true, opacity: .7, depthWrite: false, side: THREE.DoubleSide })); ring.position.y = .05; m.add(ring);
    m.position.set(x, y, z); G.loot[id] = { m, item, k, x, y, z, on: !!on, id, inScene: false }; };
  G.updateLoot = function (t, px, pz) { for (const l of G.loot) { if (!l) continue; const near = l.on && Math.hypot(l.x - px, l.z - pz) < 55; if (near !== l.inScene) { l.inScene = near; if (near) scene.add(l.m); else scene.remove(l.m); } if (near) { l.item.rotation.y = t / 700; l.item.position.y = .55 + Math.sin(t / 400 + l.id) * .08; } } };
  G.frameBase = function (t, dt, cx, cy, cz) { waterU.uTime.value = t / 1000; sky.position.set(cx, cy, cz); sun.position.set(cx + 30, 60, cz + 20); sun.target.position.set(cx, 0, cz); for (const c of clouds) { c.position.x += c.userData.sp * dt; if (c.position.x > 360) c.position.x = -360; } };
  G.updateZone = function (z, phase, dt) { if (!zoneWall) return; zoneWall.visible = phase === 'battle' && !!z; if (!z) return; zoneWall.scale.set(Math.max(1, z[2]), 1, Math.max(1, z[2])); zoneWall.position.x = z[0]; zoneWall.position.z = z[1]; zTex.offset.x += dt * .02; zTex.offset.y = 0;
    const show = phase === 'battle' && (z[7] === 'wait' || z[7] === 'shrink'); zoneRing.visible = show; if (show) { zoneRing.scale.set(Math.max(1, z[5]), 1, Math.max(1, z[5])); zoneRing.position.x = z[3]; zoneRing.position.z = z[4]; } };
  G.setFog = (c, n, f) => { scene.fog.color.setHex(c); scene.fog.near = n; scene.fog.far = f; }; G.FOGC = FOGC;
  G.render = () => ren.render(scene, cam);
  G.makeIcons = () => { G.icons = Models.renderIcons(['pistol', 'smg', 'ar', 'shotgun', 'sniper', 'grenade', 'medkit', 'armor', 'ammo', 'scope2', 'scope4', 'scope8', 'bandage', 'energy', 'helmet'], 192, 96); G.thumbs = Models.renderIcons([0, 1, 2, 3, 4, 5].map(i => 'o:' + i), 160, 200); return G.icons; };
  G.dq = qn;
})();
