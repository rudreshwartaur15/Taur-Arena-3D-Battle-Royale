/* HUD: bars, weapon slots with rendered icons, minimap, squad panel, kill feed, hit indicators, results. */
(function () {
  const $ = G.$, W = TA.W, WN = { pistol: 'Pistol', smg: 'SMG', ar: 'Assault Rifle', shotgun: 'Shotgun', sniper: 'Sniper Rifle', medkit: 'Health Kit', armor: 'Body Armor', ammo: 'Ammo Box', bandage: 'Bandage', energy: 'Energy Drink', helmet: 'Helmet', grenade: 'Grenades', scope2: '2x Scope', scope4: '4x Scope', scope8: '8x Scope' };
  G.itemName = k => WN[k] || k; let msgT = 0, promptLast = '';
  G.msg = (t, ms) => { $('msg').textContent = t; clearTimeout(msgT); if (ms) msgT = setTimeout(() => $('msg').textContent = '', ms); };
  G.setPrompt = t => { if (t !== promptLast) { promptLast = t; $('prompt').textContent = t; } };
  G.setFov = f => { if (Math.abs(G.cam.fov - f) > .05) { G.cam.fov = f; G.cam.updateProjectionMatrix(); } };
  const icon = k => G.icons[k] ? `<img src="${G.icons[k]}" alt="${k}">` : k;
  let lastSlots = '';
  G.feed = (html, col) => { const f = $('feed'), d = document.createElement('div'); d.innerHTML = html; if (col) d.style.borderLeft = '3px solid ' + col; f.appendChild(d); setTimeout(() => d.remove(), 6000); while (f.children.length > 6) f.firstChild.remove(); };
  G.hitIndicator = (srcX, srcZ) => { const me = G.st.me, a = Math.atan2(-(srcX - me.x), -(srcZ - me.z)) - me.yaw, i = document.createElement('i'); i.style.transform = `rotate(${-a * 180 / Math.PI - 90}deg) translate(${0}px,${-1}px) translateX(110px)`; i.style.transform = `rotate(${-a * 180 / Math.PI}deg) translateY(-110px) rotate(90deg)`; $('hitInd').appendChild(i); setTimeout(() => i.remove(), 1200); $('dmg').style.opacity = .55; setTimeout(() => $('dmg').style.opacity = 0, 160); };
  G.vehHud = v => { $('vSpd').textContent = Math.round(Math.abs(v.spd) * 3.6); $('vHp').style.width = Math.max(0, v.hp / TA.VEH[v.type].hp * 100) + '%'; $('vName').textContent = TA.VEH[v.type].name; };
  // ---------- minimap ----------
  let mapBg = null; const MS = 160;
  function buildMapBg() { const c = document.createElement('canvas'); c.width = c.height = MS; const g = c.getContext('2d'), k = MS / (W * 2), w = G.world; g.fillStyle = '#2f5a2a'; g.fillRect(0, 0, MS, MS); g.fillStyle = '#2b6f95'; g.fillRect(0, (TA.RZ - 5 + W) * k, MS, 10 * k);
    g.strokeStyle = '#6a6c70'; g.lineWidth = 3 * k * 2; for (const r of w.roads) { g.beginPath(); if (r.ew) { g.moveTo(0, (r.z + W) * k); g.lineTo(MS, (r.z + W) * k); } else { g.moveTo((r.x + W) * k, (r.z - r.len / 2 + W) * k); g.lineTo((r.x + W) * k, (r.z + r.len / 2 + W) * k); } g.stroke(); }
    g.fillStyle = '#c9c2b0'; for (const h of w.houses) g.fillRect((h.x0 + W) * k, (h.z0 + W) * k, h.w * k, h.d * k); mapBg = c; }
  G.resetMap = () => { mapBg = null; };
  function drawMap() { const st = G.st, cv = $('minimap'), g = cv.getContext('2d'), k = MS / (W * 2); if (!mapBg) buildMapBg(); g.clearRect(0, 0, MS, MS); g.save(); g.beginPath(); g.arc(MS / 2, MS / 2, MS / 2, 0, 7); g.clip(); g.drawImage(mapBg, 0, 0);
    const z = st.zone; if (z) { g.fillStyle = 'rgba(180,30,40,.35)'; g.beginPath(); g.rect(0, 0, MS, MS); g.arc((z[0] + W) * k, (z[1] + W) * k, z[2] * k, 0, 7, true); g.fill('evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc((z[0] + W) * k, (z[1] + W) * k, z[2] * k, 0, 7); g.stroke(); if (z[7] === 'shrink' || z[7] === 'wait') { g.strokeStyle = '#35d0ff'; g.setLineDash([4, 3]); g.beginPath(); g.arc((z[3] + W) * k, (z[4] + W) * k, z[5] * k, 0, 7); g.stroke(); g.setLineDash([]); } }
    if (st.phase === 'plane' && st.plane) { const p = st.plane; g.strokeStyle = '#fff8'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo((p.sx + W) * k, (p.sz + W) * k); g.lineTo((p.sx + p.dx * p.spd * st.planeT + W) * k, (p.sz + p.dz * p.spd * st.planeT + W) * k); g.stroke(); g.setLineDash([]); const pp = st.planePos(); g.fillStyle = '#fff'; g.fillRect((pp[0] + W) * k - 3, (pp[1] + W) * k - 3, 6, 6); }
    if (st.drops) for (const d of st.drops) { g.fillStyle = d.landed ? '#ff3b3b' : '#ffd24a'; g.fillRect((d.x + W) * k - 3, (d.z + W) * k - 3, 6, 6); g.strokeStyle = '#fff'; g.strokeRect((d.x + W) * k - 3, (d.z + W) * k - 3, 6, 6); }
    for (const v of st.vehs.values()) { g.fillStyle = v.wreck ? '#555' : '#ffd24a'; g.fillRect((v.x + W) * k - 2, (v.z + W) * k - 2, 4, 4); }
    for (const e of st.ents.values()) { if (e.team !== st.myTeam || e.dead || e.ty > 190 || e.id === st.you) continue; g.fillStyle = e.down ? '#ff4d5e' : '#35d0ff'; g.beginPath(); g.arc((e.x + W) * k, (e.z + W) * k, 3.2, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); }
    const me = st.me; g.save(); g.translate((me.x + W) * k, (me.z + W) * k); g.rotate(-me.yaw + Math.PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -6); g.lineTo(4, 4); g.lineTo(0, 2); g.lineTo(-4, 4); g.fill(); g.restore(); g.restore(); }
  // ---------- per-frame HUD ----------
  let tmap = 0;
  G.updateHud = function (t) {
    const st = G.st, m = st.my, me = st.me; if (!m) return;
    $('barH').style.width = Math.max(0, m.hp) + '%'; $('txtH').textContent = Math.max(0, m.hp); $('barA').style.width = m.ar + '%'; $('txtA').textContent = m.ar;
    $('downBar').classList.toggle('hidden', !m.down); if (m.down) $('downBar').textContent = 'DOWNED — bleeding out ' + m.dhp + '  (teammate can revive you)';
    const key = JSON.stringify([m.w.map(s => s[0]), m.cur]); if (key !== lastSlots) { lastSlots = key; $('wslots').innerHTML = m.w.map((s, i) => `<div class="ws ${i === m.cur ? 'cur' : ''}"><i>${i + 1}</i>${icon(s[0])}</div>`).join(''); document.querySelectorAll('.ws').forEach((el, i) => el.addEventListener('pointerdown', ev => { ev.stopPropagation(); Net.send({ t: 'wpn', i }); m.cur = i; })); }
    const s = m.w[m.cur]; if (s) { const w = TA.WEAPONS[s[0]], r = m.res[{ light: 0, heavy: 1, shell: 2 }[w.ammo]]; $('aMag').textContent = s[1]; $('aRes').textContent = '/ ' + r + (me.reloadUntil > t ? '  RELOADING' : ''); }
    $('iNade').innerHTML = icon('grenade') + ' ' + m.ng; $('iMed').innerHTML = icon('medkit') + ' ' + m.med + (m.heal > 0 ? ' healing…' : ''); $('iBand').innerHTML = icon('bandage') + ' ' + (m.band || 0); $('iEn').innerHTML = icon('energy') + ' ' + (m.energy || 0) + (m.boost > 0 ? ' ⚡' + m.boost + 's' : ''); $('iHelm').innerHTML = icon('helmet') + ' ' + (m.helmet || 0); $('iScope').innerHTML = [['scope2', 0], ['scope4', 1], ['scope8', 2]].filter(x => m.sc[x[1]]).map(x => icon(x[0])).join('') + (st.zoom > 1 ? ' ' + st.zoom + 'x' : '');
    $('vehHud').classList.toggle('hidden', me.veh < 0); $('bars').style.display = me.veh >= 0 ? '' : '';
    $('hAlive').textContent = '\u265F ' + st.alive + '  \u2694 ' + st.sqAlive; $('hKills').textContent = '\u25CE ' + (st.ents.get(st.you) ? st.ents.get(st.you).kills : 0);
    const z = st.zone; if (z) { const lbl = st.phase === 'plane' ? 'DROP IN ' + Math.max(0, Math.ceil(st.planeLeft())) : z[7] === 'pre' ? 'ZONE …' : z[7] === 'shrink' ? 'SHRINKING ' + z[8] + 's' : z[7] === 'final' ? 'FINAL ZONE' : 'ZONE ' + (z[6] + 1) + ' IN ' + z[8] + 's'; $('hZone').textContent = lbl; const o2 = Math.hypot(me.x - z[0], me.z - z[1]) > z[2] && st.phase === 'battle'; $('hZone').classList.toggle('warn', o2); $('zoneTint').style.opacity = o2 ? 1 : 0; if (o2 && !st.warned) { st.warned = 1; G.msg('Outside the safe zone — move in!', 2000); } if (!o2) st.warned = 0; }
    if (st.phase === 'plane') $('planeHint').textContent = me.plane ? (G.isTouch ? 'Tap JUMP to leave the plane' : 'Press SPACE to jump from the plane — choose your landing spot') : ''; else $('planeHint').textContent = '';
    if (t - tmap > 100) { tmap = t; drawMap(); updateSquad(); }
    $('uw').style.opacity = st.underwater ? 1 : 0;
  };
  function updateSquad() { const st = G.st; let h = ''; for (const e of st.ents.values()) { if (e.team !== st.myTeam) continue; const cls = e.dead ? 'dead' : e.down ? 'dn' : ''; const pct = e.dead ? 0 : e.down ? e.dhp : e.hp; h += `<div class="sm ${cls}"><b>${e.id === st.you ? 'YOU' : e.name.replace(/</g, '')}</b> ${e.down ? '(down)' : ''} <span style="float:right">${e.kills}\u25CE</span><div class="b"><i style="width:${pct}%;${e.down ? 'background:#ff4d5e' : ''}"></i></div></div>`; } if (h !== st.sqHtml) { st.sqHtml = h; $('squadList').innerHTML = h; } }
  // ---------- results ----------
  G.showResult = function (res) {
    const st = G.st; st.over = true; G.exitLock(); $('pauseOv').classList.add('hidden'); const myT = st.myTeam, sq = res.squads.find(s => s.tm === myT), win = res.win === myT;
    $('resTag').textContent = win ? 'VICTORY' : 'MATCH OVER'; $('resTitle').textContent = win ? 'SQUAD VICTORY!' : (res.win >= 0 ? 'DEFEAT' : 'ALL SQUADS ELIMINATED'); $('resTitle').style.color = win ? '#43e08a' : '#ff4d5e';
    let h = `<p>Your squad placed <b>#${sq ? sq.place : '?'}</b> of ${res.squads.length} with <b>${sq ? sq.kills : 0}</b> kills.</p><table><tr><th>Squad</th><th>Place</th><th>Kills</th></tr>` + res.squads.slice().sort((a, b) => a.place - b.place).map(s => `<tr class="${s.tm === myT ? 'me' : ''}"><td>${s.tm === myT ? 'Your squad' : 'Squad ' + (s.tm + 1)}</td><td>#${s.place}</td><td>${s.kills}</td></tr>`).join('') + '</table><table><tr><th>Player</th><th>Squad</th><th>Kills</th><th>Damage</th></tr>' + res.players.filter(p => p.tm === myT || p.k > 0).sort((a, b) => b.k - a.k).slice(0, 12).map(p => `<tr class="${p.id === st.you ? 'me' : ''}"><td>${p.n.replace(/</g, '')}${p.h ? '' : ' \u{1F916}'}</td><td>${p.tm === myT ? 'You' : p.tm + 1}</td><td>${p.k}</td><td>${p.d}</td></tr>`).join('') + '</table>';
    $('resBody').innerHTML = h; $('result').classList.remove('hidden'); $('hud').classList.add('hidden');
  };
})();
