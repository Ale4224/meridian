/* Plays the game with a bot and prints a pacing log.  node tools/sim.js [hours] [active 0..1] [seed] */
const M = require('../src/engine.js');
const hours = +process.argv[2] || 6, act = process.argv[3] == null ? .6 : +process.argv[3];
if (process.env.CFG) { const c = JSON.parse(process.env.CFG); M.tune(c); Object.assign(M, c.G || {}); }
const wall = Date.now(), WALL = +process.env.WALL || 50; let seed = +process.argv[4] || 7; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const s = M.fresh(); let T = 0; const clock = () => `${Math.floor(T / 3600)}h${String(Math.floor(T / 60) % 60).padStart(2, '0')}`;
const say = (...a) => console.log(clock().padStart(6), ...a);
const rate = () => M.average(s, { max: 144 });
function climb(iter) { // imperfect human: random gear swaps kept when better
  M.align(s); let cur = rate();
  for (let q = 0; q < iter; q++) {
    const own = s.bodies.map((b, i) => i).filter(i => s.bodies[i].lvl), i = own[Math.floor(Math.random() * own.length)], g = s.gears[Math.floor(Math.random() * s.gears.length)];
    const save = s.bodies.map(b => [b.gear, b.phase]); if (!M.mount(s, i, g)) continue; M.align(s); const v = rate();
    if (v > cur) cur = v; else s.bodies.forEach((b, j) => { [b.gear, b.phase] = save[j]; });
  }
}
function great() { const set = [16, 14, 12, 10, 9, 8, 7, 5, 15].filter(g => s.gears.includes(g)); return set; }
let nextClimb = 0, lastRunGain = 0, runStart = 0, firsts = {}; const first = (k, ...a) => { if (!firsts[k]) { firsts[k] = 1; say(k, ...a); } };
let resMode = false, resUntil = 0;
const order = [8, 12, 2, 16, 3, 10, 14, 9, 15, 5, 7, 11, 13];
while (T < hours * 3600) {
  T += 1; if (Date.now() - wall > WALL * 1000) { say('wall limit'); break; }
  const tempo = M.tempo(s); s.frac += tempo; while (s.frac >= 1) { s.frac--;
    const e = M.step(s); if (e.syz) first('first syzygy', e.syz.R.toFixed(1)); if (e.mastery) say('MASTERY', e.mastery[0].name, e.mastery[1]); if (e.won) { say('*** GREAT YEAR ***'); T = 1e9; }
    if (e.cometNew && !resMode && Math.random() < act) { const M2 = M.mounted(s), want = Math.min(M2.length, 2 + Math.floor(Math.random() * 3)); s._save = s.bodies.map(b => b.phase); let k = 0; const tc = s.touch; s.bodies.forEach(b => { if (b.gear && k < want) { b.phase = M.mod(s.comet.beat, b.gear); k++; } }); s._res = tc; }
    if (e.comet && s._save) { s.bodies.forEach((b, i) => { b.phase = s._save[i] % (b.gear || 1); }); s._save = null; }
    if (e.n && Math.random() < act * .35 && !e.strike) M.hit(s, e.n);
  }
  M.auto(s);
  if (T > 1e8) break;
  // buy: decisions every 3 s, like a person
  if (T % 3) continue;
  for (let q = 0; q < 4; q++) {
    let best = null, br = Infinity; const cur = rate() || 1;
    for (let i = 0; i < M.nOrbits(s); i++) { if (!M.unlockedBody(s, i)) continue; const b = s.bodies[i];
      if (!b.lvl) { if (!M.freeGears(s).length) continue; const c = M.lvlCost(s, i, 1); if (s.light >= c) { M.buy(s, i, 1); first('orbit ' + (i + 1) + ' run' + s.presses); nextClimb = 0; best = null; break; } continue; }
      const nm = M.nextMile(b.lvl), n = nm && nm - b.lvl <= 5 ? nm - b.lvl : 1, c = M.lvlCost(s, i, n); if (c > s.light) continue; const o = b.lvl; b.lvl += n; const v = rate(); b.lvl = o; const r = c / (v - cur); if (r < br) { br = r; best = [i, n]; } }
    if (!best) break; M.buy(s, best[0], best[1]);
  }
  const own = s.bodies.filter(b => b.lvl).length, gc = M.gearCost(s);
  if (s.gears.length < (own === 9 ? 13 : own + 3) && s.light > gc * (M.freeGears(s).length ? 3 : 1)) { const g = order.find(g => !s.gears.includes(g)); if (g && M.cut(s, g)) { nextClimb = Math.min(nextClimb, T + 5); } }
  for (const d of M.TUNINGS.slice().sort((a, b) => M.tunCost(s, a.id) - M.tunCost(s, b.id))) if (M.buyTun(s, d.id)) break;
  for (const id of ['warm', 'keep', 'slot', 'auto', 'pulse', 'chart', 'orbit', 'wax', 'tail', 'over', 'unison']) if ((M.PERK[id].max === Infinity ? M.perkCost(s, id) < s.wax * .5 : true) && M.buyPerk(s, id)) first('perk ' + id + (s.perks[id]), 'wax left', s.wax);
  while (s.slots.length < M.slotsN(s) && s.discs.length > s.slots.length) { const d = s.discs.filter(d => !s.slots.includes(d.id)).sort((a, b) => M.density(b) - M.density(a))[0]; if (!d) break; M.playDisc(s, d.id); }
  if (!resMode && T > nextClimb && own > 1) { climb(40); nextClimb = T + 90; }
  // time to press?
  const g = M.waxGain(s), runT = T - runStart;
  if (process.env.V && T % 600 < 3) say('  light', M.fmt(s.run), 'rate', M.fmt(rate() * M.tempo(s)), 'res', M.fmt(s.resTotal), 'wax+', g, 'lv', s.bodies.map(b => b.lvl).join('/'), 'g', M.mounted(s).map(b => b.gear).join(','));
  if (T % 60 < 3 && !resMode) { const r = g / runT; // press at the best wax per second
    if (g >= 1 && r < lastRunGain && runT > 480) {
      const st = M.STARS.filter(x => s.waxTotal >= x.need * 0 && s.presses >= x.need && x.goals.length && (s.mastery[x.id] || 0) < 3 && x.goals[s.mastery[x.id] || 0] < s.run / 1e2)[0];
      const d = M.press(s, st ? st.id : 'ember'); say(`press #${s.presses} +${g} wax after ${Math.round(runT / 60)}m light ${M.fmt(d.light)} disc ${M.density(d).toFixed(2)} res ${M.fmt(s.resTotal)} tempo ${M.tempo(s)} atlas ×${M.atlasBonus(s).toFixed(2)} → ${s.star}`);
      const best = s.discs.slice().sort((a, b) => M.density(b) - M.density(a)).slice(0, M.slotsN(s)); s.slots = best.map(x => x.id);
      runStart = T; lastRunGain = 0; nextClimb = 0; resMode = false; } else lastRunGain = Math.max(lastRunGain, r); }
  if (M.nOrbits(s) === 9 && s.bodies[8].lvl && !resMode) { const set = great(); if (set.length === 9) { const o = s.bodies.map((b, i) => i); s.bodies.forEach(b => { b.gear = 0; }); set.forEach((g, i) => { s.bodies[i].gear = g; }); M.align(s); resMode = true; say('attempting Great Year, cycle', M.cycle(s), 'tempo', M.tempo(s)); } }
  
}
console.log('end', clock(), 'total', M.fmt(s.total), 'presses', s.presses, 'perks', JSON.stringify(s.perks), 'tun', JSON.stringify(s.tun), 'mastery', JSON.stringify(s.mastery));
if (process.env.OUT) require('fs').writeFileSync(process.env.OUT, JSON.stringify(s));
