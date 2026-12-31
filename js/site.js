// Cardiovascular Digital Twin site, sections 1 to 6. Plain JavaScript, no libraries.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const D = JSON.parse($('data-twin').textContent);
  const S = window.SITE || {};
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };


  // keep chart text at least its intended pixel size when an SVG is drawn smaller than its viewBox
  const fitted = [];
  function fitText(svg, vw) { fitted.push([svg, vw]); fitOne(svg, vw); }
  function fitOne(svg, vw) {
    const w = svg.getBoundingClientRect().width || vw, k = Math.max(1, vw / w);
    svg.querySelectorAll('text').forEach((t) => { if (!t.dataset.fs) t.dataset.fs = t.getAttribute('font-size') || 14; t.setAttribute('font-size', (t.dataset.fs * k).toFixed(1)); });
  }
  let ft; window.addEventListener('resize', () => { clearTimeout(ft); ft = setTimeout(() => fitted.forEach(([s, v]) => fitOne(s, v)), 160); });

  // ---- settings: anything switched off is removed, so it leaves no gap
  document.querySelectorAll('[data-setting]').forEach((el) => { if (!S[el.dataset.setting]) el.remove(); });

  // ---- accessible radio group (arrow keys move and select)
  function radioGroup(container, items, onSelect, initial) {
    const buttons = items.map((it, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'choice'; b.setAttribute('role', 'radio'); b.innerHTML = it.html;
      b.addEventListener('click', () => select(i, false));
      b.addEventListener('keydown', (e) => {
        let j = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % items.length;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + items.length) % items.length;
        if (j !== null) { e.preventDefault(); select(j, true); }
      });
      container.appendChild(b); return b;
    });
    function select(i, focus) {
      buttons.forEach((b, j) => { b.setAttribute('aria-checked', String(i === j)); b.tabIndex = i === j ? 0 : -1; });
      if (focus) buttons[i].focus();
      onSelect(items[i], i);
    }
    select(initial || 0, false);
  }

  // =========================================================
  // 1. Monitor: five simulated signals, swept in real time, smooth curves
  // =========================================================
  (function monitor() {
    const SIG = [
      { k: 'P_sas', unit: 'mmHg', c: '--sig-psas' }, { k: 'P_lv', unit: 'mmHg', c: '--sig-plv' },
      { k: 'V_lv', unit: 'mL', c: '--sig-vlv' }, { k: 'P_pas', unit: 'mmHg', c: '--sig-ppas' }, { k: 'P_ra', unit: 'mmHg', c: '--sig-pra' },
    ];
    const w = D.wave, n = w.signals.P_sas.length;
    const cv = $('monitor'), ctx = cv.getContext('2d');
    const labels = $('laneLabels');
    const reads = SIG.map((s) => { const d = document.createElement('div'); d.className = 'lane-label'; d.innerHTML = `<b style="color:var(${s.c})">--</b><span>${s.k} · ${s.unit}</span>`; labels.appendChild(d); return d; });
    const ranges = SIG.map((s) => { const v = w.signals[s.k]; const lo = Math.min(...v), hi = Math.max(...v), p = (hi - lo) * 0.1; return [lo - p, hi + p]; });
    const cols = SIG.map((s) => css(s.c));
    // Catmull-Rom between saved points, so the line is smooth, not stepped
    function val(k, t) {
      const v = w.signals[k]; const i = Math.floor(t), f = t - i;
      const p0 = v[(i - 1 + n) % n], p1 = v[i % n], p2 = v[(i + 1) % n], p3 = v[(i + 2) % n];
      return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    }
    let W, H, laneH, span;
    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      laneH = H / SIG.length; span = W < 700 ? W : W / 2; // two heartbeats fill half the width on large screens
      reads.forEach((d, i) => { d.style.top = (i * laneH + laneH * 0.5 - 12) + 'px'; });
      ctx.clearRect(0, 0, W, H);
    }
    const tAt = (x) => ((x % span) / span) * (n - 1);
    const yAt = (li, x) => { const [lo, hi] = ranges[li]; const top = li * laneH + laneH * 0.12, h = laneH * 0.76; return top + h - ((val(SIG[li].k, tAt(x)) - lo) / (hi - lo)) * h; };
    function seg(x0, x1) {
      ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      SIG.forEach((s, li) => { ctx.strokeStyle = cols[li]; ctx.beginPath(); for (let x = x0; x <= x1; x += 1) { const y = yAt(li, x); x === x0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); });
    }
    function setReads(x) { reads.forEach((d, i) => { d.firstChild.textContent = Math.round(val(SIG[i].k, tAt(x))); }); }
    size();
    if (reduced) { seg(0, W); setReads(W / 2); }
    let x = 0, last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const nx = x + (span / w.duration_s) * dt, gap = Math.min(80, W * 0.06);
      ctx.clearRect(x, 0, gap, H); if (x + gap > W) ctx.clearRect(0, 0, x + gap - W, H);
      seg(Math.floor(x), Math.min(W, Math.ceil(nx))); setReads(x);
      x = nx >= W ? 0 : nx;
      if (!document.hidden) requestAnimationFrame(frame);
    }
    if (!reduced) requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduced) { last = performance.now(); requestAnimationFrame(frame); } });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); x = 0; if (reduced) { seg(0, W); setReads(W / 2); } }, 150); });
  })();

  // =========================================================
  // 3. Ask for a patient: three rulers, heart-rate counts behind the third
  // =========================================================
  (function ask() {
    const P = D.presets, H = D.heart_rate_histogram;
    const LINES = {
      demo: 'The original set stops at 102 beats a minute, so its best answer is 101. My set answers with 124.',
      fastlow: 'The original set has nobody above 102. My set answers with 134.',
      rest: 'Both sets do well here. The original is slightly closer.',
      tie: 'The original wins. It has far more patients in this range.',
    };
    const LANES = [
      { k: 'SBP', name: 'Upper pressure', unit: 'SBP, mmHg', lo: 40, hi: 200, step: 20, h: 64 },
      { k: 'DBP', name: 'Lower pressure', unit: 'DBP, mmHg', lo: 20, hi: 120, step: 20, h: 64 },
      { k: 'HR', name: 'Heart rate', unit: 'beats a minute', lo: 40, hi: 145, step: 20, h: 150 },
    ];
    const text = css('--text'), quiet = css('--quiet'), line = css('--line'), cyan = css('--sig-psas');
    const share = (set) => { const t = H[set].bins.reduce((a, b) => a + b.count, 0); return H[set].bins.map((b) => ({ ...b, s: b.count / t })); };
    const hO = share('original_40k'), hR = share('pilot8');
    const smax = Math.max(...hO.map((b) => b.s), ...hR.map((b) => b.s));
    let current;
    const lanes = LANES.map((L) => {
      const row = document.createElement('div'); row.className = 'lane';
      row.innerHTML = `<div class="name">${L.name}<span>${L.unit}</span></div>`;
      const svg = mk('svg', { role: 'img', 'aria-label': `${L.name}: the request and the closest match in each set` });
      const read = document.createElement('div'); read.className = 'read';
      row.appendChild(svg); row.appendChild(read); $('lanes').appendChild(row);
      return { L, svg, read };
    });
    function draw(lane, p) {
      const { L, svg, read } = lane; svg.innerHTML = '';
      const W = Math.max(240, Math.round(svg.getBoundingClientRect().width) || 900), Hh = L.h, base = Hh - 30;
      svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.style.height = Hh + 'px';
      const sx = (v) => 10 + ((v - L.lo) / (L.hi - L.lo)) * (W - 20);
      if (L.k === 'HR') {
        const defs = mk('defs', {}, svg);
        const pat = mk('pattern', { id: 'hatchHR', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
        mk('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: quiet, 'stroke-width': 1.6 }, pat);
        const o = P.hr_range.original;
        mk('rect', { x: sx(L.lo), y: 4, width: sx(o[0]) - sx(L.lo), height: base - 4, fill: 'url(#hatchHR)', opacity: 0.6 }, svg);
        mk('rect', { x: sx(o[1]), y: 4, width: sx(L.hi) - sx(o[1]), height: base - 4, fill: 'url(#hatchHR)', opacity: 0.6 }, svg);
        // counts, each as a share of its own set
        const bh = (s) => (s / smax) * (base - 14);
        hR.forEach((b) => { if (b.count) mk('rect', { x: sx(b.from) + 1, y: base - bh(b.s), width: sx(b.to) - sx(b.from) - 2, height: bh(b.s), fill: cyan, 'fill-opacity': 0.35 }, svg); });
        let d = `M${sx(hO[0].from)} ${base}`;
        hO.forEach((b) => { d += ` L${sx(b.from)} ${base - bh(b.s)} L${sx(b.to)} ${base - bh(b.s)}`; });
        d += ` L${sx(hO[hO.length - 1].to)} ${base}`;
        mk('path', { d, fill: 'none', stroke: text, 'stroke-width': 2 }, svg);
      }
      mk('line', { x1: 10, x2: W - 10, y1: base, y2: base, stroke: line, 'stroke-width': 2 }, svg);
      for (let v = Math.ceil(L.lo / L.step) * L.step; v <= L.hi; v += L.step) {
        const t = mk('text', { x: sx(v), y: Hh - 6, fill: quiet, 'font-size': 14, 'text-anchor': 'middle', 'font-family': 'JetBrains Mono, monospace' }, svg); t.textContent = v;
      }
      const q = p.request[L.k], mo = p.matches.original[L.k], mr = p.matches.redesigned[L.k];
      const my = L.k === 'HR' ? base - 16 : base;
      mk('line', { x1: Math.min(sx(q), sx(mo), sx(mr)), x2: Math.max(sx(q), sx(mo), sx(mr)), y1: my, y2: my, stroke: quiet, 'stroke-width': 2 }, svg);
      mk('line', { x1: sx(q), x2: sx(q), y1: 2, y2: base + 6, stroke: text, 'stroke-width': 3, 'stroke-dasharray': '6 4' }, svg);
      mk('circle', { cx: sx(mo), cy: my, r: 9, fill: '#05080C', stroke: text, 'stroke-width': 3 }, svg);
      mk('rect', { x: sx(mr) - 7, y: my - 7, width: 14, height: 14, fill: cyan, stroke: '#05080C', 'stroke-width': 1.5, transform: `rotate(45 ${sx(mr)} ${my})` }, svg);
      const fd = (d) => (d === 0 ? '±0' : d > 0 ? '+' + d : '\u2212' + Math.abs(d));
      read.innerHTML = `<span>request <b>${q}</b></span><span>original 40,000 <b>${mo}</b> <span class="d">${fd(mo - q)}</span></span><span>my redesigned set <b>${mr}</b> <span class="d">${fd(mr - q)}</span></span>`;
      read.style.display = 'grid';
    }
    function render(p) {
      current = p;
      ['SBP', 'DBP', 'HR'].forEach((k) => { $('q-' + k).textContent = p.request[k]; });
      lanes.forEach((l) => draw(l, p));
      $('verdict').textContent = LINES[p.id];
    }
    const items = P.presets.map((p) => ({ p, html: `${p.label}<br><span class="num">${p.request.SBP}/${p.request.DBP}, ${p.request.HR}</span>` }));
    radioGroup($('presets'), items, ({ p }) => render(p), 0);
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => render(current), 150); });
  })();

  // =========================================================
  // 4. Spring: which waveform files a question must open
  // =========================================================
  (function storage() {
    const Q = D.storage_queries;
    const NAMES = {
      weak: ['Weak hearts', 'pumping strength (ejection fraction) below 30%'],
      lung: ['High lung pressure', 'upper lung pressure above 35 mmHg'],
      fast: ['Fast hearts', 'above 110 beats a minute'],
    };
    const grid = $('blocks'); const cells = [];
    for (let i = 0; i < 400; i++) { const c = document.createElement('i'); const b = document.createElement('b'); c.appendChild(b); grid.appendChild(c); cells.push(b); }
    const items = Q.queries.map((q) => ({ q, html: `${NAMES[q.id][0]}<br><span class="num" style="font-family:var(--sans)">${NAMES[q.id][1]}</span>` }));
    radioGroup($('queries'), items, ({ q }) => {
      const full = Math.floor(q.matches / 100), part = (q.matches % 100) / 100;
      cells.forEach((b, i) => { b.style.height = (i < full ? 100 : i === full ? part * 100 : 0) + '%'; });
      $('qresult').innerHTML = `Opens <span class="num">${q.matches.toLocaleString('en-US')}</span> of <span class="num">40,000</span> waveform files`;
      $('qline').textContent = q.id === 'fast' ? 'Zero. The gap that shows up in the demo was already in the data.' : '';
    }, 0);
  })();

  // =========================================================
  // 5. Demo video with controls below the picture, so the caption bar stays visible
  // =========================================================
  (function video() {
    const v = $('demoVideo'); if (!v) return;
    const play = $('vPlay'), seek = $('vSeek'), t = $('vTime');
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    play.addEventListener('click', () => { v.paused ? v.play() : v.pause(); });
    v.addEventListener('play', () => { play.textContent = 'Pause'; play.setAttribute('aria-label', 'Pause the recorded demo'); });
    v.addEventListener('pause', () => { play.textContent = 'Play'; play.setAttribute('aria-label', 'Play the recorded demo'); });
    v.addEventListener('timeupdate', () => { if (v.duration) { seek.value = Math.round((v.currentTime / v.duration) * 1000); t.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration)}`; } });
    seek.addEventListener('input', () => { if (v.duration) v.currentTime = (seek.value / 1000) * v.duration; });
    v.addEventListener('click', () => play.click());
  })();

  // =========================================================
  // 6. What the network can see: twelve bars move between four choices
  // =========================================================
  (function network() {
    const N = D.patchtst_25k;
    const LABELS = { eight: 'Eight waveforms', six: 'Six waveforms', two_same: 'Two from the same artery', two_sides: 'Two, one from the body and one from the lungs' };
    const rows = N.settings.map((s) => {
      const r = document.createElement('div'); r.className = 'bar-row';
      r.innerHTML = `<div class="lab">${s.name}</div><div class="track"><div class="fill"></div></div><div class="v"></div>`;
      $('bars').appendChild(r); return r;
    });
    const items = N.runs.map((run) => ({ run, html: `${LABELS[run.id]}<br><span class="num">Average score ${run.mean_r2.toFixed(2)}</span>` }));
    radioGroup($('nets'), items, ({ run }) => {
      $('mean').innerHTML = `${LABELS[run.id]}: average score <span class="num">${run.mean_r2.toFixed(2)}</span>`;
      $('twoLine').hidden = !run.id.startsWith('two');
      run.r2.forEach((v, i) => {
        const f = rows[i].querySelector('.fill');
        f.classList.toggle('neg', v < 0);
        f.style.width = v < 0 ? '' : (v * 100) + '%';
        rows[i].querySelector('.v').textContent = v.toFixed(2);
      });
      $('bars').setAttribute('aria-label', `R squared for each hidden setting, ${LABELS[run.id]}: ` + N.settings.map((s, i) => `${s.name} ${run.r2[i].toFixed(2)}`).join(', '));
    }, 0);
  })();

  // =========================================================
  // 8. Eight pilots: two pressure maps and the reach chart
  // =========================================================
  (function pilots() {
    const O = D.outlines, R = D.pilots.rows.filter((r) => r.id !== 'merged');
    const TEXT = {
      original: ['<b>Original set.</b> 40,000 patients. Every setting drawn evenly across its range.', 'Body 52%, lung 21%.'],
      p1: ['<b>Pilot 1.</b> 500 patients. I opened four fixed values and let the heart rate run from 45 to 140.', 'Body 46%, lung 51%. The lungs opened up. The body side slipped.'],
      p2: ['<b>Pilot 2.</b> 500 patients. I widened seven more ranges.', 'Body 39%, lung 63%. It broke. The typical patient had four leaking valves and a blood pressure of 52/35.'],
      p3: ['<b>Pilot 3.</b> 500 patients. I stopped drawing every setting on its own. With 17 of them, the chance that all land near normal is about 1 in 130,000. Now each patient starts healthy and gets zero to five diagnoses.', 'Body 60%, lung 36%. The body side recovered. The lungs fell back.'],
      p4: ['<b>Pilot 4.</b> 1,000 patients. I corrected the healthy starting point.', 'Body 100%, lung 48%.'],
      p5: ['<b>Pilot 5.</b> 5,000 patients. I made the valve leaks milder, because the old ones were worse than severe.', 'Body 98%, lung 43%. More realistic leaks, less reach.'],
      p6: ['<b>Pilot 6.</b> 8,000 patients. Three lung settings now change in every patient, an idea from a mentor.', 'Body 94%, lung 85%. The biggest jump of the year.'],
      p7: ['<b>Pilot 7.</b> 8,000 patients. A teammate reviewed my code and found four problems. I reproduced all four and fixed them.', 'Body 94%, lung 85%. The same reach, but now I could trust it.'],
      p8: ['<b>Pilot 8.</b> 20,000 patients. Slow hearts run longer, so they have time to settle. Then I thinned out the low-pressure patients.', '9,138 kept. Body 100%, lung 96%.'],
    };
    const text = css('--text'), quiet = css('--quiet'), line = css('--line'), cloud = css('--cloud'), real = css('--real');
    const VW = 580, VH = 460, M = { l: 52, r: 14, t: 70, b: 58 };
    function makeMap(svg, side) {
      const ax = O.axes[side]; svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
      const sx = (x) => M.l + ((x - ax.x_range[0]) / (ax.x_range[1] - ax.x_range[0])) * (VW - M.l - M.r);
      const sy = (y) => VH - M.b - ((y - ax.y_range[0]) / (ax.y_range[1] - ax.y_range[0])) * (VH - M.t - M.b);
      const stepX = side === 'body' ? 20 : 10, stepY = 10 * (side === 'body' ? 2 : 1);
      for (let x = Math.ceil(ax.x_range[0] / stepX) * stepX; x <= ax.x_range[1]; x += stepX) {
        mk('line', { x1: sx(x), x2: sx(x), y1: M.t, y2: VH - M.b, stroke: line }, svg);
        mk('text', { x: sx(x), y: VH - M.b + 20, fill: quiet, 'font-size': 14, 'text-anchor': 'middle', 'font-family': 'JetBrains Mono, monospace' }, svg).textContent = x;
      }
      for (let y = Math.ceil(ax.y_range[0] / stepY) * stepY; y <= ax.y_range[1]; y += stepY) {
        mk('line', { x1: M.l, x2: VW - M.r, y1: sy(y), y2: sy(y), stroke: line }, svg);
        mk('text', { x: M.l - 8, y: sy(y) + (y === ax.y_range[0] ? 0 : 5), fill: quiet, 'font-size': 14, 'text-anchor': 'end', 'font-family': 'JetBrains Mono, monospace' }, svg).textContent = y;
      }
      mk('text', { x: (M.l + VW - M.r) / 2, y: VH - 10, fill: text, 'font-size': 15, 'text-anchor': 'middle' }, svg).textContent = ax.x;
      const yl = mk('text', { x: 4, y: 54, fill: text, 'font-size': 15 }, svg); yl.textContent = '\u2191 ' + ax.y;
      const title = mk('text', { x: 4, y: 22, fill: text, 'font-size': 20, 'font-weight': 700 }, svg);
      const cloudG = mk('g', { class: 'cloud' }, svg);
      const realG = mk('g', {}, svg);
      const path = (loops) => loops.map((lp) => 'M' + lp.map((p) => `${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('L') + 'Z').join('');
      O.real_outline[side].forEach((band) => mk('path', { d: path(band), fill: 'none', stroke: real, 'stroke-width': 2, 'stroke-dasharray': '7 5' }, realG));
      const fills = [0.28, 0.5, 0.8];
      const bandPaths = [2, 1, 0].map((bi) => mk('path', { fill: cloud, 'fill-opacity': fills[bi], 'fill-rule': 'evenodd' }, cloudG));
      return {
        show(setId, reach) {
          const set = O.sets.find((s) => s.id === setId);
          [2, 1, 0].forEach((bi, k) => bandPaths[k].setAttribute('d', path(set[side][bi])));
          title.textContent = `${side === 'body' ? 'Body' : 'Lung'} ${reach}%`;
          svg.setAttribute('aria-label', `${ax.x} against ${ax.y}. ${set.name}: reach ${reach}%.`);
          fitOne(svg, VW);
        },
      };
    }
    const mb = makeMap($('mapBody'), 'body'), ml = makeMap($('mapLung'), 'lung');
    fitted.push([$('mapBody'), VW], [$('mapLung'), VW]);
    // reach chart, drawn at the real pixel width so the text stays readable on a phone
    const rc = $('reachChart'), RH = 300, P = { l: 52, r: 64, t: 24, b: 44 };
    let RW = 1000, rx, ry, lineEls, curStep = 0;
    const LINES = [['body', css('--sig-psas'), 'Body'], ['lung', css('--sig-ppas'), 'Lung']];
    function buildReach() {
      rc.innerHTML = '';
      RW = Math.max(320, Math.round(rc.getBoundingClientRect().width) || 1000);
      rc.setAttribute('viewBox', `0 0 ${RW} ${RH}`); rc.style.height = RH + 'px';
      rx = (i) => P.l + (i / (R.length - 1)) * (RW - P.l - P.r); ry = (v) => RH - P.b - (v / 100) * (RH - P.t - P.b);
      for (let v = 0; v <= 100; v += 25) {
        mk('line', { x1: P.l, x2: RW - P.r, y1: ry(v), y2: ry(v), stroke: line }, rc);
        mk('text', { x: P.l - 10, y: ry(v) + 5, fill: quiet, 'font-size': 14, 'text-anchor': 'end', 'font-family': 'JetBrains Mono, monospace' }, rc).textContent = v + '%';
      }
      const narrow = RW < 600;
      R.forEach((r, i) => mk('text', { x: rx(i), y: RH - 16, fill: quiet, 'font-size': 14, 'text-anchor': 'middle' }, rc).textContent = r.id === 'original' ? (narrow ? 'O' : 'Original') : (narrow ? '' : 'P') + r.id.slice(1));
      lineEls = LINES.map(([k, c]) => ({ k, c, rest: mk('path', { fill: 'none', stroke: c, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-opacity': 0.45 }, rc), path: mk('path', { fill: 'none', stroke: c, 'stroke-width': 3.5, 'stroke-linejoin': 'round' }, rc), g: mk('g', {}, rc) }));
    }
    buildReach();
    let rr; window.addEventListener('resize', () => { clearTimeout(rr); rr = setTimeout(() => { buildReach(); drawReach(curStep); }, 160); });
    function drawReach(n) {
      curStep = n;
      lineEls.forEach(({ k, c, path, rest, g }, li) => {
        path.setAttribute('d', R.slice(0, n + 1).map((r, i) => `${i ? 'L' : 'M'}${rx(i)} ${ry(r[k])}`).join(''));
        rest.setAttribute('d', R.slice(n).map((r, i) => `${i ? 'L' : 'M'}${rx(n + i)} ${ry(r[k])}`).join(''));
        g.innerHTML = '';
        R.forEach((r, i) => {
          const o = i > n ? 0.6 : 1;
          if (li === 0) mk('circle', { cx: rx(i), cy: ry(r[k]), r: i === n ? 8 : 6, fill: c, opacity: o }, g);
          else mk('rect', { x: rx(i) - 6, y: ry(r[k]) - 6, width: 12, height: 12, fill: c, opacity: o }, g);
          const above = (k === 'body') === (r.body >= r.lung);
          mk('text', { x: rx(i), y: ry(r[k]) + (above ? -12 : 24), fill: c, 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'JetBrains Mono, monospace' }, g).textContent = r[k];
        });
        mk('text', { x: rx(R.length - 1) + 14, y: ry(R[R.length - 1][k]) + (li ? 14 : 0), fill: c, 'font-size': 16, 'font-weight': 700 }, g).textContent = LINES[li][2];
      });
      rc.setAttribute('aria-label', 'Reach by step, ' + R.map((r) => `${r.name}: body ${r.body}%, lung ${r.lung}%`).join('; '));
    }
    const items = R.map((r, i) => ({ r, i, html: `${r.id === 'original' ? 'Original' : 'Pilot ' + r.id.slice(1)}<span class="num">${r.patients.toLocaleString('en-US')}</span>` }));
    radioGroup($('steps'), items, ({ r, i }) => {
      $('stepWhat').innerHTML = TEXT[r.id][0]; $('stepResult').textContent = TEXT[r.id][1];
      mb.show(r.id, r.body); ml.show(r.id, r.lung); drawReach(i);
    }, 0);
  })();

  // =========================================================
  // 9. Trimming against rebalancing
  // =========================================================
  (function trim() {
    const G = D.trim_vs_rebalance.severe_groups, box = $('trim');
    const rows = G.map((g) => {
      const d = document.createElement('div');
      d.innerHTML = `<div class="g-name">${g.name}</div>
        <div class="pair t"><span>Trimming</span><div class="tr"><i style="width:100%"></i></div><span class="num">${g.trimmed}</span></div>
        <div class="pair r"><span>Rebalancing</span><div class="tr"><i style="width:100%"></i></div><span class="num">${g.rebalanced}</span></div>`;
      box.appendChild(d); return { d, g };
    });
    box.setAttribute('aria-label', G.map((g) => `${g.name}: trimming kept ${g.trimmed} of ${g.before}, rebalancing kept ${g.rebalanced}`).join('; '));
    const run = () => rows.forEach(({ d, g }) => { d.querySelector('.t i').style.width = (g.trimmed / g.before) * 100 + '%'; d.querySelector('.r i').style.width = (g.rebalanced / g.before) * 100 + '%'; });
    if (reduced || !('IntersectionObserver' in window)) run();
    else { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setTimeout(run, 250); io.disconnect(); } }, { threshold: 0.4 }); io.observe(box); }
  })();

  // =========================================================
  // 9b. Each disease leaves its own mark
  // =========================================================
  (function marks() {
    const F = D.fingerprint, base = F.rows[0], dx = F.rows.slice(1);
    const ink = css('--ink'), accent = css('--accent-ink'), pl = css('--paper-line');
    const rows = F.measurements.map((m, j) => {
      const vals = F.rows.map((r) => r.medians[j]); let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
      const r = document.createElement('div'); r.className = 'fp-row';
      r.innerHTML = `<div class="lab">${m.name}<span>${m.unit}</span></div>`;
      const svg = mk('svg', { viewBox: '0 0 600 34', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      const sx = (v) => 10 + ((v - lo) / (hi - lo)) * 580;
      mk('line', { x1: 10, x2: 590, y1: 17, y2: 17, stroke: pl, 'stroke-width': 4 }, svg);
      const link = mk('line', { y1: 17, y2: 17, stroke: accent, 'stroke-width': 4 }, svg);
      mk('line', { x1: sx(base.medians[j]), x2: sx(base.medians[j]), y1: 3, y2: 31, stroke: ink, 'stroke-width': 3 }, svg);
      const dot = mk('rect', { x: -7, y: 10, width: 14, height: 14, fill: accent, class: 'dot' }, svg);
      const val = document.createElement('div'); val.className = 'val';
      r.appendChild(svg); r.appendChild(val); $('fp').appendChild(r);
      return { m, j, sx, dot, link, val, r };
    });
    const f = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(1));
    const items = dx.map((d) => ({ d, html: `${d.name}<br><span class="num">${d.patients} patients</span>` }));
    radioGroup($('dx'), items, ({ d }) => {
      $('dxN').textContent = `${d.name}: ${d.patients} patients, against ${base.patients} with no diagnosis.`;
      rows.forEach(({ j, sx, dot, link, val, r }) => {
        const a = base.medians[j], b = d.medians[j];
        dot.style.transform = `translateX(${sx(b)}px)`;
        link.setAttribute('x1', Math.min(sx(a), sx(b))); link.setAttribute('x2', Math.max(sx(a), sx(b)));
        val.innerHTML = `<span class="from">${f(a)}</span> to <b>${f(b)}</b>`;
        r.classList.toggle('moved', Math.abs(b - a) > Math.max(2, Math.abs(a) * 0.1));
      });
    }, 2);
  })();

  // =========================================================
  // 10. The final set against the original and Pilot 8
  // =========================================================
  (function finalReach() {
    const R = D.pilots.rows, pick = ['original', 'p8', 'merged'].map((id) => R.find((r) => r.id === id));
    const svg = $('finalChart'), W = 820, H = 3 * 104 + 30, ink = css('--ink'), q = css('--ink-quiet'), pl = css('--paper-line');
    const body = '#0B6E80', lung = '#9A6A00';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const sx = (v) => (v / 100) * (W - 150);
    [0, 50, 100].forEach((v) => { mk('line', { x1: sx(v) + 1, x2: sx(v) + 1, y1: 24, y2: H - 26, stroke: pl }, svg); mk('text', { x: sx(v) + (v ? 0 : 2), y: H - 6, 'font-size': 14, fill: q, 'text-anchor': v ? 'middle' : 'start', 'font-family': 'JetBrains Mono, monospace' }, svg).textContent = v + '%'; });
    pick.forEach((r, i) => {
      const y = i * 104;
      mk('text', { x: 0, y: y + 20, 'font-size': 17, 'font-weight': 700, fill: ink }, svg).textContent = r.name;
      [['body', body, 'Body'], ['lung', lung, 'Lung']].forEach(([k, c, nm], j) => {
        const yy = y + 32 + j * 30;
        mk('rect', { x: 1, y: yy, width: sx(r[k]), height: 24, fill: c }, svg);
        mk('text', { x: sx(r[k]) + 8, y: yy + 18, 'font-size': 15, fill: ink, 'font-family': 'JetBrains Mono, monospace' }, svg).textContent = `${nm} ${r[k]}%`;
      });
    });
    svg.setAttribute('aria-label', pick.map((r) => `${r.name}: body ${r.body}%, lung ${r.lung}%`).join('; '));
    fitText(svg, W);
  })();
})();
