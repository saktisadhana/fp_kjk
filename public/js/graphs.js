// SVG stimulus graphs for the five games. Pure functions: stim (from the bank) -> SVG string.
// Projector and phones render the same question set; phones use compact graph layouts.
(function () {
  const INK = '#1f1640', PINK = '#e0457b', GOOD = '#2f9e5a', BAD = '#e5484d', GOLD = '#f2b632', BLUE = '#5aa7d6';
  const num = (v, d = 2) => Math.abs(v).toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
  const fmt = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(v, d);
  const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img">${body}</svg>`;
  const path = (pts) => 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const text = (x, y, s, cls = 'g-axis', anchor = 'start', extra = '') => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}" ${extra}>${s}</text>`;

  // ---------------- Nyquist ----------------
  // reveal: { good: kS/s, bad: kS/s } -> green dots at the key rate, red rings + alias at a too-low rate
  function nyquist(st, { w = 760, h = 250, reveal = null } = {}) {
    const comps = st.comps, fmax = Math.max(...comps);
    const T = st.fs ? 1 : Math.min(3, Math.max(0.6, 4.5 / fmax)); // ms window
    const L = 52, R = w - 16, top = 18, bot = h - 34, mid = (top + bot) / 2, amp = (bot - top) / 2 - 4;
    const X = (t) => L + (t / T) * (R - L), Y = (v) => mid - v * amp;
    const sig = (t) => comps.reduce((s, f) => s + Math.sin(2 * Math.PI * f * t), 0) / comps.length;
    const N = 500, pts = [];
    for (let i = 0; i <= N; i++) pts.push([X((T * i) / N), Y(sig((T * i) / N))]);
    let out = `<line x1="${L}" y1="${mid}" x2="${R}" y2="${mid}" stroke="${INK}" stroke-width="2"/>`;
    out += `<line x1="${L}" y1="${top}" x2="${L}" y2="${bot}" stroke="${INK}" stroke-width="2"/>`;
    out += text(L - 8, Y(1) + 5, '+1', 'g-axis', 'end') + text(L - 8, Y(-1) + 5, '−1', 'g-axis', 'end');
    for (let k = 0; k <= 3; k++) {
      const t = (T * k) / 3;
      out += `<line x1="${X(t)}" y1="${bot - 4}" x2="${X(t)}" y2="${bot + 4}" stroke="${INK}" stroke-width="2"/>` + text(X(t), bot + 24, k ? num(t) : '0 ms', 'g-axis', 'middle');
    }
    out += `<path d="${path(pts)}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
    const dots = (fs, style) => {
      let s = '';
      for (let n = 0; n / fs <= T + 1e-9; n++) {
        const t = n / fs;
        s += style === 'good'
          ? `<circle cx="${X(t)}" cy="${Y(sig(t))}" r="7" fill="${GOOD}" stroke="${INK}" stroke-width="2"/>`
          : `<circle cx="${X(t)}" cy="${Y(sig(t))}" r="8" fill="white" stroke="${style === 'bad' ? BAD : INK}" stroke-width="3"/>`;
      }
      return s;
    };
    const aliasPath = (fs) => {
      // lowest-frequency sine through the same sample points, phase-matched per component
      const al = (t) => comps.reduce((s, f) => {
        const r = ((f % fs) + fs) % fs;
        return s + (r <= fs / 2 ? 1 : -1) * Math.sin(2 * Math.PI * (r <= fs / 2 ? r : fs - r) * t);
      }, 0) / comps.length;
      const p = [];
      for (let i = 0; i <= N; i++) p.push([X((T * i) / N), Y(al((T * i) / N))]);
      return `<path d="${path(p)}" fill="none" stroke="${BAD}" stroke-width="3" stroke-dasharray="10 7"/>`;
    };
    if (st.fs) out += reveal ? aliasPath(st.fs) + dots(st.fs, 'bad') : dots(st.fs, 'plain');
    else if (reveal) {
      if (reveal.bad) out += aliasPath(reveal.bad) + dots(reveal.bad, 'bad');
      out += dots(reveal.good, 'good');
    }
    return svg(w, h, out);
  }

  // ---------------- Kuantisasi ----------------
  function quant(st, { w = 760, h = 260, reveal = false } = {}) {
    const L = 2 ** st.bits, D = (st.max - st.min) / L;
    const left = 64, right = w - 110, top = 14, bot = h - 14;
    const Y = (mv) => bot - ((mv - st.min) / (st.max - st.min)) * (bot - top);
    let out = '';
    for (let k = 0; k <= L; k++) out += `<line x1="${left}" x2="${right}" y1="${Y(st.min + k * D)}" y2="${Y(st.min + k * D)}" stroke="${INK}" stroke-opacity=".12" stroke-width="1.5"/>`;
    const idx = Math.min(L - 1, Math.max(0, Math.floor((st.x - st.min) / D)));
    const lvl = st.min + (idx + 0.5) * D;
    for (let i = 0; i < L; i++) {
      const v = st.min + (i + 0.5) * D, y = Y(v), hit = reveal && i === idx;
      out += `<line x1="${left}" x2="${right}" y1="${y}" y2="${y}" stroke="${hit ? PINK : INK}" stroke-width="${hit ? 4 : 2}" stroke-dasharray="${hit ? '' : '7 6'}"/>`;
      if (L <= 8 || i % 2 === idx % 2 || hit) out += text(right + 8, y + 5, fmt(v / 1000) + ' V', 'g-axis', 'start', hit ? `fill="${PINK}"` : '');
    }
    out += `<line x1="${left}" y1="${top}" x2="${left}" y2="${bot}" stroke="${INK}" stroke-width="2.5"/>`;
    out += text(left - 10, Y(st.max) + 5, fmt(st.max / 1000, 0) + ' V', 'g-axis', 'end');
    out += text(left - 10, Y(0) + 5, '0', 'g-axis', 'end');
    out += text(left - 10, Y(st.min) + 5, fmt(st.min / 1000, 0) + ' V', 'g-axis', 'end');
    // analog bump that peaks at the sample
    const pts = [];
    for (let i = 0; i <= 120; i++) {
      const t = i / 120;
      pts.push([left + 20 + t * (right - left - 60), Y(st.x * Math.sin(Math.PI * t))]);
    }
    out += `<path d="${path(pts)}" fill="none" stroke="${INK}" stroke-width="3" opacity=".55"/>`;
    const px = left + 20 + 0.5 * (right - left - 60);
    if (reveal) {
      out += `<line x1="${px}" y1="${Y(st.x)}" x2="${px}" y2="${Y(lvl)}" stroke="${PINK}" stroke-width="3"/>`;
      out += `<circle cx="${px}" cy="${Y(lvl)}" r="7" fill="${PINK}" stroke="${INK}" stroke-width="2"/>`;
      out += text(px + 16, (Y(st.x) + Y(lvl)) / 2 + 6, 'error ' + num(Math.abs(st.x - lvl) / 1000) + ' V', 'g-note', 'start', `fill="${PINK}"`);
    }
    out += `<circle cx="${px}" cy="${Y(st.x)}" r="9" fill="${GOLD}" stroke="${INK}" stroke-width="3"/>`;
    out += text(px, Y(st.x) + (st.x >= 0 ? -16 : 30), fmt(st.x / 1000) + ' V', 'g-note', 'middle');
    return svg(w, h, out);
  }

  function quantBudget(st, { w = 760, h = 260, reveal = false } = {}) {
    const range = st.max - st.min, n = st.bits.length;
    const left = 110, right = w - 30, rowH = (h - 30) / n;
    let out = '';
    st.bits.forEach((b, r) => {
      const L = 2 ** b, D = range / L, y = 30 + r * rowH + rowH / 2, hit = reveal && b === st.key;
      const ok = D / 2 <= st.maxErr;
      out += text(left - 18, y + 7, b + ' bit', 'g-note', 'end', hit ? `fill="${PINK}"` : '');
      for (let k = 0; k <= L; k++) {
        const x = left + (k / L) * (right - left);
        out += `<line x1="${x}" x2="${x}" y1="${y - 12}" y2="${y + 12}" stroke="${hit ? PINK : INK}" stroke-width="${k % L ? 1.5 : 3}"/>`;
      }
      out += `<line x1="${left}" x2="${right}" y1="${y}" y2="${y}" stroke="${hit ? PINK : INK}" stroke-width="${hit ? 4 : 2.5}"/>`;
      if (reveal) out += text(right, y - 20, `Δ ${num(D / 1000)} V, error maks ${num(D / 2000)} V`, 'g-axis', 'end', `fill="${ok ? (hit ? PINK : INK) : BAD}"`);
    });
    return svg(w, h, out);
  }

  // ---------------- Encoding ----------------
  // bits: string to show on the switches (reveal); otherwise "?"
  function enc(st, { w = 760, h = 260, bits = null } = {}) {
    // Reserve independent ladder and bit regions, including stroke and label gutters.
    // The level caption sits above the ladder, never in the space needed by the bits.
    const L = 2 ** st.bits, left = 32, ladW = Math.min(200, w * 0.32);
    const top = 38, bot = h - 16, rh = Math.min(28, (bot - top) / L);
    const bitLeft = left + ladW + Math.min(48, w * 0.07), right = w - 20;
    const gap = Math.min(14, w / 45), bw = Math.min(st.bits > 3 ? 54 : 62, (right - bitLeft - gap * (st.bits - 1)) / st.bits);
    const groupW = st.bits * bw + (st.bits - 1) * gap, sx = bitLeft + (right - bitLeft - groupW) / 2;
    const bh = Math.min(62, h * 0.24), by = h / 2 - bh * 0.7, weightY = by + bh + 28;
    let out = text(left + ladW / 2, 23, 'level ' + st.level, 'g-note', 'middle', 'font-weight="700"');
    for (let i = 0; i < L; i++) {
      const y = bot - (i + 1) * rh, hit = i === st.level;
      out += `<rect x="${left}" y="${y + 3}" width="${ladW}" height="${rh - 6}" rx="${(rh - 6) / 2}" fill="${hit ? GOLD : 'white'}" stroke="${INK}" stroke-width="${hit ? 3 : 1.8}"/>`;
      if (L <= 8 || i % 3 === 0 || hit) out += text(left - 10, y + rh / 2 + 5, i, 'g-axis', 'end', hit ? 'font-weight="700"' : '');
    }
    for (let k = 0; k < st.bits; k++) {
      const x = sx + k * (bw + gap), on = bits && bits[k] === '1';
      out += `<rect x="${x}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="${on ? GOLD : 'white'}" stroke="${INK}" stroke-width="3"/>`;
      out += text(x + bw / 2, by + bh * 0.74, bits ? bits[k] : '?', 'g-fact', 'middle', `fill="${INK}" style="font-size:${Math.min(34, bw * 0.75)}px"`);
      out += text(x + bw / 2, weightY, 2 ** (st.bits - 1 - k), 'g-note', 'middle');
    }
    out += text(sx + groupW / 2, weightY + 24, 'bobot', 'g-axis', 'middle');
    return svg(w, h, out);
  }

  // ---------------- µ-law ----------------
  const expand = (y, mu) => (mu ? (Math.pow(1 + mu, y) - 1) / mu : y);
  const compress = (x, mu) => (mu ? Math.log(1 + mu * x) / Math.log(1 + mu) : x);
  function gaps(mu) {
    const M = 7; // prototype convention: 4 bit -> 2^(4-1)-1 positive levels
    return { first: expand(1 / M, mu), last: 1 - expand((M - 1) / M, mu), levels: Array.from({ length: M + 1 }, (_, k) => expand(k / M, mu)) };
  }
  function mulaw(st, { w = 760, h = 260 } = {}) {
    const mu = st.mu, g = gaps(mu);
    const compact = w < 600; // phones: curve only, the gap bars need the projector's width
    const L = 44, R = compact ? w - 20 : 380, top = 18, bot = h - 34;
    const X = (x) => L + x * (R - L), Y = (y) => bot - y * (bot - top);
    let out = `<rect x="${X(0)}" y="${top}" width="${Math.max(4, X(g.first) - X(0))}" height="${bot - top}" fill="${BLUE}" opacity=".45"/>`;
    out += `<rect x="${X(1 - g.last)}" y="${top}" width="${X(1) - X(1 - g.last)}" height="${bot - top}" fill="${PINK}" opacity=".22"/>`;
    out += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="${INK}" stroke-width="2" stroke-dasharray="6 6" opacity=".6"/>`;
    const pts = [];
    for (let i = 0; i <= 200; i++) pts.push([X(i / 200), Y(compress(i / 200, mu))]);
    out += `<path d="${path(pts)}" fill="none" stroke="${INK}" stroke-width="3.5"/>`;
    for (const x of g.levels) out += `<circle cx="${X(x)}" cy="${Y(compress(x, mu))}" r="5.5" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`;
    out += `<line x1="${L}" y1="${bot}" x2="${R}" y2="${bot}" stroke="${INK}" stroke-width="2"/><line x1="${L}" y1="${top}" x2="${L}" y2="${bot}" stroke="${INK}" stroke-width="2"/>`;
    out += text(L, bot + 22, '0', 'g-axis', 'middle') + text(R, bot + 22, '1', 'g-axis', 'middle') + text((L + R) / 2, bot + 22, 'sinyal masuk', 'g-axis', 'middle');
    out += text(L + 8, top + 14, mu ? `µ = ${mu}, 4 bit` : 'tanpa companding, 4 bit', 'g-axis');
    if (compact) return svg(w, h, out);
    const bx = 430, bw = w - bx - 80, maxGap = 0.6;
    const bar = (y, label, v, color) =>
      text(bx, y - 10, label, 'g-note') +
      `<rect x="${bx}" y="${y}" width="${bw}" height="20" rx="10" fill="white" stroke="${INK}" stroke-width="2.5"/>` +
      `<rect x="${bx}" y="${y}" width="${Math.max(16, (v / maxGap) * bw)}" height="20" rx="10" fill="${color}" stroke="${INK}" stroke-width="2.5"/>` +
      text(bx + bw + 12, y + 16, num(v, v < 0.01 ? 3 : 2), 'g-note');
    out += text(bx, top + 14, 'Jarak antar level', 'g-note', 'start', 'font-weight="700"');
    out += bar(top + 58, 'sinyal pelan', g.first, BLUE) + bar(top + 128, 'sinyal keras', g.last, PINK);
    out += text(bx, top + 186, 'garis putus = tanpa companding (0,14)', 'g-axis');
    return svg(w, h, out);
  }

  // ---------------- Delta modulation ----------------
  // reveal: { wrong: bool } draws the correct step solid and the other direction dashed
  function dm(st, { w = 760, h = 260, reveal = null, small = false } = {}) {
    const d = st.delta, targets = st.targets, i = st.step, single = targets.length === 1;
    const refs = [single ? st.ref : 0];
    targets.forEach((t, k) => refs.push(refs[k] + (t >= refs[k] ? d : -d)));
    const vals = [...targets, ...refs, st.first ?? 0, st.ref];
    const hi = Math.ceil((Math.max(...vals) + d / 2) / d) * d, lo = Math.floor((Math.min(...vals) - d / 2) / d) * d;
    const L = small ? 50 : 76, R = w - 14, top = 14, bot = h - 14;
    const Y = (v) => top + ((hi - v) / (hi - lo)) * (bot - top);
    const cw = (R - L) / 5.2, X = (k) => L + (k + 1) * cw;
    let out = '';
    for (let v = lo; v <= hi + 1e-9; v += d) {
      out += `<line x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${INK}" stroke-opacity="${Math.abs(v) < 1e-9 ? 0.4 : 0.14}" stroke-dasharray="4 6"/>`;
      if (!small || Math.round(v / d) % 2 === 0) out += text(L - 8, Y(v) + 5, fmt(v), 'g-axis', 'end', small ? 'style="font-size:13px"' : '');
    }
    const stair = [[L, Y(refs[0])]];
    for (let k = 0; k < i; k++) stair.push([X(k), Y(refs[k])], [X(k), Y(refs[k + 1])]);
    stair.push([X(i), Y(st.ref)]);
    out += `<path d="${path(stair)}" fill="none" stroke="${INK}" stroke-width="${small ? 3.5 : 5}" stroke-linejoin="round"/>`;
    if (reveal) {
      const up = st.target >= st.ref, next = st.ref + (up ? d : -d), other = st.ref + (up ? -d : d);
      if (reveal.wrong) out += `<path d="M${X(i)} ${Y(st.ref)}V${Y(other)}H${X(i) + cw * 0.7}" fill="none" stroke="${BAD}" stroke-width="3.5" stroke-dasharray="8 6"/>`;
      out += `<path d="M${X(i)} ${Y(st.ref)}V${Y(next)}H${X(i) + cw * 0.7}" fill="none" stroke="${GOOD}" stroke-width="5"/>`;
    }
    if (st.first !== undefined && st.first !== null) out += `<circle cx="${X(-0.55)}" cy="${Y(st.first)}" r="${small ? 7 : 10}" fill="white" stroke="${INK}" stroke-width="2" opacity=".45"/>`;
    for (let k = 0; k <= i; k++) {
      const cur = k === i, r = small ? (cur ? 12 : 9) : cur ? 17 : 13;
      out += `<circle cx="${X(k)}" cy="${Y(targets[k])}" r="${r}" fill="${cur ? GOLD : 'white'}" stroke="${cur ? PINK : INK}" stroke-width="${cur ? 4 : 2.5}"/>`;
      if (!single) out += text(X(k), Y(targets[k]) + (small ? 5 : 6), k + 1, 'g-axis', 'middle', `style="font-size:${small ? 12 : 16}px;font-weight:700"`);
    }
    return svg(w, h, out);
  }

  window.Graphs = { nyquist, quant, quantBudget, enc, mulaw, dm, gaps, fmt, num };
})();
