/* Mobile: go fullscreen + lock landscape on the first tap (Android Chrome). */
(function () {
  if (!G.isTouch) return; let done = false;
  async function go() { if (done) return; const el = document.documentElement; try { if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {} try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) {} done = !!document.fullscreenElement; }
  addEventListener('pointerup', go, true); addEventListener('click', go, true);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) done = false; });
})();
