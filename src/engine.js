/* Meridian: game rules. No DOM in here, so tools/sim.js can play the same game headlessly. */
(function (root) {
  'use strict';

  const DISC = 48;            // cells on a record
  const MAXG = 16;
  const GREAT_YEAR = 5040;

  const BODIES = [
    { name: 'Mote',    cost: 4,     val: 1,     hue: '#f3ead2' },
    { name: 'Pebble',  cost: 80,    val: 5,     hue: '#f0b35a' },
    { name: 'Ember',   cost: 3500,   val: 32,    hue: '#f08a6c' },
    { name: 'Tide',    cost: 2e5, val: 240,   hue: '#7fc4d8' },
    { name: 'Moss',    cost: 2e7,   val: 2100, hue: '#a5cf6f' },
    { name: 'Veil',    cost: 3e9,   val: 2.2e4, hue: '#c5a6e6' },
    { name: 'Giant',   cost: 8e11, val: 3e5, hue: '#dcb27c' },
    { name: 'Crown',   cost: 4e14,  val: 5e6,   hue: '#f2a5bd' },
    { name: 'Exile',   cost: 5e21,  val: 4e10, hue: '#dfe9f5' },
  ];
  let GROW = 1.22;
  let MILES = [10, 25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800];

  const TUNINGS = [
    { id: 'tempo', name: 'Escapement', max: 10, cost: 6, mul: 2.9, desc: l => `The clockwork beats faster. Now ${(2 + .25 * l).toFixed(2)} beats a second.`, step: '+0.25 beats/s' },
    { id: 'chord', name: 'Sympathy', max: 10, cost: 10, mul: 3.2, desc: l => `Every extra body in a conjunction multiplies more.`, step: '+0.04 chord base' },
    { id: 'hammer', name: 'Hammer', max: 6, cost: 8, mul: 3.6, desc: l => `Full fervor is worth more. Now ×${(2 + .5 * l).toFixed(1)}.`, step: '+0.5 at full fervor' },
    { id: 'lens', name: 'Long lens', max: 5, cost: 15, mul: 3.6, desc: l => `Comets pay more and are spotted sooner.`, step: '+30% comet light, +3 s warning' },
    { id: 'cutter', name: 'Fine cutter', max: 4, cost: 20, mul: 5, desc: l => `Cutting new gears costs less.`, step: 'gear cost ÷5' },
    { id: 'octave', name: 'Octaves', max: 5, cost: 25, mul: 3.4, desc: l => `A body that crosses alongside its octave (a gear twice or half its own) pays more.`, step: '+25% for octave pairs' },
    { id: 'prime', name: 'Prime teeth', max: 5, cost: 30, mul: 3.4, desc: l => `Mounted prime gears of 5 or more (5, 7, 11, 13) raise the resonance of every syzygy.`, step: '+12% per prime gear' },
    { id: 'beacon', name: 'Beacon', max: Infinity, cost: 40, mul: 2.2, desc: l => `The star burns brighter. All light ×${fmt(Math.pow(1.3, l))}.`, step: 'light ×1.3' },
  ];

  // Perk positions are on a 100×64 star chart.
  const PERKS = [
    { id: 'warm',   name: 'Warm start',    x: 12, y: 40, max: 1, cost: 2,  req: [], desc: 'Begin every run with the first three orbits already at level 10.' },
    { id: 'keep',   name: 'Gear drawer',   x: 26, y: 24, max: 3, cost: 4, mul: 4, req: ['warm'], desc: 'Keep mounted gears after a pressing: 3, then 6, then all of them.' },
    { id: 'slot',   name: 'Turntables',    x: 27, y: 52, max: 3, cost: 6, mul: 7, req: ['warm'], desc: 'Play one more record at the same time.' },
    { id: 'auto',   name: 'Apprentice',    x: 41, y: 14, max: 1, cost: 12,  req: ['keep'], desc: 'An apprentice levels up your bodies for you. Switch it on in Orbits.' },
    { id: 'pulse',  name: 'Metronome',     x: 42, y: 36, max: 2, cost: 15, mul: 5, req: ['keep'], desc: 'Fervor never falls below 30%, then 60%.' },
    { id: 'wax',    name: 'Bright wax',    x: 43, y: 57, max: Infinity, cost: 8, mul: 2.2, req: ['slot'], desc: 'All light ×2 per level.' },
    { id: 'chart',  name: 'Chartmaker',    x: 56, y: 22, max: 1, cost: 35, req: ['auto', 'pulse'], desc: 'Every rank in the Atlas counts double.' },
    { id: 'tail',   name: 'Comet lure',    x: 58, y: 44, max: 1, cost: 25, req: ['pulse', 'wax'], desc: 'Comets visit twice as often.' },
    { id: 'orbit',  name: 'Ninth orbit',   x: 71, y: 12, max: 1, cost: 120, req: ['chart'], desc: 'Room for one more body, the Exile. The Great Year needs all nine.' },
    { id: 'over',   name: 'Overdub',       x: 73, y: 53, max: 1, cost: 220, req: ['tail'], desc: 'New records also capture the records that were playing.' },
    { id: 'unison', name: 'Unison gear',   x: 85, y: 33, max: 1, cost: 400, req: ['orbit', 'over'], desc: 'A one-toothed gear for the rack. Its body crosses on every beat.' },
  ];

  const STARS = [
    { id: 'ember', name: 'Ember', need: 0, rule: 'An ordinary star with no special rules.', reward: '', goals: [] },
    { id: 'binary', name: 'Binary', need: 1, rule: 'A second meridian hangs below the star. Even gears cross both. All light ÷20.', reward: '+0.03 chord base per tier', goals: [1e11, 1e17, 1e25] },
    { id: 'eclipse', name: 'Eclipse', need: 1, rule: 'A body that crosses alone pays nothing, and light ÷10.', reward: 'Syzygies pay +100% light per tier', goals: [1e11, 1e17, 1e25] },
    { id: 'pulsar', name: 'Pulsar', need: 3, rule: 'Tempo ×2. Gears with fewer than 6 teeth slip and cannot be mounted. Light ÷50.', reward: '+0.25 beats/s per tier', goals: [1e12, 1e19, 1e27] },
    { id: 'drifter', name: 'Drifter', need: 3, rule: 'Every syzygy knocks one body out of place. Light ÷10, resonance ×3.', reward: 'Resonance +40% per tier', goals: [1e12, 1e19, 1e27] },
    { id: 'silence', name: 'Silence', need: 5, rule: 'No records and no fervor.', reward: 'All light ×3 per tier', goals: [1e13, 1e19, 1e26] },
  ];
  const STAR = Object.fromEntries(STARS.map(s => [s.id, s]));
  const TUN = Object.fromEntries(TUNINGS.map(s => [s.id, s]));
  const PERK = Object.fromEntries(PERKS.map(s => [s.id, s]));

  const RANKS = [1, 25, 250, 2500];
  const RATIO_NAMES = { '1:1': 'unison', '1:2': 'octave', '2:3': 'fifth', '3:4': 'fourth', '4:5': 'major third', '5:6': 'minor third', '3:5': 'major sixth', '5:8': 'minor sixth', '1:3': 'twelfth', '1:4': 'double octave', '1:8': 'triple octave', '1:16': 'fourth octave', '8:9': 'whole tone', '15:16': 'semitone', '4:7': 'harmonic seventh', '5:9': 'minor seventh', '8:15': 'major seventh', '6:7': 'septimal third', '5:7': 'tritone', '7:10': 'tritone' };

  const gcd = (a, b) => { while (b) { const t = a % b; a = b; b = t; } return a; };
  const lcm = (a, b) => a / gcd(a, b) * b;
  const mod = (a, b) => ((a % b) + b) % b;
  function interval(a, b) { const g = gcd(a, b), x = Math.min(a, b) / g, y = Math.max(a, b) / g; const name = RATIO_NAMES[`${x}:${y}`] || 'wild interval'; return { ratio: `${y}:${x}`, name, art: name[0] === 'o' ? 'an' : 'a' }; }

  const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmt(x, d) {
    if (!isFinite(x)) return '∞';
    if (x < 0) return '-' + fmt(-x, d);
    if (x < 1000) { if (x >= 100 || Number.isInteger(x)) return Math.floor(x).toString(); return x.toFixed(d != null ? d : x < 10 ? 2 : 1).replace(/\.?0+$/, ''); }
    const e = Math.floor(Math.log10(x) + 1e-9), k = Math.floor(e / 3);
    if (k < SUF.length) { const m = x / Math.pow(10, 3 * k); return (m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2)) + SUF[k]; }
    return (x / Math.pow(10, e)).toFixed(2) + 'e' + e;
  }

  function fresh() {
    return {
      v: 1, beat: 0, frac: 0, light: 4, run: 0, total: 0, res: 0, resTotal: 0, wax: 0, waxTotal: 0,
      bodies: BODIES.map(() => ({ lvl: 0, gear: 0, phase: 0, last: 0 })),
      gears: [4, 6], cuts: 0, fervor: 0, struck: -1, pend: -1,
      atlas: new Array((MAXG + 1) * (MAXG + 1)).fill(0),
      tun: {}, perks: {}, discs: [], slots: [], discNo: 0,
      star: 'ember', mastery: {}, presses: 0,
      comet: null, cometAt: 120, comets: 0, bestComet: 0,
      lastSyz: 0, touch: 0, syz: 0, bestSyz: 0, autoOn: true,
      runBeats: 0, won: 0, strikes: 0, seen: {}, started: Date.now(), saved: Date.now(), played: 0,
    };
  }

  const G = {};   // game API
  const t = (s, id) => s.tun[id] || 0, p = (s, id) => s.perks[id] || 0, m = (s, id) => s.mastery[id] || 0;
  let hold = -1;  // body being dragged

  G.nOrbits = s => 8 + p(s, 'orbit');
  G.eff = (s, g) => s.star === 'binary' && g % 2 === 0 ? g / 2 : g;
  G.mounted = s => s.bodies.filter(b => b.lvl && b.gear);
  G.tempo = s => (2 + .25 * t(s, 'tempo') + .25 * m(s, 'pulsar')) * (s.star === 'pulsar' ? 2 : 1);
  G.chordBase = s => 1.5 + .04 * t(s, 'chord') + .03 * m(s, 'binary');
  G.atlasBonus = s => { let r = 0; for (const c of s.atlas) if (c) r += G.rank(c); return 1 + r * .02 * (p(s, 'chart') ? 2 : 1); };
  G.rank = c => c >= 2500 ? 4 : c >= 250 ? 3 : c >= 25 ? 2 : c >= 1 ? 1 : 0;
  G.starMult = s => ({ binary: 1 / 20, eclipse: 1 / 10, pulsar: 1 / 50, drifter: 1 / 10 })[s.star] || 1;
  G.baseMult = s => G.atlasBonus(s) * Math.pow(1.3, t(s, 'beacon')) * Math.pow(2, p(s, 'wax')) * Math.pow(3, m(s, 'silence')) * G.starMult(s);
  G.fervorMult = s => s.star === 'silence' ? 1 : 1 + s.fervor * (1 + .5 * t(s, 'hammer'));
  G.fervorFloor = s => s.star === 'silence' ? 0 : .3 * p(s, 'pulse');
  G.miles = l => { let k = 0; while (k < MILES.length && l >= MILES[k]) k++; return k; };
  G.nextMile = l => MILES.find(x => x > l) || null;
  G.bodyVal = (s, i) => BODIES[i].val * s.bodies[i].lvl * Math.pow(2, G.miles(s.bodies[i].lvl));
  G.lvlCost = (s, i, n) => { const l = s.bodies[i].lvl, a = BODIES[i].cost * Math.pow(GROW, l); return a * (Math.pow(GROW, n) - 1) / (GROW - 1); };
  G.maxLvls = (s, i, budget) => { const a = BODIES[i].cost * Math.pow(GROW, s.bodies[i].lvl); return Math.max(0, Math.floor(Math.log((budget == null ? s.light : budget) * (GROW - 1) / a + 1) / Math.log(GROW) + 1e-9)); };
  G.gearCost = s => 60 * Math.pow(9 + s.cuts * 1.2, s.cuts) / Math.pow(5, t(s, 'cutter'));
  G.freeGears = s => s.gears.filter(g => !s.bodies.some(b => b.gear === g) && G.canMount(s, g));
  G.canMount = (s, g) => !(s.star === 'pulsar' && g < 6);
  G.cycle = s => G.mounted(s).reduce((a, b) => lcm(a, G.eff(s, b.gear)), 1);
  const crosses = (s, b, beat) => b.lvl && b.gear && mod(beat - b.phase, G.eff(s, b.gear)) === 0;
  G.crosses = crosses;
  G.setHold = i => { hold = i; };
  G.getHold = () => hold;

  G.slotsN = s => 1 + p(s, 'slot');
  G.discAt = (d, beat) => d.cells[mod(beat - (d.off || 0), DISC)];
  G.ghosts = (s, beat) => { if (s.star === 'silence') return 0; let n = 0; for (const id of s.slots) { const d = s.discs.find(x => x.id === id); if (d) n += G.discAt(d, beat); } return n; };
  function ghostTable(s) { const a = new Array(DISC); for (let i = 0; i < DISC; i++) a[i] = G.ghosts(s, i); return a; }
  G.cellVal = n => n >= 8 ? 4 : n >= 6 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0;

  const octaveOf = (S, b, s) => { for (const o of S) if (o !== b && (o.gear === b.gear * 2 || o.gear * 2 === b.gear)) return true; return false; };

  /* Average light per beat once every body carries a full charge. Ignores fervor. */
  G.average = function (s, opts) {
    const act = []; s.bodies.forEach((b, i) => { if (b.lvl && b.gear) act.push({ b, i, e: G.eff(s, b.gear), v: G.bodyVal(s, i) }); });
    if (!act.length) return 0;
    const gh = ghostTable(s), k = G.chordBase(s), oct = .25 * t(s, 'octave');
    let L = act.reduce((a, x) => lcm(a, x.e), 1); const n0 = act.length;
    if (s.slots.length) L = lcm(L, DISC);
    const N = Math.min(L, (opts && opts.max) || 1680), at = s.beat + 1;
    let sum = 0;
    for (let q = 0; q < N; q++) {
      const beat = at + q; let raw = 0, n = 0; const S = [];
      for (const x of act) if (mod(beat - x.b.phase, x.e) === 0) { n++; S.push(x); }
      if (!n) continue;
      if (n === 1 && s.star === 'eclipse') continue;
      for (const x of S) { let v = x.v * x.e; if (oct) for (const o of S) if (o.b.gear === x.b.gear * 2 || o.b.gear * 2 === x.b.gear) { v *= 1 + oct; break; } raw += v; }
      let pay = raw * Math.pow(k, n - 1 + gh[mod(beat, DISC)]);
      if (n === n0 && n >= 3) pay *= G.syzLight(s);
      sum += pay;
    }
    return sum / N * G.baseMult(s);
  };
  G.syzLight = s => 2 + m(s, 'eclipse');

  G.resGain = function (s, e, n) {
    const primes = G.mounted(s).filter(b => [5, 7, 11, 13].includes(b.gear)).length;
    return .12 * Math.pow(e, 1.2) * Math.pow(1.5, n - 3) * (1 + .12 * t(s, 'prime') * primes) * (1 + .4 * m(s, 'drifter')) * (s.star === 'drifter' ? 3 : 1);
  };
  G.sinceTouch = s => s.beat - Math.max(s.lastSyz, s.touch);
  G.nextSyz = function (s, limit) {   // beats until every mounted body crosses together, or -1
    const M = G.mounted(s); if (M.length < 3) return -1;
    let r = 0, md = 1; // incremental CRT
    for (const b of M) {
      const g = G.eff(s, b.gear), a = mod(b.phase, g); let k = 0;
      while (k < g && mod(r, g) !== a) { r += md; k++; }
      if (mod(r, g) !== a) return -1;
      md = lcm(md, g); r %= md;
    }
    let d = mod(r - s.beat, md); if (d === 0) d = md; return d;
  };

  /* Advance one beat. Returns what happened, for the UI to show. */
  G.step = function (s, offline) {
    s.beat++; s.runBeats++;
    const beat = s.beat, S = [], ids = [];
    s.bodies.forEach((b, i) => { if (i !== hold && crosses(s, b, beat)) { S.push(b); ids.push(i); } });
    const n = S.length, gh = G.ghosts(s, beat), ev = { beat, n, gh, ids, pay: 0 };
    const tempo = G.tempo(s);
    // Fervor cools: full to empty in about 80 seconds.
    const fl = G.fervorFloor(s);
    s.fervor = Math.max(fl, s.fervor - 1 / (80 * tempo));

    if (n) {
      let raw = 0; const oct = .25 * t(s, 'octave');
      for (let j = 0; j < n; j++) {
        const b = S[j], e = Math.min(beat - b.last, G.eff(s, b.gear)); let v = G.bodyVal(s, ids[j]) * e;
        if (oct && octaveOf(S, b)) v *= 1 + oct;
        raw += v; b.last = beat;
      }
      if (n === 1 && s.star === 'eclipse') raw = 0;
      let pay = raw * Math.pow(G.chordBase(s), n - 1 + gh) * (offline ? G.baseMultC(s) : G.baseMult(s)) * G.fervorMult(s);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const x = Math.min(S[a].gear, S[b].gear), y = Math.max(S[a].gear, S[b].gear), key = y * (MAXG + 1) + x, r0 = G.rank(s.atlas[key]);
        s.atlas[key]++; const r1 = G.rank(s.atlas[key]);
        if (r1 > r0) { baseCache = null; (ev.ranks = ev.ranks || []).push([x, y, r1]); }
      }
      const mt = G.mounted(s).length;
      if (n === mt && n >= 3) {
        const c = G.cycle(s), e = Math.min(c, beat - Math.max(s.lastSyz, s.touch));
        if (e > 0) {
          const R = G.resGain(s, e, n);
          pay *= G.syzLight(s); s.res += R; s.resTotal += R; s.lastSyz = beat; s.syz++; s.bestSyz = Math.max(s.bestSyz, e);
          ev.syz = { e, R, n };
          if (n === 9 && e >= GREAT_YEAR && !s.won) { s.won = Date.now(); ev.won = true; }
          if (s.star === 'drifter') { const M = G.mounted(s), b = M[Math.floor(Math.random() * M.length)]; b.phase = mod(b.phase + 1, b.gear); s.touch = beat; ev.drift = true; }
        }
      }
      ev.pay = pay;
      if (s.pend === beat) { ev.strike = true; G.hit(s, n); }
      G.earn(s, pay, ev);
    } else if (s.pend === beat) { ev.miss = true; s.fervor = Math.max(fl, s.fervor - .08); }
    s.lastEv = { beat, n, pay: ev.pay };

    if (!offline) {
      if (s.comet && s.comet.beat === beat) {
        ev.comet = { n, light: 0 };
        if (n) { const L = G.average(s) * tempo * (1 + s.fervor) * G.cometSecs(s, n); ev.comet.light = L; s.comets++; s.bestComet = Math.max(s.bestComet, n); G.earn(s, L, ev); }
        s.comet = null; s.cometAt = beat + Math.round(tempo * (70 + Math.random() * 40) / (p(s, 'tail') ? 2 : 1));
      } else if (!s.comet && beat >= s.cometAt && G.mounted(s).length >= 2) {
        s.comet = { born: beat, beat: beat + Math.round(tempo * (13 + 3 * t(s, 'lens'))), a: Math.random() }; ev.cometNew = true;
      }
    }
    return ev;
  };
  G.cometSecs = (s, n) => 10 * Math.pow(n, 1.5) * (1 + .3 * t(s, 'lens'));
  let baseCache = null;
  G.baseMultC = s => baseCache != null ? baseCache : (baseCache = G.baseMult(s));

  G.earn = function (s, x, ev) {
    s.light += x; s.run += x; s.total += x;
    const st = STAR[s.star];
    if (st.goals.length) { let k = m(s, st.id); while (k < 3 && s.run >= st.goals[k]) { k++; s.mastery[st.id] = k; if (ev) ev.mastery = [st, k]; } }
  };
  G.hit = (s, n) => { s.strikes++; s.fervor = Math.min(1, s.fervor + .05 + .015 * (n - 1)); };

  /* Player strikes the meridian. Uses the nearest beat; returns 'early' (pending), 'hit', 'miss' or null. */
  G.strike = function (s) {
    if (s.star === 'silence') return null;
    if (s.frac < .5) {              // just after a beat
      if (s.struck === s.beat) return null; s.struck = s.beat;
      if (s.lastEv && s.lastEv.beat === s.beat && s.lastEv.n) { G.hit(s, s.lastEv.n); return 'hit'; }
      s.fervor = Math.max(G.fervorFloor(s), s.fervor - .08); return 'miss';
    }
    if (s.struck === s.beat + 1) return null; s.struck = s.pend = s.beat + 1; return 'early';
  };

  // ---- Actions ----
  G.unlockedBody = (s, i) => i < G.nOrbits(s) && (i === 0 || s.bodies[i - 1].lvl > 0);
  G.buy = function (s, i, n) {
    if (!G.unlockedBody(s, i) || n < 1) return false;
    const c = G.lvlCost(s, i, n), b = s.bodies[i]; if (s.light < c * (1 - 1e-12)) return false;
    if (!b.lvl) { const f = G.freeGears(s); if (!f.length) return false; b.gear = f[0]; b.phase = mod(s.beat + 1 + Math.floor(b.gear / 2), b.gear); b.last = s.beat; s.touch = s.beat; }
    s.light = Math.max(0, s.light - c); b.lvl += n; return true;
  };
  G.cut = function (s, g) { const c = G.gearCost(s); if (s.gears.includes(g) || s.light < c || (g === 1 && !p(s, 'unison')) || g < 1 || g > MAXG) return false; s.light -= c; s.gears.push(g); s.gears.sort((a, b) => a - b); s.cuts++; return true; };
  G.mount = function (s, i, g) {   // swaps when another body has the gear; g=0 parks the body
    const b = s.bodies[i]; if (!b.lvl || (g && (!s.gears.includes(g) || !G.canMount(s, g)))) return false;
    const o = g ? s.bodies.find(x => x !== b && x.gear === g) : null, old = b.gear;
    const near = s.beat + 1 + (b.gear ? mod(b.phase - s.beat - 1, b.gear) : 0); // keep its next crossing beat
    if (o) { const n2 = s.beat + 1 + mod(o.phase - s.beat - 1, o.gear); o.gear = old; o.phase = old ? mod(n2, old) : 0; }
    b.gear = g; b.phase = g ? mod(near, g) : 0; s.touch = s.beat; return true;
  };
  G.setPhase = function (s, i, ph) { const b = s.bodies[i]; if (!b.gear) return; ph = mod(ph, b.gear); if (ph !== b.phase) { b.phase = ph; s.touch = s.beat; } };
  /* Bring every body to one shared crossing, on whichever upcoming beat suits the records best. */
  G.align = function (s) {
    const M = G.mounted(s); if (M.length < 2) return false;
    let best = -1, bt = 0; const T0 = s.beat + 2, span = s.slots.length ? DISC : 1;
    for (let q = 0; q < span; q++) { M.forEach(b => { b.phase = mod(T0 + q, b.gear); }); const v = G.average(s, { max: 240 }); if (v > best * 1.0001) { best = v; bt = q; } }
    M.forEach(b => { b.phase = mod(T0 + bt, b.gear); }); s.touch = s.beat; return true;
  };
  G.tunCost = (s, id) => Math.ceil(TUN[id].cost * Math.pow(TUN[id].mul, t(s, id)));
  G.buyTun = function (s, id) { const c = G.tunCost(s, id); if (s.res < c || t(s, id) >= TUN[id].max) return false; s.res -= c; s.tun[id] = t(s, id) + 1; baseCache = null; return true; };
  G.perkCost = (s, id) => Math.ceil(PERK[id].cost * Math.pow(PERK[id].mul || 1, p(s, id)));
  G.perkOpen = (s, id) => !PERK[id].req.length || PERK[id].req.some(r => p(s, r));
  G.buyPerk = function (s, id) { const c = G.perkCost(s, id); if (!G.perkOpen(s, id) || s.wax < c || p(s, id) >= PERK[id].max) return false; s.wax -= c; s.perks[id] = p(s, id) + 1; baseCache = null; return true; };

  G.WAX_AT = 1e10; G.WAX_K = 3; G.WAX_P = .18;
  G.waxGain = s => s.run < G.WAX_AT ? 0 : Math.floor(G.WAX_K * Math.pow(s.run / G.WAX_AT, G.WAX_P));
  G.waxNext = s => G.WAX_AT * Math.pow((G.waxGain(s) + 1) / G.WAX_K, 1 / G.WAX_P);
  G.recordCells = function (s) {
    const cells = new Array(DISC).fill(0), over = p(s, 'over');
    for (let q = 1; q <= DISC; q++) { const beat = s.beat + q; let n = 0; for (const b of s.bodies) if (crosses(s, b, beat)) n++; let v = G.cellVal(n); if (over && n) v = Math.min(5, v + Math.ceil(G.ghosts(s, beat) / 6)); cells[mod(beat, DISC)] = v; }
    return cells;
  };
  G.density = d => d.cells.reduce((a, b) => a + b, 0) / DISC;
  G.press = function (s, star) {
    const gain = G.waxGain(s); if (!gain) return null;
    const disc = { id: ++s.discNo, cells: G.recordCells(s), off: 0, star: s.star, gears: G.mounted(s).map(b => b.gear).sort((a, b) => a - b), light: s.run };
    s.discs.push(disc); s.wax += gain; s.waxTotal += gain; s.presses++;
    if (s.slots.length < G.slotsN(s)) s.slots.push(disc.id);
    while (s.discs.length > 12) { const w = s.discs.filter(d => !s.slots.includes(d.id) && d !== disc).sort((a, b) => G.density(a) - G.density(b))[0]; s.discs.splice(s.discs.indexOf(w), 1); }
    G.newRun(s, star || 'ember'); return disc;
  };
  G.newRun = function (s, star) {
    const keepN = [0, 3, 6, 99][p(s, 'keep')], mounted = G.mounted(s).map(b => b.gear);
    let kept = p(s, 'keep') === 3 ? s.gears.slice() : mounted.slice(-keepN || 99).slice(0, keepN);
    s.star = star; s.light = 4; s.run = 0; s.runBeats = 0; s.fervor = G.fervorFloor(s); s.comet = null; s.cometAt = s.beat + 100; s.lastSyz = s.touch = s.beat;
    const base = star === 'pulsar' ? [6, 8] : [4, 6]; s.gears = [...new Set([...base, ...kept])].sort((a, b) => a - b); s.cuts = 0;
    s.bodies.forEach(b => { b.lvl = 0; b.gear = 0; b.phase = 0; b.last = s.beat; });
    if (p(s, 'warm')) { if (s.gears.filter(g => G.canMount(s, g)).length < 3) { s.gears.push(star === 'pulsar' ? 12 : 8); s.gears.sort((a, b) => a - b); }
      for (let i = 0; i < 3; i++) { const b = s.bodies[i]; b.lvl = 10; b.gear = G.freeGears(s)[0]; } G.align(s); }
    baseCache = null;
  };
  G.playDisc = function (s, id) {
    const at = s.slots.indexOf(id);
    if (at >= 0) s.slots.splice(at, 1);
    else { if (s.slots.length >= G.slotsN(s)) { const w = s.slots.map(x => s.discs.find(d => d.id === x)).sort((a, b) => G.density(a) - G.density(b))[0]; s.slots.splice(s.slots.indexOf(w.id), 1); } s.slots.push(id); }
    s.slots.sort((a, b) => a - b);
  };
  G.melt = function (s, id) { if (s.slots.includes(id)) return false; s.discs = s.discs.filter(d => d.id !== id); return true; };

  G.auto = function (s) {
    if (!p(s, 'auto') || !s.autoOn) return false; let did = false;
    for (let q = 0; q < 12; q++) {
      let best = -1, br = Infinity;
      for (let i = 0; i < G.nOrbits(s); i++) if (s.bodies[i].lvl) { const c = G.lvlCost(s, i, 1); if (c <= s.light * .2) { const l = s.bodies[i].lvl, nm = G.nextMile(l), gain = G.bodyVal(s, i) / l * (nm && nm - l <= 4 ? 4 : 1) * s.bodies[i].gear ? BODIES[i].val * Math.pow(2, G.miles(l)) * (nm && nm - l <= 4 ? 4 : 1) : 0; if (gain && c / gain < br) { br = c / gain; best = i; } } }
      if (best < 0) break; G.buy(s, best, 1); did = true;
    }
    return did;
  };

  /* Time away: play the beats for real, with no comets and no strikes. */
  G.offline = function (s, seconds) {
    seconds = Math.min(seconds, 12 * 3600); const n = Math.floor(seconds * G.tempo(s)), l0 = s.run, r0 = s.resTotal; baseCache = null;
    for (let i = 0; i < n; i++) { G.step(s, true); }
    baseCache = null; if (s.comet) s.comet = null; s.cometAt = s.beat + 60;
    return { beats: n, light: s.run - l0, res: s.resTotal - r0, seconds };
  };

  G.load = function (raw) {
    const s = Object.assign(fresh(), raw); const f = fresh();
    s.bodies = f.bodies.map((b, i) => Object.assign(b, (raw.bodies || [])[i])); if (!Array.isArray(s.atlas) || s.atlas.length !== f.atlas.length) s.atlas = f.atlas;
    if (!STAR[s.star]) s.star = 'ember'; baseCache = null; hold = -1; return s;
  };

  G.tune = o => { if (o.tm) for (const k in o.tm) { TUN[k].mul = o.tm[k]; } if (o.grow) GROW = o.grow; if (o.miles) MILES = o.miles; if (o.cost) o.cost.forEach((c, i) => { BODIES[i].cost = c; }); if (o.val) o.val.forEach((c, i) => { BODIES[i].val = c; }); };

  root.Meridian = Object.assign(G, { BODIES, TUNINGS, PERKS, STARS, STAR, TUN, PERK, RANKS, DISC, MAXG, GREAT_YEAR, fresh, fmt, gcd, lcm, mod, interval });
  if (typeof module !== 'undefined') module.exports = root.Meridian;
})(typeof window !== 'undefined' ? window : globalThis);
