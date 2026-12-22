(function () {
  'use strict';
  const M = window.Meridian, A = window.MAudio, $ = id => document.getElementById(id), fmt = M.fmt, mod = M.mod, TAU = Math.PI * 2;
  const KEY = 'meridian-save-1';
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let s, demo = null, prefs = { vol: .6, on: true, calm: reduced, realign: true, amt: '1' };
  let playing = false, avg = 0, dirty = true, slowUntil = 0;
  const NEUTRAL = '#8fb3a5';

  // ---------- Save ----------
  let canStore = true, wiped = false;
  function save() { if (!playing || wiped) return; s.saved = Date.now(); try { localStorage.setItem(KEY, JSON.stringify({ s, prefs })); } catch (e) { canStore = false; } }
  function read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  const pack = () => 'MERIDIAN1.' + btoa(unescape(encodeURIComponent(JSON.stringify(s))));
  function unpack(x) { x = x.trim(); if (!x.startsWith('MERIDIAN1.')) return null; try { const o = JSON.parse(decodeURIComponent(escape(atob(x.slice(10))))); return o && Array.isArray(o.bodies) && isFinite(o.light) ? M.load(o) : null; } catch (e) { return null; } }

  function time(sec) { if (sec < 0 || !isFinite(sec)) return '–'; if (sec < 60) return Math.ceil(sec) + ' s'; if (sec < 3600) return Math.floor(sec / 60) + ' min ' + Math.round(sec % 60) + ' s'; return Math.floor(sec / 3600) + ' h ' + Math.floor(sec % 3600 / 60) + ' min'; }
  function toast(t, ms) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), ms || 3800); }

  // ---------- Goals ----------
  const own = () => s.bodies.filter(b => b.lvl).length;
  const GOALS = [
    ['Buy the Mote, your first body. It pays light each time it crosses the red meridian.', () => own() >= 1],
    ['Strike the meridian just as the Mote crosses it: press Space, click the dial or use the Strike button. Good strikes build fervor.', () => s.strikes >= 3 || own() >= 3 || s.presses],
    ['Buy the Pebble. It arrives out of step on purpose.', () => own() >= 2],
    ['Make both bodies cross on the same beat. Drag the Pebble around its orbit, or slide its row in the score.', () => s.atlas.some(x => x)],
    ['Cut a third gear in Orbits. Smaller gears cross often, larger gears save up a bigger payout.', () => s.gears.length >= 3],
    ['Buy the Ember, then bring all three into line. That is a syzygy, and it pays resonance.', () => s.syz >= 1],
    ['Spend resonance on a tuning.', () => Object.keys(s.tun).length > 0],
    ['Try other gears. Select a body to see how each gear would change your light.', () => own() >= 4 && s.gears.length >= 5],
    ['Greet a comet with two or more bodies. Drag them so they cross on the comet\u2019s beat.', () => s.bestComet >= 2],
    ['Earn ' + fmt(M.WAX_AT) + ' light in this run to press your first record.', () => s.run >= M.WAX_AT || s.presses],
    ['Press a record. Your rhythm so far will play along with the next run.', () => s.presses >= 1],
    ['Spend your wax on the Star chart.', () => Object.keys(s.perks).length > 0],
    ['Raise all six orbits, and beat your last record\u2019s density before pressing again.', () => s.presses >= 2],
    ['Press a record under another star to change the rules of the next run.', () => Object.keys(s.mastery).length > 0 || s.star !== 'ember'],
    ['Reach the first tier under any special star.', () => Object.values(s.mastery).some(x => x >= 1)],
    ['Witness a syzygy after 500 or more undisturbed beats. Pick gears that rarely agree.', () => s.bestSyz >= 500],
    ['Open the ninth orbit on the Star chart.', () => s.perks.orbit],
    ['Bring about the Great Year: nine bodies in syzygy after ' + M.GREAT_YEAR + ' undisturbed beats.', () => s.won],
  ];
  function goal() { while ((s.goal || 0) < GOALS.length && GOALS[s.goal || 0][1]()) s.goal = (s.goal || 0) + 1; return s.goal < GOALS.length || !s.goal ? '<span>Next</span> ' + GOALS[s.goal || 0][0] : '<span>The Great Year has turned.</span> The clockwork is yours; play on as long as you like.'; }

  // ---------- Tabs ----------
  const TABS = [
    ['orbits', 'Orbits', () => true], ['tunings', 'Tunings', () => s.syz > 0], ['atlas', 'Atlas', () => s.atlas.some(x => x)],
    ['records', 'Records', () => s.presses > 0 || s.run > M.WAX_AT / 50], ['chart', 'Star chart', () => s.waxTotal > 0], ['more', 'More', () => true],
  ];
  let tab = 'orbits', tabSig = '', sel = -1, cellSel = null, perkSel = 'warm', starSel = 'ember', confirmPress = 0, confirmWipe = 0, exportShown = false, preview = null;
  function drawTabs() {
    const vis = TABS.filter(t => t[2]()), sig = vis.map(t => t[0] + (s.seen[t[0]] ? 1 : 0)).join() + tab; if (sig === tabSig) return; tabSig = sig;
    const f = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.a;
    $('tabs').innerHTML = vis.map(t => `<button role="tab" aria-selected="${t[0] === tab}" class="${s.seen[t[0]] || t[0] === tab || t[0] === 'more' || t[0] === 'orbits' ? '' : 'new'}" data-a="tab:${t[0]}">${t[1]}</button>`).join('');
    if (f && f.startsWith('tab:')) { const b = $('tabs').querySelector(`[data-a="${f}"]`); b && b.focus(); }
  }

  const gearSVG = (() => { const c = {}; return (g, col) => { const k = g + col; if (c[k]) return c[k]; const n = Math.max(g, 3), d = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, w = Math.PI / n; for (const [r, o] of [[17.5, -.62], [22, -.34], [22, .34], [17.5, .62]]) d.push((24 + r * Math.sin(a + o * w)).toFixed(1) + ' ' + (24 - r * Math.cos(a + o * w)).toFixed(1)); } return c[k] = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M${d.join('L')}Z" fill="${col}"/><circle cx="24" cy="24" r="14" fill="none" stroke="#10241c" stroke-opacity=".35"/></svg>`; }; })();
  const discSVG = (cells, col) => { let p = ''; for (let i = 0; i < 48; i++) { const a = -i / 48 * TAU, b = a - TAU / 48 * .8, v = cells[i], r1 = 46, r0 = v ? 40 - v * 4.4 : 43.5, P = (r, t) => (50 + r * Math.sin(t)).toFixed(1) + ' ' + (50 - r * Math.cos(t)).toFixed(1); p += `<path d="M${P(r1, a)}A${r1} ${r1} 0 0 0 ${P(r1, b)}L${P(r0, b)}A${r0} ${r0} 0 0 1 ${P(r0, a)}Z" fill="${v ? col : '#2b6458'}" fill-opacity="${v ? .5 + v * .12 : .6}"/>`; } return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="49" fill="#08231f"/>${p}<circle cx="50" cy="50" r="12" fill="${col}"/><circle cx="50" cy="50" r="2" fill="#08231f"/></svg>`; };
  const STARCOL = { ember: '#f6c667', binary: '#ffa07a', eclipse: '#b9a7e8', pulsar: '#8fd0e0', drifter: '#b7dd85', silence: '#e8e4d8' };

  const amtFor = i => { if (!s.bodies[i].lvl) return 1; if (prefs.amt === 'max') return Math.max(1, M.maxLvls(s, i)); if (prefs.amt === 'next') { const n = M.nextMile(s.bodies[i].lvl); return n ? n - s.bodies[i].lvl : 1; } return +prefs.amt; };

  function gearPreview() {   // what each owned gear would do for the selected body
    if (sel < 0 || !s.bodies[sel].lvl) return null; const keep = s.bodies.map(b => [b.gear, b.phase]), tc = s.touch, base = M.average(s, { max: 480 }), r = {};
    for (const g of s.gears) { if (g === keep[sel][0] || !M.mount(s, sel, g)) continue; if (prefs.realign && own() > 2) M.align(s); r[g] = M.average(s, { max: 480 }) / (base || 1); s.bodies.forEach((b, i) => { [b.gear, b.phase] = keep[i]; }); }
    s.touch = tc; return r;
  }

  const P = {
    orbits: {
      sig: () => [own(), s.gears.join(), s.bodies.map(b => b.gear + '.' + (b.lvl ? M.miles(b.lvl) : '')).join(), sel, prefs.amt, s.autoOn, s.perks.auto, s.star, M.nOrbits(s), prefs.realign, s.perks.unison].join('|'),
      html() {
        preview = gearPreview(); const n = own(), gc = M.gearCost(s); let h = '';
        if (s.star !== 'ember') { const st = M.STAR[s.star]; h += `<div class="sec box" style="margin-bottom:14px"><p><b style="color:${STARCOL[s.star]}">${st.name}.</b> ${st.rule}</p><p class="dim" data-b="stargoal"></p></div>`; }
        h += `<div class="sec"><div class="row between"><h2>Orbits</h2><div class="seg" role="group" aria-label="Levels per purchase">${[['1', '×1'], ['10', '×10'], ['next', 'to ×2'], ['max', 'Max']].map(a => `<button class="${prefs.amt === a[0] ? 'on' : ''}" data-a="amt:${a[0]}">${a[1]}</button>`).join('')}</div></div><div>`;
        for (let i = 0; i < Math.min(M.nOrbits(s), n + 1); i++) {
          const B = M.BODIES[i], b = s.bodies[i];
          h += `<div class="body ${sel === i ? 'sel' : ''}"><button class="gear" data-a="sel:${i}" ${b.lvl ? '' : 'disabled'} aria-label="${b.lvl ? 'Change the gear of ' + B.name + ', now ' + (b.gear || 'none') : B.name}">${gearSVG(b.gear || 8, b.lvl ? (b.gear ? B.hue : '#5d8577') : '#1f5246')}<i>${b.lvl ? b.gear || '–' : ''}</i></button>
            <div><div class="nm">${B.name} <span class="dim" data-b="lvl:${i}"></span></div><div class="sub" data-b="sub:${i}"></div></div>
            <button class="btn buy" data-a="buy:${i}" data-b="buy:${i}"></button></div>`;
        }
        h += `</div>`;
        if (s.perks.auto) h += `<div class="row"><button class="btn sm ${s.autoOn ? 'on' : ''}" data-a="auto">Apprentice ${s.autoOn ? 'on' : 'off'}</button><span class="dim">Buys levels with spare light.</span></div>`;
        h += `</div><div class="sec"><div class="row between"><h2>Gear rack</h2>${sel >= 0 && s.bodies[sel].lvl ? `<span>Choose a gear for <b style="color:${M.BODIES[sel].hue}">${M.BODIES[sel].name}</b></span>` : `<span class="dim">Next cut costs ${fmt(gc)}</span>`}</div>
          <p class="dim">A gear with 6 teeth crosses every 6 beats. Each gear exists once. ${sel >= 0 ? 'Percentages show the change in your average light.' : 'Select a body\u2019s gear above to swap it.'}</p><div class="rack">`;
        for (let g = s.perks.unison ? 1 : 2; g <= 16; g++) {
          const ho = s.bodies.findIndex(b => b.gear === g), has = s.gears.includes(g), col = ho >= 0 ? M.BODIES[ho].hue : '';
          if (has) { let sub = ho >= 0 ? M.BODIES[ho].name : 'free'; const pv = preview && preview[g]; if (pv != null) { const d = (pv - 1) * 100; sub = `<span class="${d > .5 ? 'up' : d < -.5 ? 'dn' : ''}" style="display:inline;padding:0;border:0">${d > 999 ? '×' + fmt(pv, 1) : (d > 0 ? '+' : '') + d.toFixed(0) + '%'}</span>`; }
            h += `<button class="tooth own ${ho >= 0 ? 'used' : ''} ${ho === sel && sel >= 0 ? 'cur' : ''}" style="--c:${col}" data-a="gear:${g}" ${M.canMount(s, g) ? '' : 'disabled'} aria-label="Gear ${g}">${g}<small>${M.canMount(s, g) ? sub : 'slips'}</small></button>`; }
          else h += `<button class="tooth cut" data-a="cut:${g}" data-b="cut" aria-label="Cut gear ${g}">${g}<small>cut</small></button>`;
        }
        h += `</div><div class="row">${sel >= 0 && s.bodies[sel].gear && n > 1 ? `<button class="btn sm" data-a="park">Park ${M.BODIES[sel].name}</button>` : ''}${n > 2 ? `<button class="btn sm ${prefs.realign ? 'on' : ''}" data-a="realign">Align after gear changes: ${prefs.realign ? 'on' : 'off'}</button>` : ''}</div></div>`;
        return h;
      },
    },
    tunings: {
      sig: () => JSON.stringify(s.tun) + s.star,
      html() {
        return `<div class="sec box"><h2>Syzygy</h2><p data-b="syz1"></p><p class="dim" data-b="syz2"></p><p class="dim">A syzygy is every mounted body crossing at once. It pays resonance for each beat since the last one, and long waits pay more than their share. Moving a body restarts the count.</p></div>
        <div class="sec"><div class="row between"><h2>Tunings</h2><span class="dim">Kept forever</span></div><div>` + M.TUNINGS.map(t => { const l = s.tun[t.id] || 0, mx = l >= t.max; return `<div class="up"><div><h3>${t.name} <span class="dim">${l}${isFinite(t.max) ? ' of ' + t.max : ''}</span></h3><p>${t.desc(l)} ${mx ? '' : `<em>${t.step}</em>`}</p></div><button class="btn" data-a="tun:${t.id}" data-b="tun:${t.id}"></button></div>`; }).join('') + '</div></div>';
      },
    },
    atlas: {
      sig: () => s.atlas.map(M.rank).join('') + cellSel + (s.perks.chart || 0) + (s.perks.unison || 0),
      html() {
        const lo = s.perks.unison ? 1 : 2, N = 17 - lo; let h = `<div class="sec"><div class="row between"><h2>Atlas of meetings</h2><b class="brass">All light ×${M.atlasBonus(s).toFixed(2)}</b></div>
          <p class="dim">Every pair of gears that crosses together is charted here for good. Pairs rank up at 1, 25, 250 and 2,500 meetings, and each rank adds ${s.perks.chart ? 4 : 2}% light.</p><div class="atlas" style="grid-template-columns:repeat(${N},minmax(0,1fr))">`;
        for (let y = lo; y <= 16; y++) { for (let x = lo; x <= 16; x++) { if (x > y) h += '<span></span>'; else if (x === y) h += `<span>${y}</span>`; else { const c = s.atlas[y * 17 + x], r = M.rank(c), k = x + ',' + y; h += `<button class="r${r} ${s.gears.includes(x) && s.gears.includes(y) || r ? '' : 'off'} ${cellSel === k ? 'cur' : ''}" data-a="cell:${k}" aria-label="Gears ${x} and ${y}, rank ${r}"></button>`; } } }
        h += `</div><p data-b="cell"></p></div>`; return h;
      },
    },
    records: {
      sig: () => [s.discs.map(d => d.id + ':' + d.off).join(), s.slots.join(), starSel, s.presses, confirmPress > 0, s.run >= M.WAX_AT, JSON.stringify(s.mastery), s.bodies.map(b => b.gear + '-' + b.phase).join(), M.slotsN(s), s.star].join('|'),
      html() {
        const cells = M.recordCells(s), can = s.run >= M.WAX_AT, dens = M.density({ cells });
        let h = `<div class="sec box"><h2>Press a record</h2><div class="presser">${discSVG(cells, STARCOL[s.star])}<div class="sec" style="gap:6px"><p>These 48 beats would be cut into the record.</p><p><b class="brass">${dens.toFixed(2)}</b> notes a beat</p><p data-b="wax1"></p></div></div>
          <p class="dim">Pressing ends the run. Light, bodies and gears are lost. Tunings, Atlas, wax and records stay. A record plays 1 note where 2 bodies met, 2 for 4, 3 for 6 and 4 for 8. Each note counts as one more body in whatever crosses on that beat.</p>`;
        if (s.presses >= 1 || can) h += `<h3>Next star</h3><div class="stars">` + M.STARS.filter(x => s.presses + (can ? 1 : 0) >= x.need).map(x => { const m = s.mastery[x.id] || 0; return `<button class="star ${starSel === x.id ? 'on' : ''}" data-a="star:${x.id}" aria-pressed="${starSel === x.id}"><b style="color:${STARCOL[x.id]}">${x.goals.length ? `<span class="pips">tier ${m} of 3</span>` : ''}${x.name}</b><span>${x.rule}</span>${x.goals.length ? `<span>${m < 3 ? `Tier ${m + 1}: earn ${fmt(x.goals[m])} light. ` : ''}${x.reward}.</span>` : ''}</button>`; }).join('') + '</div>';
        h += `<button class="btn ${confirmPress ? 'hot' : can ? 'can' : ''}" data-a="press" ${can ? '' : 'disabled'} data-b="press"></button></div>`;
        h += `<div class="sec"><div class="row between"><h2>Shelf</h2><span class="dim">${s.slots.length} of ${M.slotsN(s)} turntables playing</span></div>`;
        if (!s.discs.length) h += `<p class="dim">Pressed records will stand here. The shelf holds twelve.</p>`;
        h += '<div>' + s.discs.slice().reverse().map(d => { const on = s.slots.includes(d.id); return `<div class="disc ${on ? 'on' : ''}">${discSVG(d.cells, STARCOL[d.star])}<div><h3>No. ${d.id} <span class="dim">${M.STAR[d.star].name}</span></h3><p class="dim">${M.density(d).toFixed(2)} notes a beat<br>Gears ${d.gears.join(', ')}</p></div><div class="row" style="width:92px;justify-content:flex-end"><button class="btn sm ${on ? 'on' : ''}" data-a="disc:${d.id}">${on ? 'Stop' : 'Play'}</button>${on ? `<button class="btn sm" data-a="off:${d.id},-1" aria-label="Turn record back one beat">‹</button><button class="btn sm" data-a="off:${d.id},1" aria-label="Turn record forward one beat">›</button>` : `<button class="btn sm" data-a="melt:${d.id}">Melt</button>`}</div></div>`; }).join('') + '</div></div>';
        return h;
      },
    },
    chart: {
      sig: () => JSON.stringify(s.perks) + perkSel + Math.min(s.wax, 1e5),
      html() {
        let g = ''; const has = id => s.perks[id] || 0;
        for (const q of M.PERKS) for (const r of q.req) { const o = M.PERK[r]; g += `<line x1="${o.x}" y1="${o.y}" x2="${q.x}" y2="${q.y}" stroke="${has(r) && has(q.id) ? '#d8ad5f' : has(r) ? '#6f9a80' : '#23564b'}" stroke-width=".4" ${has(r) ? '' : 'stroke-dasharray="1 1.2"'}/>`; }
        for (const q of M.PERKS) { const l = has(q.id), open = M.perkOpen(s, q.id), can = open && l < q.max && s.wax >= M.perkCost(s, q.id), R = l ? 2.6 : 1.9; const pts = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = i % 2 ? R * .45 : i % 4 ? R * .8 : R * 1.45; pts.push((q.x + r * Math.sin(a)).toFixed(2) + ',' + (q.y - r * Math.cos(a)).toFixed(2)); }
          g += `<g class="node" tabindex="0" role="button" data-a="perk:${q.id}" aria-label="${q.name}, level ${l}"><circle class="hit" cx="${q.x}" cy="${q.y}" r="5.6" fill="transparent" ${perkSel === q.id ? 'stroke="#f2ead3" stroke-width=".35"' : can ? 'stroke="#d8ad5f" stroke-width=".35" stroke-dasharray=".8 .8"' : ''}/><polygon points="${pts.join(' ')}" fill="${l ? '#ffd98f' : open ? '#8fb3a5' : '#2f6a5c'}"/><text x="${q.x}" y="${q.y + 9}" ${l ? 'style="fill:#f2ead3"' : ''}>${q.name}</text></g>`; }
        const q = M.PERK[perkSel], l = has(perkSel), mx = l >= q.max, open = M.perkOpen(s, perkSel);
        return `<div class="sec"><div class="row between"><h2>Star chart</h2><b class="brass">${fmt(s.wax)} wax</b></div><svg class="chart" viewBox="0 0 98 70">${g}</svg>
          <div class="box"><h3>${q.name} <span class="dim">${isFinite(q.max) ? l + ' of ' + q.max : 'level ' + l}</span></h3><p>${q.desc}</p>${mx ? '<p class="brass">Complete</p>' : open ? `<button class="btn ${s.wax >= M.perkCost(s, perkSel) ? 'can' : ''}" data-a="perkbuy" ${s.wax >= M.perkCost(s, perkSel) ? '' : 'disabled'}>Unlock for ${fmt(M.perkCost(s, perkSel))} wax</button>` : `<p class="dim">Needs ${q.req.map(r => M.PERK[r].name).join(' or ')} first.</p>`}</div></div>`;
      },
    },
    more: {
      sig: () => [prefs.on, prefs.calm, confirmWipe > 0, exportShown, canStore].join(),
      html: () => `<div class="sec"><h2>Sound</h2><div class="row"><button class="btn sm ${prefs.on ? 'on' : ''}" data-a="sound">Sound ${prefs.on ? 'on' : 'off'}</button><input type="range" id="vol" min="0" max="1" step=".05" value="${prefs.vol}" aria-label="Volume"></div><p class="dim">A gear with n teeth plays the nth undertone, so gears that agree in rhythm also agree in pitch. Records play the drums.</p>
        <div class="row"><button class="btn sm ${prefs.calm ? 'on' : ''}" data-a="calm">Fewer effects: ${prefs.calm ? 'on' : 'off'}</button></div></div>
        <div class="sec"><h2>Save</h2><p class="dim">${canStore ? 'The game saves in this browser every ten seconds and plays on for up to 12 hours while you are away. Copy a save code to move to another device or keep a backup.' : 'This browser is blocking storage, so the game cannot save by itself. Copy a save code before you leave.'}</p><div class="row"><button class="btn sm" data-a="export">Copy save code</button><button class="btn sm" data-a="import">Load the code below</button></div><textarea id="code" aria-label="Save code" placeholder="Paste a save code here" spellcheck="false"></textarea></div>
        <div class="sec"><h2>So far</h2><dl class="kv" data-b="stats"></dl></div>
        <div class="sec"><h2>How it works</h2><p>A body earns charge on every beat and pays it out when it crosses the meridian. Several bodies on one beat multiply each other.</p><p>Gears that divide one another, like 2, 4, 8 and 16, meet constantly and earn light. Gears that share nothing, like 5, 7 and 9, meet rarely and earn resonance.</p><p>Dragging a body slows time and never loses its charge, so you can rearrange freely. It only restarts the syzygy count.</p></div>
        <div class="sec"><h2>Start over</h2><div class="row"><button class="btn sm ${confirmWipe ? 'hot' : ''}" data-a="wipe">${confirmWipe ? 'Erase everything? Click again' : 'Erase this save'}</button></div></div>`,
    },
  };

  // Live values, refreshed a few times a second without rebuilding the panel.
  const set = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } }, cls = (el, c, on) => el.classList.toggle(c, on);
  const B = {
    lvl: (el, i) => set(el, s.bodies[i].lvl ? 'level ' + s.bodies[i].lvl : ''),
    sub(el, i) { const b = s.bodies[i]; if (!b.lvl) { set(el, +i ? 'A slower, heavier body' : 'A speck of dust, but it counts'); return; } const nm = M.nextMile(b.lvl), g = M.eff(s, b.gear); set(el, b.gear ? `${fmt(M.bodyVal(s, i) * g * M.baseMult(s))} alone, every ${g} beats${nm ? `<br>doubles at level ${nm}` : ''}` : 'Parked. Choose a gear.'); },
    buy(el, i) { const b = s.bodies[i], n = amtFor(i), c = M.lvlCost(s, i, n), gearless = !b.lvl && !M.freeGears(s).length, can = s.light >= c && !gearless; el.disabled = !can; cls(el, 'can', can); set(el, gearless ? 'Cut a gear first' : (b.lvl ? '+' + n + (n > 1 ? ' levels' : ' level') : 'Buy') + `<small>${fmt(c)} light</small>`); },
    cut(el) { const ok = s.light >= M.gearCost(s); el.disabled = !ok; cls(el, 'ok', ok); },
    tun(el, id) { const mx = (s.tun[id] || 0) >= M.TUN[id].max, c = M.tunCost(s, id), can = !mx && s.res >= c; el.disabled = !can; cls(el, 'can', can); set(el, mx ? 'Complete' : fmt(c)); },
    syz1(el) { const mt = M.mounted(s).length; if (mt < 3) { set(el, 'Mount three bodies to make a syzygy possible.'); return; } const nx = M.nextSyz(s), c = M.cycle(s); if (nx < 0) { set(el, 'As placed, these bodies never all cross together. Drag them or use Align all.'); return; } const e = Math.min(c, M.sinceTouch(s) + nx); set(el, `The next one is in <b>${fmt(nx)} beats</b> (${time(nx / M.tempo(s))}) and pays <b class="sky">${fmt(M.resGain(s, e, mt))} resonance</b>.`); },
    syz2(el) { const mt = M.mounted(s).length, c = M.cycle(s); if (mt < 3) { set(el, ''); return; } const R = M.resGain(s, c, mt); set(el, `These gears repeat every ${c.toLocaleString('en-US')} beats (${time(c / M.tempo(s))}), worth ${fmt(R)} each time or ${fmt(R / c * M.tempo(s) * 60)} a minute.`); },
    cell(el) { if (!cellSel) { set(el, '<span class="dim">Select a square to see its interval.</span>'); return; } const [x, y] = cellSel.split(',').map(Number), c = s.atlas[y * 17 + x], iv = M.interval(x, y), nx = M.RANKS.find(r => r > c); set(el, `<b>${x} and ${y}</b>, ratio ${iv.ratio}, ${iv.art} ${iv.name}. Met ${c.toLocaleString('en-US')} times${nx ? `, next rank at ${nx.toLocaleString('en-US')}` : ', fully charted'}. They can meet every ${M.lcm(x, y)} beats.`); },
    wax1(el) { const g = M.waxGain(s); set(el, g ? `<b class="brass">+${fmt(g)} wax</b><br><span class="dim">+${fmt(g + 1)} at ${fmt(M.waxNext(s))} light</span>` : `<span class="dim">${fmt(s.run)} of ${fmt(M.WAX_AT)} light earned this run</span>`); },
    press(el) { set(el, s.run < M.WAX_AT ? 'Not enough light yet' : confirmPress ? 'End this run? Click again to press' : `Press record for ${fmt(M.waxGain(s))} wax`); },
    stargoal(el) { const st = M.STAR[s.star], m = s.mastery[st.id] || 0; set(el, m < 3 ? `Tier ${m + 1} of 3: ${fmt(s.run)} of ${fmt(st.goals[m])} light. ${st.reward}.` : `All tiers done. ${st.reward}.`); },
    stats(el) { set(el, [['Light earned', fmt(s.total)], ['Beats played', s.beat.toLocaleString('en-US')], ['Tempo', M.tempo(s).toFixed(2) + ' a second'], ['Conjunction base', '×' + M.chordBase(s).toFixed(2) + ' per extra body'], ['Syzygies', fmt(s.syz)], ['Longest undisturbed wait', s.bestSyz.toLocaleString('en-US') + ' beats'], ['Comets greeted', s.comets + (s.comets ? ', best with ' + s.bestComet : '')], ['Records pressed', s.presses]].map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')); },
  };
  let pSig = '', binds = [];
  function drawPanel(force) {
    const p = P[tab], sig = tab + p.sig();
    if (force || sig !== pSig) {
      const el = $('panel'), f = document.activeElement, fa = f && el.contains(f) && f.getAttribute('data-a'), top = tab === pSig.slice(0, tab.length) ? el.scrollTop : 0;
      if (tab === 'more' && $('code') && $('code').value && !force) { /* keep typed code */ const v = $('code').value; el.innerHTML = p.html(); $('code').value = v; } else el.innerHTML = p.html();
      pSig = sig; el.scrollTop = top; binds = [...el.querySelectorAll('[data-b]')].map(n => { const [k, a] = n.dataset.b.split(':'); return () => B[k](n, a); });
      if (fa) { const n = el.querySelector(`[data-a="${fa}"]`); n && n.focus({ preventScroll: true }); }
    }
    binds.forEach(f => f());
  }

  const ACT = {
    tab(t) { tab = t; s.seen[t] = 1; confirmPress = confirmWipe = 0; drawTabs(); drawPanel(); },
    amt(a) { prefs.amt = a; },
    buy(i) { i = +i; const was = s.bodies[i].lvl, m0 = M.miles(was); if (M.buy(s, i, amtFor(i))) { A.click(); dirty = true; if (M.miles(s.bodies[i].lvl) > m0 && was) burst(i, 18); if (!was && i === 2) toast('Three bodies. Use Align all to line them up at once.'); } },
    sel(i) { sel = sel === +i ? -1 : +i; },
    gear(g) { g = +g; const h = s.bodies.findIndex(b => b.gear === g); if (sel < 0) { if (h >= 0) sel = h; else toast('Select a body first, then choose this gear.'); return; } if (h === sel) { sel = -1; return; } if (M.mount(s, sel, g)) { if (prefs.realign && own() > 2) M.align(s); A.click(); dirty = true; } },
    park() { M.mount(s, sel, 0); dirty = true; },
    realign() { prefs.realign = !prefs.realign; },
    cut(g) { if (M.cut(s, +g)) { A.click(); if (sel >= 0) pSig = ''; } },
    auto() { s.autoOn = !s.autoOn; },
    tun(id) { if (M.buyTun(s, id)) { A.click(); dirty = true; } },
    cell(k) { cellSel = k; },
    star(id) { starSel = id; confirmPress = 0; },
    press() {
      if (!confirmPress) { confirmPress = Date.now(); return; } if (Date.now() - confirmPress < 250) return; confirmPress = 0;
      const g = M.waxGain(s), d = M.press(s, starSel); if (!d) return; sel = -1; dirty = true; wave = { t: performance.now(), n: 6, col: STARCOL[d.star] }; A.syzygy(7, 1); vis.length = 0;
      toast(`Record No. ${d.id} pressed. ${fmt(g)} wax collected.`); if (!s.slots.includes(d.id)) toast('Your turntables are full. Swap records on the shelf if this one is denser.', 6000); ACT.tab(s.presses === 1 ? 'chart' : 'orbits'); save();
    },
    disc(id) { M.playDisc(s, +id); dirty = true; },
    off(a) { const [id, d] = a.split(',').map(Number), r = s.discs.find(x => x.id === id); r.off = mod((r.off || 0) + d, 48); dirty = true; },
    melt(id) { M.melt(s, +id); },
    perk(id) { perkSel = id; },
    perkbuy() { if (M.buyPerk(s, perkSel)) { A.click(); dirty = true; if (perkSel === 'warm' && own() < 3 && s.runBeats < 200) { M.newRun(s, s.star); } } },
    sound() { prefs.on = !prefs.on; A.boot(); A.set(prefs.vol, prefs.on); },
    calm() { prefs.calm = !prefs.calm; },
    export() { const c = pack(), t = $('code'); t.value = c; t.select(); const p = navigator.clipboard && navigator.clipboard.writeText(c); if (p) p.then(() => toast('Save code copied.'), () => toast('Copy the selected code.')); else toast('Copy the selected code.'); },
    import() { const o = unpack($('code').value); if (!o) { toast('That is not a Meridian save code. Paste the whole code, starting with MERIDIAN1.'); return; } s = o; sel = -1; dirty = true; pSig = tabSig = ''; vis.length = 0; save(); toast('Save loaded.'); },
    wipe() { if (!confirmWipe) { confirmWipe = Date.now(); return; } if (Date.now() - confirmWipe < 250) return; confirmWipe = 0; s = M.fresh(); sel = -1; tab = 'orbits'; dirty = true; pSig = tabSig = ''; vis.length = 0; starSel = 'ember'; save(); toast('Erased. A new clockwork begins.'); },
    begin(snd) { prefs.on = snd !== '0'; A.boot(); A.set(prefs.vol, prefs.on); $('veil').hidden = true; playing = true; demo = null; vis.length = 0; dirty = true; last = performance.now(); save(); },
    close() { $('veil').hidden = true; A.boot(); },
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.getAttribute('data-a'), k = a.indexOf(':'); ACT[k < 0 ? a : a.slice(0, k)](k < 0 ? undefined : a.slice(k + 1)); if (e.detail > 0 && b.blur) b.blur(); if (playing) { drawTabs(); drawPanel(); hud(); } });
  document.addEventListener('input', e => { if (e.target.id === 'vol') { prefs.vol = +e.target.value; A.boot(); A.set(prefs.vol, prefs.on); } });
  document.addEventListener('keydown', e => {
    if (!e.target.matches || e.target.matches('textarea, input')) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.node')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (!playing || !$('veil').hidden || e.repeat) return;
    if (e.key === ' ' && !e.target.matches('button')) { e.preventDefault(); strike(); } else if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.metaKey && !$('align').hidden) align();
  });
  function align() { if (M.align(s)) { dirty = true; A.click(); } }
  $('align').addEventListener('click', e => { align(); if (e.detail) e.target.blur(); });
  $('strike').addEventListener('pointerdown', e => { e.preventDefault(); A.boot(); strike(); });
  $('strike').addEventListener('click', e => { if (!e.detail) strike(); });

  let strikeFx = { t: -1e9, ok: true };
  function strike() { const r = M.strike(s); if (r === 'hit' || r === 'miss') strikeDone(r === 'hit'); else if (r === null && s.star === 'silence') toast('Silence allows no fervor.'); }
  function strikeDone(ok) { strikeFx = { t: performance.now(), ok }; A.strike(ok); }

  // ---------- Dial ----------
  const dial = $('dial'), dc = dial.getContext('2d'), score = $('score'), sc = score.getContext('2d');
  let R = 200, W = 400, dpr = 1, back = null, SW = 400, SH = 100;
  const vis = [];              // eased radii
  let parts = [], floats = [], flashes = [], wave = null, cometFx = null;
  const S = () => demo || s;
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); const box = $('dialbox').getBoundingClientRect(), narrow = innerWidth <= 960;
    W = Math.floor(narrow ? Math.min(box.width, 560) : Math.min(box.width, box.height)); W = Math.max(240, W); R = W / 2;
    dial.style.width = dial.style.height = W + 'px'; dial.width = dial.height = W * dpr; back = null; sizeScore();
  }
  function sizeScore() { const n = Math.max(3, S().bodies.filter(b => b.lvl && b.gear).length), rh = n > 6 ? 15 : 19; SH = n * rh + 24; SW = score.clientWidth || $('left').clientWidth; if (score._n !== n || score.width !== Math.round(SW * dpr)) { score._n = n; score.style.height = SH + 'px'; score.width = Math.round(SW * dpr); score.height = Math.round(SH * dpr); if (innerWidth > 960) requestAnimationFrame(size); } }
  function backdrop() {
    back = document.createElement('canvas'); back.width = back.height = W * dpr; const c = back.getContext('2d'); c.scale(dpr, dpr); c.translate(R, R);
    c.beginPath(); c.arc(0, 0, R - 1, 0, TAU); c.clip();
    const g = c.createRadialGradient(0, -R * .1, 0, 0, 0, R); g.addColorStop(0, '#23705f'); g.addColorStop(.55, '#175045'); g.addColorStop(1, '#0d352e'); c.fillStyle = g; c.fillRect(-R, -R, W, W);
    c.lineWidth = .6; c.strokeStyle = 'rgba(190,232,205,.085)';      // guilloché: overlapping eccentric circles, as cut by a rose engine
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; c.beginPath(); c.arc(Math.cos(a) * R * .41, Math.sin(a) * R * .41, R * .41, 0, TAU); c.stroke(); }
    c.fillStyle = 'rgba(8,35,31,.62)'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.arc(0, 0, R * .845, 0, TAU, true); c.fill();
    c.strokeStyle = '#d8ad5f'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, R - 1.5, 0, TAU); c.stroke(); c.lineWidth = .7; c.beginPath(); c.arc(0, 0, R * .845, 0, TAU); c.stroke();
  }
  const orbitR = (i, n) => R * (.21 + (.8 - .21) * (n <= 1 ? .5 : i / (Math.max(n, 3) - 1)));
  const at = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
  const easeBeat = f => f - Math.sin(TAU * f) * .09;
  let drag = null;
  function angleOf(st, b, i) { if (drag && drag.i === i && drag.kind === 'dial') return drag.a; return mod(st.beat + easeBeat(st.frac) - b.phase, b.gear) / b.gear * TAU; }

  function burst(i, n) { if (prefs.calm) return; const r = vis[i] || R * .5, col = M.BODIES[i].hue; for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = 20 + Math.random() * 70; parts.push({ x: 0, y: -r, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, col, z: 1 + Math.random() * 1.6 }); } if (parts.length > 260) parts.splice(0, parts.length - 260); }

  function draw(now, dt) {
    const st = S(); if (!back) backdrop(); const c = dc; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, dial.width, dial.height); c.drawImage(back, 0, 0); c.setTransform(dpr, 0, 0, dpr, R * dpr, R * dpr);
    const list = st.bodies.map((b, i) => ({ b, i })).filter(x => x.b.lvl), n = list.length, tp = st.beat + easeBeat(st.frac), binary = st.star === 'binary', col = STARCOL[st.star];

    // Chapter ring: 48 cells for each playing record, or plain minute marks.
    const discs = st.star === 'silence' ? [] : st.slots.map(id => st.discs.find(d => d.id === id)).filter(Boolean), rings = Math.max(1, discs.length), rw = R * .125 / rings;
    for (let k = 0; k < rings; k++) { const d = discs[k], r0 = R * .858 + k * rw, h = rw * .82; for (let q = 0; q < 48; q++) { const v = d ? M.discAt(d, st.beat + q) : 0, a = (st.frac < 1 ? easeBeat(st.frac) : 0) - q, th = a / 48 * TAU; if (!v) { const [x, y] = at(r0 + h / 2, th); c.fillStyle = 'rgba(169,196,182,.32)'; c.beginPath(); c.arc(x, y, q % 4 === 0 && !d ? 1.7 : 1, 0, TAU); c.fill(); continue; } c.beginPath(); c.arc(0, 0, r0 + h / 2, th - Math.PI / 2 - .05, th - Math.PI / 2 + .05); c.strokeStyle = STARCOL[d.star]; c.globalAlpha = (.28 + v * .13) * (q === 0 ? 1.4 : 1); c.lineWidth = h * Math.min(1, .35 + v * .17); c.stroke(); c.globalAlpha = 1; } }

    // Meridian.
    const fl = flashes.length ? flashes[flashes.length - 1] : null, fk = fl ? Math.max(0, 1 - (now - fl.t) / 420) : 0, crossN = fl ? fl.n : 0;
    c.strokeStyle = '#ff7a59'; c.lineCap = 'round'; c.globalAlpha = .85; c.lineWidth = 1.6 + (crossN > 1 ? fk * crossN * 1.1 : 0); c.beginPath(); c.moveTo(0, -R * .1); c.lineTo(0, -R * .985); if (binary) { c.moveTo(0, R * .1); c.lineTo(0, R * .985); } c.stroke(); c.globalAlpha = 1;
    c.fillStyle = '#ff7a59'; c.beginPath(); c.moveTo(-5, -R + 2); c.lineTo(5, -R + 2); c.lineTo(0, -R * .945); c.fill();

    // Orbits, charge trails and bodies.
    list.forEach((x, k) => {
      const { b, i } = x, tr = orbitR(k, n); vis[i] = vis[i] == null ? tr : vis[i] + (tr - vis[i]) * Math.min(1, dt * 6); const r = vis[i], hue = M.BODIES[i].hue, held = drag && drag.i === i, on = sel === i || hover === i || held;
      c.strokeStyle = on ? hue : 'rgba(216,173,95,.34)'; c.globalAlpha = on ? .8 : 1; c.lineWidth = on ? 1.3 : .8; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); c.globalAlpha = 1;
      if (!b.gear) { const [px, py] = at(r, Math.PI * .75); c.globalAlpha = .4; c.fillStyle = hue; c.beginPath(); c.arc(px, py, 5, 0, TAU); c.fill(); c.globalAlpha = 1; return; }
      c.fillStyle = on ? hue : 'rgba(242,234,211,.3)'; for (let q = 0; q < b.gear; q++) { const [tx, ty] = at(r, q / b.gear * TAU); c.beginPath(); c.arc(tx, ty, on ? 1.9 : 1.1, 0, TAU); c.fill(); }
      const a = angleOf(st, b, i), eg = M.eff(st, b.gear), ch = Math.min(1, (tp - b.last) / eg), span = ch * eg / b.gear * TAU, segs = 14;
      for (let q = 0; q < segs; q++) { c.globalAlpha = .55 * Math.pow(1 - q / segs, 1.5); c.strokeStyle = hue; c.lineWidth = (2 + ch * 3.2) * (1 - q / segs * .7); c.beginPath(); const e1 = a - span * q / segs - Math.PI / 2, e0 = a - span * (q + 1) / segs - Math.PI / 2; c.arc(0, 0, r, e0, e1 + .008); c.stroke(); }
      c.globalAlpha = 1; const [px, py] = at(r, a), z = Math.max(4, Math.min(R * .032, R * (.017 + .0022 * i))) + ch * 1.6;
      if (held) { c.fillStyle = hue; c.globalAlpha = .22; c.beginPath(); c.arc(px, py, z + 11, 0, TAU); c.fill(); c.globalAlpha = 1; }
      const g = c.createRadialGradient(px - z * .35, py - z * .4, z * .1, px, py, z * 1.05); g.addColorStop(0, '#fff'); g.addColorStop(.35, hue); g.addColorStop(1, shade(hue)); c.fillStyle = g; c.beginPath(); c.arc(px, py, z, 0, TAU); c.fill(); c.strokeStyle = 'rgba(8,35,31,.8)'; c.lineWidth = 1; c.stroke(); x.px = px; x.py = py;
    });

    // Conjunction links.
    if (fl && fl.n > 1 && fk > 0) { const rs = fl.ids.map(i => vis[i] || 0); c.strokeStyle = '#fff3d0'; c.globalAlpha = fk; c.lineWidth = 2 + fl.n; c.beginPath(); c.moveTo(0, -Math.min(...rs)); c.lineTo(0, -Math.max(...rs)); c.stroke(); for (const r of rs) { c.lineWidth = 1.5; c.beginPath(); c.arc(0, -r, 8 + (1 - fk) * 16, 0, TAU); c.stroke(); } c.globalAlpha = 1; }

    // Star with fervor ring.
    const pulse = 1 + fk * .06 * Math.min(5, crossN), sr = R * .072 * pulse, sg = c.createRadialGradient(0, 0, 0, 0, 0, sr * 2.4); sg.addColorStop(0, col); sg.addColorStop(.42, col + 'aa'); sg.addColorStop(1, col + '00'); c.fillStyle = sg; c.beginPath(); c.arc(0, 0, sr * 2.4, 0, TAU); c.fill();
    c.fillStyle = st.star === 'eclipse' ? '#1a1430' : '#fff6dc'; c.beginPath(); c.arc(0, 0, sr * .72, 0, TAU); c.fill(); if (st.star === 'eclipse') { c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
    if (st.fervor > .005) { c.strokeStyle = '#ff7a59'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R * .125, -Math.PI / 2, -Math.PI / 2 + TAU * st.fervor); c.stroke(); }
    const sk = 1 - (now - strikeFx.t) / 300; if (sk > 0) { c.strokeStyle = strikeFx.ok ? '#fff3d0' : '#ff7a59'; c.globalAlpha = sk; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R * (.1 + (1 - sk) * (strikeFx.ok ? .12 : .04)), 0, TAU); c.stroke(); c.globalAlpha = 1; }

    // Comet spirals in and reaches the meridian on its beat.
    if (st.comet) { const u = Math.max(0, Math.min(1, (st.beat + st.frac - st.comet.born) / (st.comet.beat - st.comet.born))), f = v => at(R * (1.02 - .3 * v), -(1 - v) * Math.PI * 1.5); for (let q = 14; q >= 0; q--) { const v = Math.max(0, u - q * .009), [x, y] = f(v); c.globalAlpha = (1 - q / 15) * .7; c.fillStyle = '#c8f0fa'; c.beginPath(); c.arc(x, y, 6 * (1 - q / 17), 0, TAU); c.fill(); } c.globalAlpha = 1; const [x, y] = f(u); c.fillStyle = '#c8f0fa'; c.font = `400 14px ${FT}`; c.textAlign = 'center'; c.fillText(st.comet.beat - st.beat, x * .9, y * .9 + 5); }

    if (wave) { const k = (now - wave.t) / 1500; if (k > 1) wave = null; else { c.save(); c.beginPath(); c.arc(0, 0, R - 2, 0, TAU); c.clip(); c.strokeStyle = wave.col; for (let q = 0; q < (prefs.calm ? 1 : 4); q++) { const kk = k - q * .09; if (kk < 0) continue; c.globalAlpha = Math.max(0, 1 - kk) * .8; c.lineWidth = (1 - kk) * 7; c.beginPath(); c.arc(0, 0, R * 1.1 * (1 - Math.pow(1 - kk, 3)), 0, TAU); c.stroke(); } c.restore(); if (wave.text) { c.globalAlpha = Math.min(1, (1 - k) * 2.2); c.textAlign = 'center'; c.lineWidth = 7; c.strokeStyle = 'rgba(8,35,31,.8)'; c.lineJoin = 'round'; c.font = `400 ${Math.round(R * .13)}px ${FD}`; c.strokeText('Syzygy', 0, R * .36); c.fillStyle = '#f2ead3'; c.fillText('Syzygy', 0, R * .36); c.font = `400 ${Math.round(R * .065)}px ${FT}`; c.strokeText(wave.text, 0, R * .45); c.fillStyle = '#8fd0e0'; c.fillText(wave.text, 0, R * .45); c.globalAlpha = 1; } } }

    parts = parts.filter(q => (q.l -= dt * 1.7) > 0); for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= .97; q.vy *= .97; c.globalAlpha = q.l; c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.z, 0, TAU); c.fill(); } c.globalAlpha = 1;
    floats = floats.filter(q => now - q.t < 1100); c.textAlign = 'left'; for (const q of floats) { const k = (now - q.t) / 1100; c.globalAlpha = Math.min(1, (1 - k) * 2); c.font = `${q.b ? 700 : 400} ${q.z}px ${FT}`; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(11,45,40,.75)'; c.strokeText(q.s, 14, q.y - k * 22); c.fillStyle = q.col; c.fillText(q.s, 14, q.y - k * 22); } c.globalAlpha = 1;
    while (flashes.length && now - flashes[0].t > 500) flashes.shift();
    dial._list = list;
  }
  const FT = "'Alegreya Sans', 'Gill Sans', sans-serif", FD = "'Federo', 'Gill Sans', sans-serif";
  const shade = (() => { const m = {}; return h => m[h] || (m[h] = '#' + [1, 3, 5].map(k => Math.round(parseInt(h.substr(k, 2), 16) * .55).toString(16).padStart(2, '0')).join('')); })();

  // ---------- Score strip ----------
  const LAB = 86; let cw = 18;
  function rows() { return S().bodies.map((b, i) => ({ b, i })).filter(x => x.b.lvl && x.b.gear); }
  function drawScore(now) {
    const st = S(), c = sc, L = rows(), nr = Math.max(3, L.length), rh = (SH - 24) / nr, cols = Math.max(16, Math.min(48, Math.floor((SW - LAB) / 18))); cw = (SW - LAB) / cols; const f = easeBeat(st.frac), x0 = LAB + cw * 1.5;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#08231f'; c.fillRect(0, 0, SW, SH); c.save(); c.beginPath(); c.rect(LAB, 0, SW - LAB, SH); c.clip();
    for (let q = -2; q <= cols; q++) {
      const beat = st.beat + q, x = x0 + (q - f) * cw; const hit = L.filter(o => M.crosses(st, o.b, beat)), n = hit.length, gh = n || true ? M.ghosts(st, beat) : 0;
      if (mod(beat, 4) === 0) { c.fillStyle = 'rgba(169,196,182,.13)'; c.fillRect(x - .5, 4, 1, SH - 22); }
      if (st.comet && st.comet.beat === beat) { c.fillStyle = 'rgba(143,208,224,.3)'; c.fillRect(x - cw / 2, 0, cw, SH); }
      if (n > 1) { const all = n === L.length && n > 2; c.fillStyle = all ? '#ff7a59' : '#f2ead3'; c.globalAlpha = q < 0 ? .15 : all ? .75 : .1 + n * .07; const a = 4 + (L.indexOf(hit[0]) + .5) * rh, b = 4 + (L.indexOf(hit[n - 1]) + .5) * rh; c.fillRect(x - (all ? 2 : 1.5), a, all ? 4 : 3, b - a); c.globalAlpha = 1; }
      for (const o of hit) { const y = 4 + (L.indexOf(o) + .5) * rh, z = Math.min(6.5, rh * .34, cw * .42); c.globalAlpha = q < 0 || (q === 0 && f > .3) ? .35 : 1; c.fillStyle = M.BODIES[o.i].hue; c.beginPath(); c.arc(x, y, z, 0, TAU); c.fill(); }
      c.globalAlpha = q < 0 ? .3 : 1; if (gh) { c.fillStyle = '#d8ad5f'; const h = Math.min(13, 2 + gh * 1.6); c.fillRect(x - cw * .3, SH - 3 - h, cw * .6, h); } c.globalAlpha = 1;
    }
    c.fillStyle = '#ff7a59'; c.fillRect(x0 - 1, 0, 2, SH); c.restore();
    c.textAlign = 'left'; c.textBaseline = 'middle'; L.forEach((o, k) => { const y = 4 + (k + .5) * rh; if ((drag && drag.i === o.i) || hover === o.i) { c.fillStyle = 'rgba(242,234,211,.09)'; c.fillRect(0, y - rh / 2, SW, rh); } c.font = `400 ${rh > 16 ? 14.5 : 13}px ${FT}`; c.fillStyle = M.BODIES[o.i].hue; c.fillText(M.BODIES[o.i].name, 8, y + .5); c.textAlign = 'right'; c.fillStyle = '#a9c4b6'; c.fillText(o.b.gear, LAB - 10, y + .5); c.textAlign = 'left'; });
    if (st.slots.length && st.star !== 'silence') { c.font = `400 13px ${FT}`; c.fillStyle = '#d8ad5f'; c.fillText('Records', 8, SH - 9); } c.textBaseline = 'alphabetic';
  }

  // ---------- Dragging ----------
  let hover = -1;
  function pick(e) { const r = dial.getBoundingClientRect(), x = e.clientX - r.left - R, y = e.clientY - r.top - R; let best = null, bd = e.pointerType === 'touch' ? 30 : 20; for (const o of dial._list || []) { if (o.px == null || !o.b.gear) continue; const d = Math.hypot(o.px - x, o.py - y); if (d < bd) { bd = d; best = o; } } return { x, y, o: best }; }
  dial.addEventListener('pointerdown', e => { if (!playing) return; e.preventDefault(); A.boot(); const p = pick(e); if (p.o) startDrag(e, dial, { kind: 'dial', i: p.o.i, a: angleOf(s, p.o.b, p.o.i) }); else if (Math.hypot(p.x, p.y) < R) strike(); });
  dial.addEventListener('pointermove', e => {
    if (!playing) return; if (drag && drag.kind === 'dial') { const p = pick(e), b = s.bodies[drag.i]; const a = mod(Math.atan2(p.x, -p.y), TAU), k = Math.round(a / TAU * b.gear); drag.a = mod(k, b.gear) / b.gear * TAU; drag.moved = true; } else { const p = pick(e); hover = p.o ? p.o.i : -1; dial.className = p.o ? 'grab' : ''; }
  });
  dial.addEventListener('pointerleave', () => { if (!drag) hover = -1; });
  const rowAt = e => { const r = score.getBoundingClientRect(), L = rows(), rh = (SH - 24) / Math.max(3, L.length), k = Math.floor((e.clientY - r.top - 4) / rh); return L[k]; };
  score.addEventListener('pointerdown', e => { if (!playing) return; const o = rowAt(e); if (!o) return; e.preventDefault(); A.boot(); startDrag(e, score, { kind: 'score', i: o.i, x: e.clientX, ph: o.b.phase }); });
  score.addEventListener('pointermove', e => { if (!playing) return; if (drag && drag.kind === 'score') { M.setPhase(s, drag.i, drag.ph + Math.round((e.clientX - drag.x) / cw)); if (Math.abs(e.clientX - drag.x) > 4) drag.moved = true; } else { const o = rowAt(e); hover = o ? o.i : -1; } });
  score.addEventListener('pointerleave', () => { if (!drag) hover = -1; });
  function startDrag(e, el, d) { drag = d; d.base = M.average(s, { max: 480 }); d.gear = s.bodies[d.i].gear; d.phase0 = s.bodies[d.i].phase; d.touch0 = s.touch; hover = d.i; M.setHold(d.i); try { el.setPointerCapture(e.pointerId); } catch (x) { } dial.className = d.kind === 'dial' ? 'grabbing' : ''; }
  function dialPhase() { const b = s.bodies[drag.i]; if (drag.kind === 'dial' && drag.moved) M.setPhase(s, drag.i, s.beat + Math.round(s.frac) - Math.round(drag.a / TAU * b.gear)); }
  function endDrag() { if (!drag) return; dialPhase(); if (!drag.moved || s.bodies[drag.i].phase === drag.phase0) s.touch = drag.touch0; M.setHold(-1); drag = null; hover = -1; dial.className = ''; dirty = true; }
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag); addEventListener('blur', endDrag);

  // ---------- Events from the engine ----------
  function show(ev, now) {
    const tempo = M.tempo(s);
    if (ev.n) {
      flashes.push({ t: now, n: ev.n, ids: ev.ids }); ev.ids.forEach(i => { A.pluck(M.eff(S(), S().bodies[i].gear), i, ev.n, tempo); burst(i, Math.min(9, 1 + ev.n * 2)); });
      const top = Math.max(...ev.ids.map(i => vis[i] || R * .5)); if (tempo < 5 || ev.n > 2) floats.push({ t: now, s: '+' + fmt(ev.pay) + (ev.n > 1 ? `  ${ev.n} together` : ''), y: -top + 5, z: Math.min(22, 14 + ev.n * 1.5), b: ev.n > 2, col: ev.n > 1 ? '#fff3d0' : '#cfe3d6' }); if (floats.length > 6) floats.shift();
    }
    S().slots.forEach((id, k) => { const d = S().discs.find(x => x.id === id); if (d && S().star !== 'silence') A.record(k, M.discAt(d, ev.beat)); });
    if (demo) { if (ev.syz) wave = { t: now, n: ev.n, col: '#f2ead3' }; return; }
    if (ev.strike) strikeDone(true); if (ev.miss) strikeDone(false);
    if (ev.syz && (ev.syz.e > 30 || tempo < 3 || !wave)) { wave = { t: now, n: ev.syz.n, col: '#f2ead3', text: `+${fmt(ev.syz.R)} resonance after ${ev.syz.e.toLocaleString('en-US')} beats` }; A.syzygy(ev.syz.n, Math.min(1, ev.syz.e / 1000)); }
    if (ev.cometNew) { A.comet(1); }
    if (ev.comet) { if (ev.comet.n) { A.comet(ev.comet.n); toast(`${ev.comet.n === 1 ? 'One body' : ev.comet.n + ' bodies'} greeted the comet: +${fmt(ev.comet.light)} light.`); wave = wave || { t: now, n: 3, col: '#8fd0e0' }; } else toast('The comet passed with no one on the meridian.'); }
    if (ev.ranks && ev.ranks.length) { const r = ev.ranks.find(x => x[2] === 1); if (r && s.presses < 2) { const iv = M.interval(r[0], r[1]); toast(`Charted: gears ${r[0]} and ${r[1]}, ${iv.art} ${iv.name}.`); } dirty = true; }
    if (ev.mastery) { toast(`${ev.mastery[0].name}, tier ${ev.mastery[1]} complete. ${ev.mastery[0].reward}.`, 7000); dirty = true; }
    if (ev.drift) dirty = true;
    if (ev.won) win();
  }
  function win() { save(); veil(`<h2>The Great Year</h2><p>Nine bodies set out together ${M.GREAT_YEAR.toLocaleString('en-US')} beats ago. Nobody touched them, and now they stand on one line again.</p><p class="dim">It took ${s.presses} records, ${fmt(s.syz)} syzygies and ${fmt(s.total)} light.</p><div class="row"><button class="btn can" data-a="close">Keep the clockwork running</button></div>`); }
  function veil(h) { $('veil').innerHTML = `<div class="card" role="dialog" aria-modal="true">${h}</div>`; $('veil').hidden = false; $('veil').className = demo ? 'intro' : ''; const b = $('veil').querySelector('button'); b && b.focus({ preventScroll: true }); }

  // ---------- HUD ----------
  let hudT = 0, goalH = '';
  function hud() {
    if (dirty) { avg = M.average(s); dirty = false; }
    $('light').textContent = fmt(s.light); const fm = M.fervorMult(s); $('rate').textContent = fmt(avg * M.tempo(s) * fm);
    $('resbox').hidden = !s.resTotal; $('waxbox').hidden = !s.waxTotal; $('res').textContent = fmt(s.res); $('wax').textContent = fmt(s.wax);
    $('fervx').textContent = 'light ×' + fm.toFixed(2); $('align').hidden = own() < 3;
    const g = goal(); if (g !== goalH) { goalH = g; $('goal').innerHTML = g; }
    let h = ''; if (drag) { const b = s.bodies[drag.i], v = M.average(s, { max: 480 }), d = drag.base ? v / drag.base - 1 : 0, meets = rows().filter(o => o.i !== drag.i && mod(o.b.phase - b.phase, M.gcd(o.b.gear, b.gear)) === 0); h = `<b style="color:${M.BODIES[drag.i].hue}">${M.BODIES[drag.i].name}</b>, gear ${b.gear}<br>${meets.length ? 'Meets ' + meets.map(o => M.BODIES[o.i].name).join(', ') : 'Meets no one from here'}<small>Average light ${d >= 0 ? '+' : ''}${(d * 100).toFixed(0)}%. Time is slowed.</small>`; }
    else { const nx = own() > 2 ? M.nextSyz(s) : 0; if (nx > 0 && M.cycle(s) >= 100) h = `<small>Undisturbed for ${M.sinceTouch(s).toLocaleString('en-US')} beats<br>Syzygy in ${nx.toLocaleString('en-US')} beats, ${time(nx / M.tempo(s))}</small>`; }
    const slim = innerWidth <= 960; if (slim && s.comet && !drag) h = '';   // one shared note line on phones
    set($('hint'), h);
    set($('cometnote'), s.comet && !(slim && drag) ? `A comet crosses in ${s.comet.beat - s.beat} beats. ${rows().filter(o => M.crosses(s, o.b, s.comet.beat)).length} of ${rows().length} bodies will meet it.` : '');
  }

  // ---------- Loop ----------
  let last = performance.now(), saveT = 0, autoT = 0;
  function advance(now) {
    let dt = (now - last) / 1000; last = now; if (dt <= 0) return 0;
    if (demo) { demo.frac += Math.min(dt, .1) * 2.4; while (demo.frac >= 1) { demo.frac--; show(M.step(demo), now); } return Math.min(dt, .1); }
    if (!playing) return dt; s.played += dt;
    if (dt > 5) { M.setHold(-1); drag = null; const w0 = s.won, r = M.offline(s, dt); dirty = true; back2(r, w0); return .05; }
    if (drag) { dialPhase(); dt *= .25; }
    s.frac += dt * M.tempo(s); while (s.frac >= 1) { s.frac--; show(M.step(s), now); if (drag) dialPhase(); }
    return dt;
  }
  function back2(r, wonBefore) { if (s.won && !wonBefore) win(); else if (r.seconds > 60) away(r); }
  function away(r) { if (!r.light && !r.res) return; if (!$('veil').hidden) return; veil(`<h2>While you were away</h2><p>The clockwork ran for ${time(r.seconds)}, ${r.beats.toLocaleString('en-US')} beats.</p><p>It earned <b class="brass">${fmt(r.light)} light</b>${r.res ? ` and <b class="sky">${fmt(r.res)} resonance</b>` : ''}.</p><div class="row"><button class="btn can" data-a="close">Continue</button></div>`); }
  function tick(now) {
    if (now - autoT > 500) { autoT = now; if (playing && M.auto(s)) dirty = true; if (confirmPress && Date.now() - confirmPress > 4000) confirmPress = 0; if (confirmWipe && Date.now() - confirmWipe > 4000) confirmWipe = 0; }
    if (now - saveT > 10000) { saveT = now; save(); }
  }
  function frame(now) { const wd = Math.min(.1, (now - last) / 1000); advance(now); tick(now); sizeScore(); draw(now, wd); drawScore(now); $('fervfill').style.transform = `scaleX(${s.fervor})`; if (playing && now - hudT > 120) { hudT = now; hud(); drawTabs(); drawPanel(); } requestAnimationFrame(frame); }
  setInterval(() => { if (document.hidden) { const n = performance.now(); advance(n); tick(n); } }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { endDrag(); save(); } }); addEventListener('pagehide', save); addEventListener('resize', size);

  function demoState() { const d = M.fresh(); [[5, 2], [4, 3], [6, 4], [3, 6], [2, 8], [1, 12]].forEach((g, i) => { d.bodies[i].lvl = g[0]; d.bodies[i].gear = g[1]; d.bodies[i].phase = 0; }); d.beat = 17; d.bodies.forEach(b => { b.last = b.gear ? 17 - 17 % b.gear : 0; }); d.discs = [{ id: 1, cells: Array.from({ length: 48 }, (_, i) => i % 12 === 0 ? 3 : i % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0), off: 0, star: 'ember', gears: [] }]; d.slots = [1]; return d; }

  function start(data) {
    const sv = data && data.s ? data : read();
    if (sv && sv.s) {
      s = M.load(sv.s); Object.assign(prefs, sv.prefs || {}); playing = true; A.set(prefs.vol, prefs.on);
      const gone = (Date.now() - (s.saved || Date.now())) / 1000; if (gone > 10) { const w0 = s.won, r = M.offline(s, gone); back2(r, w0); }
      const wake = () => { A.boot(); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    } else {
      s = M.fresh(); demo = demoState();
      veil(`<h1>Meridian</h1><p>Bodies circle a star. Each time one crosses the red line it pays you light. When several cross on the same beat, they multiply each other.</p><p class="dim">You choose their gears, so you write the rhythm. Later you can press a whole run onto a record, and it will play along with the next one.</p><div class="row"><button class="btn can" data-a="begin:1">Begin with sound</button><button class="btn" data-a="begin:0">Begin muted</button></div>`);
    }
    size(); drawTabs(); drawPanel(); hud(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(size); requestAnimationFrame(t => { last = t; frame(t); });
  }
  window.__meridian = { get s() { return s; }, M, size, frame: advance };
  const hot = window.claude && window.claude.hot;
  try { if (hot && hot.snapshot) hot.snapshot(() => playing ? { s, prefs } : {}); } catch (e) { }
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
