/* Menus, lobby, settings and network wiring. */
(function () {
  const $ = G.$; let lobby = null, myPid = 0, pname = localStorage.getItem('taurName') || '', char = +(localStorage.getItem('taurChar') || 0);
  const show = id => { for (const p of ['menuMain', 'panelFriends', 'panelCustom', 'panelChar', 'panelSet']) $(p).classList.toggle('hidden', p !== id); $('menuErr').textContent = ''; };
  const screen = s => { $('menu').classList.toggle('hidden', s !== 'menu'); $('lobby').classList.toggle('hidden', s !== 'lobby'); if (s) document.body.classList.add('menu-open'); };
  G.fatal = m => { $('menuErr').textContent = m; };
  $('pname').value = pname; $('pname').oninput = e => { pname = e.target.value; localStorage.setItem('taurName', pname); };
  const name = () => (pname || 'Player' + Math.floor(Math.random() * 900 + 100)).slice(0, 16);
  function thumbs() { try { if (G.initRenderer() && !G.thumbs) G.makeIcons(); } catch (e) { console.warn(e); } const T = G.thumbs || {}; const g = $('charGrid'); g.innerHTML = ''; Models.OUTFITS.forEach((o, i) => { const d = document.createElement('div'); d.className = 'ch' + (i === char ? ' sel' : ''); d.innerHTML = `<img src="${T['o:' + i] || ''}" alt=""><b>${o.name}</b>`; d.onclick = () => { char = i; localStorage.setItem('taurChar', i); Net.send({ t: 'char', v: i }); thumbs(); }; g.appendChild(d); }); $('meThumb').src = T['o:' + char] || ''; }
  const thumb = c => (G.thumbs && G.thumbs['o:' + c]) || '';
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => show('menuMain'));
  $('bQuick').onclick = () => { Sfx.init(); Net.send({ t: 'quick', name: name(), char }); };
  $('bSolo').onclick = () => { Sfx.init(); Net.send({ t: 'create', mode: 'solo', name: name(), char }); };
  $('bFriends').onclick = () => show('panelFriends'); $('bCustom').onclick = () => show('panelCustom'); $('bChar').onclick = () => { thumbs(); show('panelChar'); }; $('bSet').onclick = () => show('panelSet');
  $('bCreate').onclick = () => { Sfx.init(); Net.send({ t: 'create', mode: 'friends', name: name(), char }); };
  $('bJoin').onclick = () => { const c = $('joinCode').value.replace(/\D/g, ''); if (c.length >= 6) Net.send({ t: 'join', code: c, name: name(), char }); else $('menuErr').textContent = 'Enter the 6-digit room PIN'; };
  $('cSquads').oninput = e => $('cSquadsV').textContent = e.target.value; $('cSize').oninput = e => $('cSizeV').textContent = e.target.value;
  $('bCustomGo').onclick = () => { Net.send({ t: 'create', mode: 'custom', name: name(), char }); window._custom = { squads: +$('cSquads').value, squadSize: +$('cSize').value, diff: $('cDiff').value }; };
  // settings
  $('qsel').value = G.qn; $('qsel').onchange = e => { localStorage.setItem('taurQ', e.target.value); location.reload(); }; $('sens').value = G.getSens(); $('sens').oninput = e => G.setSens(+e.target.value);
  $('vMaster').value = Sfx.vol.master; $('vSfx').value = Sfx.vol.sfx; $('vAmb').value = Sfx.vol.amb; $('vMaster').oninput = e => Sfx.set('master', +e.target.value); $('vSfx').oninput = e => Sfx.set('sfx', +e.target.value); $('vAmb').oninput = e => Sfx.set('amb', +e.target.value);
  $('fchk').checked = G.showFps; $('fchk').onchange = e => { localStorage.setItem('taurFps', e.target.checked ? '1' : '0'); G.showFps = e.target.checked; if (!e.target.checked) $('fps').textContent = ''; };
  // lobby
  let lan = null; const link = () => { const local = /^(localhost|127\.|\[::1\])/.test(location.hostname); return (local && lan ? 'http://' + lan[0] + ':' + (location.port || 80) : location.origin) + '/?r=' + lobby.code; };
  $('bCopy').onclick = () => { const t = link(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => $('bCopy').textContent = 'COPIED!', () => { $('inviteLink').select(); document.execCommand('copy'); $('bCopy').textContent = 'COPIED!'; }); setTimeout(() => $('bCopy').textContent = 'COPY INVITE LINK', 1500); };
  $('inviteLink').onclick = e => e.target.select();
  $('bLeave').onclick = () => Net.send({ t: 'leave' }); $('bReady').onclick = () => { const me = lobby.players.find(p => p.id === myPid); Net.send({ t: 'ready', v: !(me && me.ready) }); }; $('bStart').onclick = () => Net.send({ t: 'start' });
  const hc = () => Net.send({ t: 'cfg', squads: +$('hSquads').value, squadSize: +$('hSize').value, diff: $('hDiff').value });
  $('hSquads').onchange = hc; $('hSize').onchange = hc; $('hDiff').onchange = hc; $('hSquads').oninput = e => $('hSquadsV').textContent = e.target.value; $('hSize').oninput = e => $('hSizeV').textContent = e.target.value; $('hLock').onchange = e => Net.send({ t: 'lock', v: e.target.checked });
  function renderLobby() {
    const L = lobby, host = L.host === myPid; const pub = L.cfg.mode === 'public'; $('inviteRow').classList.toggle('hidden', pub); $('roomId').textContent = pub ? '' : L.room; if (pub) { $('lobMode').textContent = 'ONLINE MATCH \u2014 ' + (L.state === 'countdown' ? 'starting…' : L.wait > 0 ? 'starts in ' + L.wait + 's' : 'starting…') + ' \u2022 ' + L.players.length + ' player' + (L.players.length > 1 ? 's' : '') + ' (AI bots fill the rest)'; } $('inviteLink').value = link(); if (!pub) $('lobMode').textContent = L.cfg.mode === 'custom' ? 'CUSTOM MATCH' : 'PRIVATE ROOM'; $('hostCtl').classList.toggle('hidden', !host || L.cfg.mode === 'solo' || pub);
    $('hSquads').value = L.cfg.squads; $('hSize').value = L.cfg.squadSize; $('hDiff').value = L.cfg.diff; $('hSquadsV').textContent = L.cfg.squads; $('hSizeV').textContent = L.cfg.squadSize; $('hLock').checked = L.locked;
    let h = ''; for (let s = 0; s < L.cfg.squads; s++) { const ps = L.players.filter(p => p.squad === s), bots = Math.max(0, L.cfg.squadSize - ps.length);
      h += `<div class="sq"><h3>SQUAD ${s + 1}${pub ? '' : '<button data-sq="' + s + '">JOIN</button>'}</h3>` + ps.map(p => `<div class="pl ${p.on ? '' : 'off'}"><img src="${thumb(p.char)}" alt=""><div class="n">${p.name.replace(/</g, '')}${p.id === L.host ? ' \u{1F451}' : ''}${p.id === myPid ? ' (you)' : ''}</div><span class="st ${p.ready || p.id === L.host ? 'r' : ''}">${!p.on ? 'RECONNECTING' : p.id === L.host ? 'HOST' : p.ready ? 'READY' : 'NOT READY'}</span>${host && p.id !== myPid ? `<button class="k" data-kick="${p.id}">KICK</button>` : ''}</div>`).join('') + (bots ? `<div class="bot">+ ${bots} AI bot${bots > 1 ? 's' : ''}</div>` : '') + '</div>'; }
    $('squads').innerHTML = h; $('squads').querySelectorAll('[data-sq]').forEach(b => b.onclick = () => Net.send({ t: 'squad', v: +b.dataset.sq })); $('squads').querySelectorAll('[data-kick]').forEach(b => b.onclick = () => Net.send({ t: 'kick', id: +b.dataset.kick }));
    const me = L.players.find(p => p.id === myPid); $('bReady').classList.toggle('hidden', host || pub); $('bReady').textContent = me && me.ready ? 'READY \u2713' : 'READY'; $('bStart').classList.toggle('hidden', !host || pub);
  }
  Net.on({ status: s => { const c = $('conn'); c.textContent = s.toUpperCase(); c.className = 'conn ' + s; if (s === 'offline') $('menuErr').textContent = 'Server unreachable.'; else if (s === 'online') $('menuErr').textContent = ''; },
    msg: m => {
      switch (m.t) {
        case 'stats': $('onlineCnt').textContent = '\u25CF ' + m.online + ' online now'; break;
        case 'hello': lan = m.lan && m.lan.length ? m.lan : null; $('onlineCnt').textContent = m.online ? '\u25CF ' + m.online + ' online now' : ''; break;
        case 'joined': myPid = m.pid; if (window._custom && !m.resumed) { Net.send({ t: 'cfg', ...window._custom }); window._custom = null; } history.replaceState(null, '', '/'); break;
        case 'lobby': lobby = m; if (m.state === 'countdown') { $('cdown').classList.remove('hidden'); $('cdNum').textContent = m.cd; } else $('cdown').classList.add('hidden');
          if (!G.st || !G.st.playing) { if (m.cfg.mode === 'solo') { /* auto-start in progress */ } else { screen('lobby'); renderLobby(); } } break;
        case 'err': $('menuErr').textContent = m.m; $('lobErr').textContent = m.m; setTimeout(() => $('lobErr').textContent = '', 3000); if (m.fatal) { screen('menu'); show('menuMain'); } break;
        case 'start': $('cdown').classList.add('hidden'); screen(null); $('menu').classList.add('hidden'); $('lobby').classList.add('hidden'); G.startMatch(m); break;
        case 'left': case 'kicked': G.stopMatch(); lobby = null; screen('menu'); show('menuMain'); if (m.t === 'kicked') $('menuErr').textContent = 'You were removed from the room.'; break;
        default: G.onMsg(m);
      }
      if (m.t === 'lobby' && m.state === 'lobby' && G.st && !G.st.playing) { /* match ended, back to lobby */ }
    } });
  // results / pause
  $('bResBack').onclick = () => { $('result').classList.add('hidden'); const L = lobby; G.stopMatch(); if (L && L.cfg.mode !== 'solo' && L.cfg.mode !== 'public') { screen('lobby'); } else { Net.send({ t: 'leave' }); screen('menu'); show('menuMain'); } };
  $('bQuit').onclick = () => { Net.send({ t: 'leave' }); G.stopMatch(); screen('menu'); show('menuMain'); }; $('bResume').onclick = () => G.requestPlay(); $('pauseOv').onclick = e => { if (e.target.closest('button')) return; G.requestPlay(); };
  $('bMenuBtn').onclick = () => { G.exitLock(); $('pauseOv').classList.remove('hidden'); $('pauseT').textContent = 'PAUSED'; };
  addEventListener('error', e => { if (e && e.message) G.err('error', { message: e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')' }); });
  // boot
  const q = new URLSearchParams(location.search).get('r'); Net.connect(); try { thumbs(); } catch (e) {}
  if (q) { show('panelFriends'); $('joinCode').value = q; const t = setInterval(() => { if (Net.open) { clearInterval(t); Net.send({ t: 'join', code: q, name: name(), char }); } }, 200); }
  else if (Net.session) { /* resume handled by Net on open; if a match is running server sends 'start' */ }
})();
