/* Procedural WebAudio sound (no audio files): weapons, footsteps, engine, landing, pickups, reload, explosions, ambience. */
const Sfx = (function () {
  let ctx = null, master, sfxG, ambG, noiseBuf, eng = null, amb = null; const vol = { master: .8, sfx: 1, amb: .6 }; let lastStep = 0;
  try { Object.assign(vol, JSON.parse(localStorage.getItem('taurVol') || '{}')); } catch (e) {}
  function init() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); sfxG = ctx.createGain(); ambG = ctx.createGain(); sfxG.connect(master); ambG.connect(master); master.connect(ctx.destination); apply();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; startAmbience(); }
  function apply() { if (!ctx) return; master.gain.value = vol.master; sfxG.gain.value = vol.sfx; ambG.gain.value = vol.amb; try { localStorage.setItem('taurVol', JSON.stringify(vol)); } catch (e) {} }
  function noise(dur, f0, f1, g, type, q, dest, delay) { if (!ctx) return; const t = ctx.currentTime + (delay || 0), s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q || 1;
    const e = ctx.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(e); e.connect(dest || sfxG); s.start(t, Math.random()); s.stop(t + dur + .05); }
  function tone(freq, f2, dur, g, type, delay, dest) { if (!ctx) return; const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); const e = ctx.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(e); e.connect(dest || sfxG); o.start(t); o.stop(t + dur + .05); }
  const att = d => Math.max(0, 1 - d / 140); // distance attenuation
  const api = {
    vol, apply, init, set(k, v) { vol[k] = v; apply(); },
    shot(w, dist) { if (!ctx) return; const a = att(dist || 0); if (a <= 0) return; const P = [[.25, 1800, 300, .5, .9], [.12, 3200, 500, .55, .6], [.2, 2600, 250, .8, 1.2], [.35, 1400, 150, 1.0, 1.6], [.7, 2200, 120, 1.0, 2.4]][w] || [.2, 2000, 300, .6, 1];
      noise(P[0], P[1], P[2], P[3] * a, 'lowpass', 1); tone(P[4] * 140, 40, P[0], .5 * a * (P[4] / 2), 'sine'); if (w === 4 || w === 3) noise(.5, 600, 100, .25 * a, 'lowpass', 1, null, .05); },
    reload(w) { tone(900, 500, .05, .25, 'square'); tone(700, 400, .05, .25, 'square', .55); tone(1200, 800, .04, .3, 'square', 1.1 + (w === 3 ? .4 : 0)); noise(.08, 3000, 1000, .2, 'bandpass', 2, null, .5); },
    empty() { tone(1500, 1000, .03, .2, 'square'); },
    step(speed, swim) { if (!ctx) return; const t = performance.now(); if (t - lastStep < (swim ? 650 : 520 / Math.max(.6, speed / 5))) return; lastStep = t; if (swim) noise(.25, 900, 300, .18, 'lowpass'); else noise(.09, 700 + Math.random() * 300, 200, .22, 'lowpass'); },
    land(h) { noise(.25, 600, 80, Math.min(.8, .2 + h * .04), 'lowpass'); tone(90, 40, .18, .35); },
    pickup() { tone(660, 990, .09, .22, 'triangle'); tone(990, 1320, .1, .2, 'triangle', .08); },
    hit() { tone(1800, 900, .05, .25, 'square'); }, hurt() { noise(.15, 500, 150, .4, 'lowpass'); tone(160, 80, .15, .3, 'sawtooth'); },
    boom(dist) { const a = att((dist || 0) * .6); if (a <= 0) return; noise(1.2, 1200, 60, 1.1 * a, 'lowpass'); tone(110, 28, .9, .9 * a, 'sine'); },
    click() { tone(800, 600, .04, .15, 'square'); }, jump() { noise(.12, 500, 200, .15, 'lowpass'); },
    chute() { noise(.5, 1500, 300, .45, 'lowpass'); tone(200, 80, .3, .25, 'triangle'); },
    plane(g) { if (!ctx) return; noise(.4, 300, 200, .12 * g, 'lowpass'); }, heal() { tone(520, 780, .2, .2, 'sine'); tone(780, 1040, .25, .18, 'sine', .15); }, down() { tone(300, 80, .6, .4, 'sawtooth'); },
    engine(on, speedN, kind) { if (!ctx) return; if (!on) { if (eng) { eng.g.gain.setTargetAtTime(0, ctx.currentTime, .1); } return; }
      if (!eng) { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 600; o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxG); g.gain.value = 0; o.start(); o2.start(); eng = { o, o2, f, g }; }
      const base = kind === 'bike' ? 70 : kind === 'truck' ? 40 : kind === 'sports' ? 62 : 50, fr = base + speedN * (kind === 'sports' ? 190 : 140); eng.o.frequency.setTargetAtTime(fr, ctx.currentTime, .08); eng.o2.frequency.setTargetAtTime(fr * .5, ctx.currentTime, .08); eng.f.frequency.setTargetAtTime(400 + speedN * 900, ctx.currentTime, .1); eng.g.gain.setTargetAtTime(.1 + speedN * .12, ctx.currentTime, .1); },
    vehPass(d, speedN) { /* distant vehicles are silent for performance */ }
  };
  function startAmbience() { amb = ctx.createBufferSource(); amb.buffer = noiseBuf; amb.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = ctx.createGain(); g.gain.value = .12; amb.connect(f); f.connect(g); g.connect(ambG); amb.start();
    (function bird() { if (ctx) { const f0 = 2400 + Math.random() * 1500; tone(f0, f0 * 1.4, .08, .05, 'sine', 0, ambG); tone(f0 * 1.2, f0 * 1.6, .07, .05, 'sine', .12, ambG); } setTimeout(bird, 3500 + Math.random() * 7000); })(); }
  return api;
})();
