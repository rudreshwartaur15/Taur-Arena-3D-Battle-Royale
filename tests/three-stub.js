// Permissive THREE stub: lets the client LOGIC run in a headless browser (no rendering) to surface JS errors.
(function () {
  const mk = () => { const f = function () {}; return new Proxy(f, { get(t, p) { if (p === Symbol.toPrimitive) return () => 0; if (p === 'then') return undefined; if (p === 'children') return []; if (p === 'isMesh' || p === 'isObject3D') return false; if (!(p in t)) t[p] = mk(); return t[p]; }, set(t, p, v) { t[p] = v; return true; }, apply() { return mk(); }, construct() { return mk(); } }); };
  const T = new Proxy({}, { get(t, p) { if (p === 'WebGLRenderer') return function () { const cv = document.createElement('canvas'); const o = mk(); o.domElement = cv; o.shadowMap = { enabled: false }; return o; }; if (p === 'REVISION') return '128'; return mk(); } });
  window.THREE = T;
})();
