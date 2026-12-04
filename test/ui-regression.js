// Screenshot-backed UI regressions with explicit bank-derived fixtures; no live classroom session is changed.
const { chromium } = require('@playwright/test');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { ROUNDS, PER_ROUND, publicQuestion, labelOf } = require('../server/bank');
const PUBLIC = path.join(__dirname, '..', 'public');
const OUT = path.join(__dirname, '..', 'anti-slop', 'evidence-004');
const records = [];
const errors = [];
let server, browser, revision = 0;
const socketFixture = `window.fixtureHandlers = {}; window.io = () => ({ on(name, fn) { (window.fixtureHandlers[name] ||= []).push(fn); return this; }, emit() {}, timeout() { return { emit(name, payload, cb) { if(name === 'time.sync') cb(null, Date.now()); } }; } });`;
const me = { id: 'fixture-A', seat: 'A', nickname: 'Meow', score: 75 };
const round = (idx) => { const { slots, backup, ...r } = ROUNDS[idx]; return r; };
const base = (data) => ({ phase: 'lobby', heatId: 'ui-fixture', roomCode: 'TEST', group: 1, perRound: PER_ROUND, revision: ++revision, serverNow: Date.now(), hostOnline: true, roundIdx: 2, slot: 0, me, seatsTaken: ['A'], ...data });
async function snapshot(page, data) {
  await page.evaluate((v) => window.fixtureHandlers['session.snapshot'].forEach((fn) => fn(v)), base(data));
  await page.waitForTimeout(220);
}
async function ready(page, url) {
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url);
  await page.evaluate(() => window.fixtureHandlers.connect.forEach((fn) => fn()));
  await page.evaluate(() => document.fonts.ready);
}
async function screenshot(page, name) { await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: false }); }
async function inViewport(page, selector, label) {
  const bounds = await page.locator(selector).evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width && el.getBoundingClientRect().height).map((el) => {
    const r = el.getBoundingClientRect(); return { tag: el.tagName, text: el.textContent.trim(), x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: innerWidth, height: innerHeight };
  }));
  for (const r of bounds) { assert.ok(r.x >= -1 && r.right <= r.width + 1 && r.y >= -1 && r.bottom <= r.height + 1, label + ': clipped ' + JSON.stringify(r)); }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, label + ': horizontal overflow');
  records.push({ label, visibleControls: bounds.length });
}
function publicView(data) {
  return { ...base({ me: undefined, ...data }), rounds: ROUNDS.map((r) => ({ id: r.id, no: r.no, topic: r.topic })), players: [{ ...me, online: true, locked: true }], playerCount: 1, joinUrl: 'http://fixture.local/join', qrSvg: '<svg viewBox="0 0 10 10"></svg>' };
}
async function hostSnapshot(page, data) {
  await page.evaluate((v) => window.fixtureHandlers['session.snapshot'].forEach((fn) => fn(v)), publicView(data));
  await page.waitForTimeout(500);
}
// Text closer than 10px to the inner edge of a board (wood frame, chalk box, bubble, chip), measured on glyph lines.
async function hugs(page, label) {
  const found = await page.evaluate(() => {
    const out = [];
    for (const b of document.querySelectorAll('.wood > .board, .chalk-box, .bubble, .lastbar, .prev')) {
      if (!b.getClientRects().length) continue;
      const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
      const L = r.left + parseFloat(cs.borderLeftWidth), R = r.right - parseFloat(cs.borderRightWidth), T = r.top + parseFloat(cs.borderTopWidth), B = r.bottom - parseFloat(cs.borderBottomWidth);
      const walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() && !n.parentElement.closest('svg') ? 1 : 2) });
      for (let n; (n = walk.nextNode());) {
        const range = document.createRange(); range.selectNodeContents(n);
        for (const q of range.getClientRects()) {
          const gap = Math.min(q.left - L, R - q.right, q.top - T, B - q.bottom);
          if (q.width && gap < 10) out.push({ board: String(b.className).slice(0, 30), gap: Math.round(gap), text: n.textContent.trim().slice(0, 40) });
        }
      }
    }
    return out;
  });
  assert.deepEqual(found, [], label + ': text hugs its board');
  records.push({ label: label + ': board padding >= 10px' });
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fixture');
    if (url.pathname === '/socket.io/socket.io.min.js') { res.writeHead(200, { 'Content-Type': 'application/javascript' }); return res.end(socketFixture); }
    const file = path.resolve(PUBLIC, url.pathname === '/join' ? 'join.html' : url.pathname === '/host' ? 'host.html' : url.pathname.slice(1));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, bytes) => {
      if (err) { res.writeHead(404); return res.end(); }
      const type = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }[path.extname(file)];
      res.writeHead(200, { 'Content-Type': type || 'application/octet-stream' }); res.end(bytes);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  const phone = await context.newPage();
  await ready(phone, url + '/join');
  for (const [width, height] of [[320, 568], [360, 640], [390, 720]]) {
    await phone.setViewportSize({ width, height });
    await snapshot(phone, { phase: 'demo', round: round(2), phaseEndsAt: Date.now() + 120000 });
    await inViewport(phone, '[data-act="pr-bit"], [data-act="pr-send"]', `practice controls ${width}x${height}`);
    if (width === 360) await screenshot(phone, 'phone-practice-360');
    for (const bits of [2, 3, 4]) {
      const q = ROUNDS[2].slots[0][bits - 2];
      const state = { phase: 'question', questionId: `fixture-${width}-${bits}`, round: round(2), question: publicQuestion(q), opensAt: Date.now(), deadline: Date.now() + 120000 };
      await snapshot(phone, state);
      await inViewport(phone, '.hud, .qprompt, [data-act="q-bit"], [data-act="q-send"]', `${bits}-bit editor ${width}x${height}`);
      await phone.evaluate(() => { window.bitBefore = document.querySelector('[data-act="q-bit"]'); window.timerBefore = document.querySelector('#qTimer svg'); window.avatarBefore = document.querySelector('.hud img'); });
      await phone.locator('[data-act="q-bit"]').first().tap();
      assert.equal(await phone.evaluate(() => window.bitBefore === document.querySelector('[data-act="q-bit"]') && window.timerBefore === document.querySelector('#qTimer svg') && window.avatarBefore === document.querySelector('.hud img')), true, 'bit input recreated DOM');
      assert.equal(await phone.locator('[data-act="q-bit"]').first().getAttribute('aria-pressed'), 'true');
      assert.equal(await phone.locator('[data-decimal="q"]').textContent(), String(2 ** (bits - 1)));
      await snapshot(phone, state);
      assert.equal(await phone.evaluate(() => window.bitBefore === document.querySelector('[data-act="q-bit"]')), true, 'peer snapshot recreated edited bit controls');
      if (width === 360 && bits === 4) await screenshot(phone, 'phone-bits-360');
    }
    for (const idx of [0, 1, 3, 4]) {
      const q = ROUNDS[idx].slots[0][1];
      await snapshot(phone, { phase: 'question', roundIdx: idx, round: round(idx), questionId: `choice-${width}-${idx}`, question: publicQuestion(q), opensAt: Date.now(), deadline: Date.now() + 120000 });
      await inViewport(phone, '.qprompt, [data-act="q-opt"]', `answer controls round ${idx + 1} ${width}x${height}`);
      await hugs(phone, `phone question round ${idx + 1} ${width}x${height}`);
      if (width === 360 && idx === 0) await screenshot(phone, 'phone-choices-360');
    }
  }
  const results = Array.from({ length: 4 }, (_, i) => ({ correct: i !== 2, rank: 1, value: 'a', answerLabel: '+3 V', points: i === 2 ? 0 : 25, explain: 'Interval [+2, +3), level +2,5 V. Bandingkan sampel dengan batas interval, lalu hitung indeks.', valueLabel: '+2 V' }));
  await phone.setViewportSize({ width: 360, height: 640 });
  await snapshot(phone, { phase: 'reveal', roundIdx: 1, round: round(1), myRound: { roundScore: 75, place: 1, results } });
  await phone.waitForFunction(() => Number(document.querySelector('[data-count]')?.textContent) === 75);
  await inViewport(phone, '.round-summary, .round-details summary', 'round result and disclosure 360x640');
  await hugs(phone, 'phone round result 360x640');
  await screenshot(phone, 'phone-summary-360');
  await phone.locator('.round-details summary').click();
  await phone.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  assert.ok(await phone.evaluate(() => scrollY > 0), 'fixture must actually scroll before switching round');
  await screenshot(phone, 'phone-summary-expanded');
  await snapshot(phone, { phase: 'demo', roundIdx: 2, round: round(2), phaseEndsAt: Date.now() + 120000 });
  assert.equal(await phone.evaluate(() => scrollY), 0, 'new round inherited old scroll');
  await inViewport(phone, '[data-act="pr-bit"], [data-act="pr-send"]', 'practice after scrolling results');
  records.push({ label: 'new phase resets scroll; same-question bits preserve DOM and focus' });
  await phone.emulateMedia({ reducedMotion: 'reduce' });
  await snapshot(phone, { phase: 'lobby', round: null, roundIdx: -1 });
  assert.equal(await phone.locator('#app').evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
  records.push({ label: 'reduced motion disables screen transitions' });
  await hugs(phone, 'phone lobby');
  const host = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await ready(host, url + '/host');
  await hostSnapshot(host, { phase: 'demo', roundIdx: 0, round: round(0), phaseEndsAt: Date.now() + 120000 });
  const guide = await host.locator('.score-guide .board').evaluate((el) => {
    const r = el.getBoundingClientRect(); const t = el.querySelector('.pt').getBoundingClientRect(); return { left: t.left - r.left, right: r.right - t.right, top: t.top - r.top, bottom: r.bottom - t.bottom };
  });
  assert.ok(guide.left >= 12 && guide.right >= 12 && guide.bottom >= 8, 'score guide text touches board: ' + JSON.stringify(guide));
  await hugs(host, 'laptop intro');
  await screenshot(host, 'laptop-intro');
  for (const bits of [2, 3, 4]) {
    const q = ROUNDS[2].slots[0][bits - 2];
    await hostSnapshot(host, { phase: 'reveal', roundIdx: 2, round: round(2), questionId: null, lastQid: `fixture-enc-${bits}`, reveal: [{ slot: 0, q: { ...publicQuestion(q), answer: q.answer, answerLabel: q.answer, explain: q.explain }, perPlayer: [{ playerId: me.id, value: q.answer, correct: true, rank: 1, points: 25 }], wrong: 0 }] });
    assert.equal(await host.locator('.graph svg rect').count(), 2 ** bits + bits, `fixture must really render ${bits} bits, not reuse an earlier reveal`);
    const clipped = await host.locator('.graph svg').evaluate((svg) => {
      const box = svg.viewBox.baseVal;
      return [...svg.querySelectorAll('rect,text')].filter((el) => { const r = el.getBBox(); return r.x < -1 || r.y < -1 || r.x + r.width > box.width + 1 || r.y + r.height > box.height + 1; }).map((el) => ({ tag: el.tagName, text: el.textContent }));
    });
    assert.deepEqual(clipped, [], `encoding ${bits} bits SVG clipping`);
    if (bits === 4) await screenshot(host, 'laptop-encoding-reveal');
  }
  records.push({ label: 'laptop 2/3/4-bit graphs fit actual reveal SVG bounds' });
  for (let idx = 0; idx < ROUNDS.length; idx++) {
    for (let ver = 0; ver < Object.keys(ROUNDS[idx].slots[0]).length; ver++) {
      for (let slot = 0; slot < PER_ROUND; slot++) {
        const q = ROUNDS[idx].slots[slot][ver], pq = publicQuestion(q);
        await hostSnapshot(host, { phase: 'question', roundIdx: idx, round: round(idx), slot, questionId: `hug-${idx}-${ver}-${slot}`, question: pq, opensAt: Date.now(), deadline: Date.now() + 120000, last: slot ? { slot: slot - 1, questionId: 'prev', q: { answerLabel: labelOf(q, q.answer) }, perPlayer: [{ correct: true }] } : null });
        await hugs(host, `laptop question r${idx + 1} v${ver + 1} s${slot + 1}`);
        // Worst case for the legend: many wrong answers adds the professor's extra line.
        await hostSnapshot(host, { phase: 'reveal', roundIdx: idx, round: round(idx), questionId: null, lastQid: `hug-${idx}-${ver}-${slot}`, reveal: [{ slot, q: { ...pq, stim: q.stim, answer: q.answer, answerLabel: labelOf(q, q.answer), explain: q.explain }, perPlayer: [{ playerId: me.id, value: q.answer, correct: true, rank: 1, points: 25 }], wrong: 7 }] });
        await hugs(host, `laptop reveal r${idx + 1} v${ver + 1} s${slot + 1}`);
        if (!idx && !ver && !slot) await screenshot(host, 'laptop-reveal-busy');
      }
    }
  }
  const long = ROUNDS[3].slots[0][1];
  await hostSnapshot(host, { phase: 'reveal', roundIdx: 3, round: round(3), reveal: [{ slot: 0, q: { ...publicQuestion(long), answer: long.answer, answerLabel: labelOf(long, long.answer), explain: long.explain }, perPlayer: [{ playerId: me.id, value: long.answer, correct: true, rank: 1, points: 25 }], wrong: 0 }] });
  const burst = await host.locator('.burst').evaluate((el) => { const r = el.getBoundingClientRect(); const b = el.querySelector('b').getBoundingClientRect(); return { left: b.left-r.left, right: r.right-b.right, top: b.top-r.top, bottom:r.bottom-b.bottom }; });
  assert.ok(Object.values(burst).every((v) => v >= 24), 'answer text overlaps burst tips: ' + JSON.stringify(burst));
  await screenshot(host, 'laptop-long-answer');
  records.push({ label: 'intro padding and long reveal answer fit', guide, burst });
  assert.deepEqual(errors, []);
  console.log('UI REGRESSIONS OK:', records.length, 'checks; zero page errors');
}
main().catch((err) => { errors.push(err.message); console.error(err); process.exitCode = 1; }).finally(async () => {
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'ui-results.json'), JSON.stringify({ fixtureMode: true, records, errors }, null, 2));
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});
