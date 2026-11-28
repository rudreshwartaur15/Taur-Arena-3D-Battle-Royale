// Verifies the shared world: houses build, stairs/balcony/roof are reachable by real physics, walls block, doors admit.
const TA = require('../shared/core.js'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
for (const seed of [1, 7, 1234, 99999]) {
  const w = TA.buildWorld(seed); ok(w.houses.length >= 11, `seed ${seed}: ${w.houses.length} houses, ${w.B.length} colliders`);
  // walk a path of waypoints with the real physics; returns final actor
  function walk(a, pts, speed = 6.5) { for (const [tx, tz] of pts) { for (let i = 0; i < 900; i++) { const dx = tx - a.x, dz = tz - a.z, l = Math.hypot(dx, dz); if (l < .25) break; TA.stepActor(w, a, dx / l * speed, dz / l * speed, 1 / 30, false, false); } } return a; }
  let good = 0, balc = 0, roof = 0, tot = 0;
  for (const h of w.houses) {
    tot++; const a = { x: h.door[0], y: 0, z: h.door[1] + 2.5, vy: 0 };
    a.y = TA.floorY(w, a.x, a.z, 0);
    // enter through front door -> corridor door -> stair-1 bottom -> top -> into floor 2 east room
    const xi1 = h.x1 - .35, zi0 = h.z0 + .35;
    walk(a, [[h.door[0], h.z1 - 1.2], [h.door[0], h.z + h.d / 6 + 1.2], [h.door[0], h.z + h.d / 6 - .2], [h.stairBot[0], h.stairBot[1] - .5], [h.stairBot[0], h.stairTop[1]]]);
    const up1 = a.y > TA.FH - .5; if (up1) good++;
    // from stair-1 top go west through upper door (z = cz+d/4), to stair 2 bottom, climb to roof
    walk(a, [[h.x + h.w / 6 + 1.2, h.stairTop[1] + 1.6], [h.x + h.w / 6 + 1.2, h.z + h.d / 4], [h.x + h.w / 6 - 1.2, h.z + h.d / 4], [h.stair2Bot[0], h.z + h.d / 4], [h.stair2Bot[0], h.stair2Bot[1] - .5], [h.stair2Bot[0], h.stair2Top[1]]]);
    if (a.y > TA.FH * 2 - .5) roof++;
    // balcony: from floor 2 go to balcony door
    const b = { x: h.x0 + 3.5, y: TA.FH, z: h.z1 - 1.5, vy: 0 }; walk(b, [[h.x0 + 3.5, h.z1 + 1.0]]); if (Math.abs(b.y - TA.FH) < .05 && b.z > h.z1 + .5) balc++;
  }
  ok(good === tot, `seed ${seed}: stairs to floor 2 reachable in ${good}/${tot} houses`);
  ok(roof === tot, `seed ${seed}: floor 2 -> roof reachable in ${roof}/${tot} houses`);
  ok(balc === tot, `seed ${seed}: balcony reachable (door -> balcony) in ${balc}/${tot} houses`);
  let jumped = 0; for (const h of w.houses) { const wx = h.x - h.w * .38, a = { x: wx, y: TA.groundY(wx, h.z1 + 1.5), z: h.z1 + 1.5, vy: 0 }; for (let i = 0; i < 150; i++) { TA.stepActor(w, a, 0, -5, 1 / 30, a.z < h.z1 + 1.4, false); } if (a.z < h.z1 - .6) jumped++; }
  ok(jumped === w.houses.length, `seed ${seed}: can jump in through ground-floor windows in ${jumped}/${w.houses.length} houses`);
  const h = w.houses[0], c = { x: h.x + h.w / 2 + 3, y: 0, z: h.z, vy: 0 }; walk(c, [[h.x, h.z]]); ok(c.x > h.x1 + .2, `seed ${seed}: solid outer wall blocks walking through`);
  const hit = TA.rayWorld(w, h.x1 + 5, 1.5, h.z, -1, 0, 0, 20); ok(hit < 6, `seed ${seed}: ray stopped by house wall at ${hit.toFixed(1)}`);
}
console.log(fails ? `${fails} FAILED` : 'ALL WORLD TESTS PASSED'); process.exit(fails ? 1 : 0);
