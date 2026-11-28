/* WebSocket client with automatic reconnect + session resume. */
const Net = (function () {
  let ws = null, h = {}, session = null, tries = 0, closing = false, status = 'offline', queue = [];
  try { session = JSON.parse(sessionStorage.getItem('taurSession') || 'null'); } catch (e) {}
  const url = () => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const setStatus = s => { status = s; if (h.status) h.status(s); };
  function connect() {
    closing = false; setStatus(tries ? 'reconnecting' : 'connecting'); try { ws = new WebSocket(url()); } catch (e) { return retry(); }
    ws.onopen = () => { tries = 0; setStatus('online'); if (session && session.room) send({ t: 'resume', room: session.room, pid: session.pid, secret: session.secret }); queue.forEach(m => send(m)); queue = []; };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.t === 'joined') { session = { room: m.room, pid: m.pid, secret: m.secret, code: m.code }; try { sessionStorage.setItem('taurSession', JSON.stringify(session)); } catch (x) {} }
      if ((m.t === 'left' || m.t === 'kicked' || (m.t === 'err' && m.fatal))) clearSession(); if (h.msg) h.msg(m); };
    ws.onclose = () => { if (closing) return setStatus('offline'); setStatus('reconnecting'); retry(); }; ws.onerror = () => {};
  }
  function retry() { tries++; if (tries > 40) return setStatus('offline'); setTimeout(connect, Math.min(5000, 400 * tries)); }
  function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); else if (o.t !== 'in' && o.t !== 'veh' && o.t !== 'fire') queue.push(o); }
  function clearSession() { session = null; try { sessionStorage.removeItem('taurSession'); } catch (e) {} }
  return { on(x) { h = x; }, connect, send, clearSession, get session() { return session; }, get status() { return status; }, get open() { return ws && ws.readyState === 1; } };
})();
