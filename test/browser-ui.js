// Real browser play-through. Uses a disposable database, never the running classroom session.
const { chromium } = require('@playwright/test');
const { io } = require('socket.io-client');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { ROUNDS, questionFor } = require('../server/bank');
const PORT = Number(process.env.BROWSER_TEST_PORT || 3998);
const URL = `http://127.0.0.1:${PORT}`;
const OUT = path.join(__dirname, '..', 'anti-slop', 'evidence-003');
const data = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'arena-browser-'));
const sockets = [];
const checks = [];
const errors = [];
let server, browser, view, link;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const emit = (s, ev, msg) => new Promise((resolve, reject) => s.timeout(5000).emit(ev, msg, (err, reply) => err ? reject(err) : resolve(reply)));
async function until(pred, label, timeout = 20000) {
  const start = Date.now();
  while (!(await pred())) { if (Date.now() - start > timeout) throw new Error('Timeout: ' + label); await wait(25); }
}
const check = (label, details = {}) => { checks.push({ label, ...details }); console.log('PASS', label); };
async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
}
async function fit(page, label) {
  await page.waitForFunction(() => [...document.images].every((img) => !img.getBoundingClientRect().width || (img.complete && img.naturalWidth > 0)));
  const geometry = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth, images: [...document.images].filter((x) => x.getBoundingClientRect().width && (!x.complete || !x.naturalWidth)).map((x) => x.src) }));
  assert.equal(geometry.width, geometry.viewport, label + ' horizontal overflow');
  assert.deepEqual(geometry.images, [], label + ' broken images');
  check(label, geometry);
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  server = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: data, HOST_IP: '127.0.0.1', TIME_SCALE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Server startup timed out')), 15000);
    server.on('error', reject);
    server.stderr.on('data', (chunk) => { if (!chunk.toString().includes('ExperimentalWarning') && !chunk.toString().includes('trace-warnings')) console.error(chunk.toString()); });
    server.stdout.on('data', (chunk) => { if (chunk.toString().includes('siap')) { clearTimeout(t); resolve(); } });
  });
  const observer = io(URL, { auth: { role: 'host' }, transports: ['websocket'] });
  sockets.push(observer);
  observer.on('session.snapshot', (v) => { view = v; });
  observer.on('operator.link', (v) => { link = v; });
  await until(() => view && link, 'lobby snapshot and operator pairing');
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const operator = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const ctx of [desktop, mobile, operator]) ctx.on('page', (page) => {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(r.status() + ' ' + r.url()); });
  });
  const host = await desktop.newPage();
  const phone = await mobile.newPage();
  const remote = await operator.newPage();
  await host.goto(URL + '/host');
  await host.locator('[data-cmd="group"]').first().waitFor();
  await shot(host, 'laptop-empty-lobby');
  assert.equal(await host.locator('.seat.empty .ring').count(), 8);
  assert.equal(await host.locator('#tbToggle').evaluate((el) => getComputedStyle(el).opacity), '1');
  for (const n of [1, 2, 3]) {
    await host.locator(`[data-target="${n}"]`).click();
    await until(() => view.group === n, 'laptop set ' + n);
    await until(async () => (await host.locator(`[data-target="${n}"]`).getAttribute('aria-pressed')) === 'true', 'laptop selected state ' + n);
  }
  check('laptop selects all three sets');
  await remote.goto(link.url);
  await remote.locator('[data-cmd="group"]').first().waitFor();
  await host.keyboard.press('Tab');
  await host.locator('[data-target="1"]').focus();
  const focusStyle = await host.locator('[data-target="1"]').evaluate((el) => ({ width: getComputedStyle(el).outlineWidth, style: getComputedStyle(el).outlineStyle }));
  assert.deepEqual(focusStyle, { width: '4px', style: 'solid' });
  check('set controls have a visible 4px keyboard focus ring');
  for (const n of [3, 1, 2]) {
    await remote.locator(`[data-target="${n}"]`).click();
    await until(() => view.group === n, 'remote set ' + n);
    await until(async () => (await host.locator(`[data-target="${n}"]`).getAttribute('aria-pressed')) === 'true', 'host mirrors remote set');
  }
  check('paired remote selects all three sets; laptop mirrors selection');
  await fit(remote, 'operator lobby 390');
  await shot(remote, 'operator-lobby');
  const errorsBeforeJoin = await mobile.newPage();
  await errorsBeforeJoin.goto(URL + '/join');
  await errorsBeforeJoin.locator('#nick').waitFor();
  await errorsBeforeJoin.locator('#joinForm button').click();
  await errorsBeforeJoin.locator('#joinError').filter({ hasText: 'Isi nama dulu' }).waitFor();
  await errorsBeforeJoin.close();
  check('empty name has a recoverable inline error');
  await phone.goto(URL + '/join');
  await phone.locator('#nick').waitFor();
  await shot(phone, 'phone-join');
  await phone.locator('#nick').fill('Sakti');
  await phone.locator('#joinForm button').click();
  await phone.locator('.wait').waitFor();
  for (const width of [320, 390, 768]) {
    await phone.setViewportSize({ width, height: 844 });
    await fit(phone, 'phone lobby ' + width);
  }
  await phone.setViewportSize({ width: 390, height: 844 });
  await shot(phone, 'phone-lobby');
  const jump = phone.locator('.wait [data-jump]');
  await jump.focus();
  await phone.keyboard.press('Enter');
  await until(async () => (await jump.getAttribute('class')).includes('jump'), 'keyboard critter jump');
  check('phone critter jumps with Enter');
  const names = ['Nadia', 'Dimas', 'Sari', 'Bayu', 'Lala', 'Tio', 'Wulan'];
  for (const [i, name] of names.entries()) {
    const s = io(URL, { transports: ['websocket'] });
    sockets.push(s);
    const joined = await emit(s, 'player.join', { roomCode: view.roomCode, nickname: name });
    assert.ok(joined.ok);
    s.on('question.open', (q) => {
      const m = /^(\w+)-(\d)/.exec(q.questionId);
      const r = ROUNDS.find((x) => x.id === m[1]);
      const key = questionFor(r, Number(m[2]) - 1, view.group).answer;
      const value = i % 3 === 1 && q.kind !== 'bits' ? q.options.find((o) => o.id !== key).id : key;
      setTimeout(() => s.emit('answer.submit', { questionId: q.questionId, submissionId: name + q.questionId, value }), 60 + i * 25);
    });
  }
  await until(() => view.players.length === 8, 'eight players');
  const visitorContext = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true });
  const visitor = await visitorContext.newPage();
  await visitor.goto(URL + '/join');
  assert.equal(await visitor.locator('#roomCode').count(), 0, 'join form asks only for a name');
  await visitor.locator('#nick').fill('PemainBaru');
  await visitor.locator('#joinForm button').click();
  await visitor.locator('#joinError').filter({ hasText: 'Kedelapan kursi' }).waitFor();
  await fit(visitor, 'full-room error 320');
  await shot(visitor, 'phone-room-full');
  await visitorContext.close();
  check('name-only join; full-room error explains recovery');
  const screen = await desktop.newPage();
  await screen.goto(URL + '/screen');
  await screen.locator('.lobby-title').waitFor();
  assert.equal(await screen.locator('[data-cmd]').count(), 0);
  await screen.close();
  check('read-only screen exposes no host commands');
  await wait(800);
  await shot(host, 'laptop-full-lobby');
  const hostJump = host.locator('.seat [data-jump]').first();
  await hostJump.focus();
  await host.keyboard.press('Space');
  assert.equal(view.phase, 'lobby', 'jump Space must not trigger host pause');
  check('laptop critter Space does not trigger host shortcut');
  await host.locator('[data-cmd="start"]').click();
  await host.locator('#screen').click({ position: { x: 10, y: 400 } });
  for (let round = 0; round < 5; round++) {
    await until(() => view.phase === 'demo' && view.roundIdx === round, 'demo ' + round);
    await phone.locator('body[data-screen="demo"]').waitFor();
    if (round === 0) { await shot(host, 'laptop-intro'); await shot(phone, 'phone-practice'); }
    if (round === 0) {
      await remote.locator('[data-cmd="pause"]').click();
      await until(() => view.pauseRequested, 'remote requests pause');
    }
    await host.locator('#screen [data-cmd="skip"]').click();
    if (round === 0) {
      await until(() => view.phase === 'paused', 'pause at phase boundary');
      await phone.locator('body[data-screen="paused"]').waitFor();
      await shot(phone, 'phone-paused');
      await shot(host, 'laptop-paused');
      await remote.locator('[data-cmd="resume"]').click();
      check('remote pause and resume update laptop and phone');
    }
    for (let slot = 0; slot < view.perRound; slot++) {
      await until(() => view.phase === 'question' && view.roundIdx === round && view.slot === slot, 'question ' + round + '-' + slot);
      const qid = view.questionId;
      const q = questionFor(ROUNDS[round], slot, view.group);
      await phone.locator(`body[data-question="${qid}"]`).waitFor();
      await phone.locator('.qprompt').waitFor();
      if (slot === 0) {
        await fit(phone, 'phone question round ' + (round + 1));
        await shot(host, 'laptop-question-' + (round + 1));
        await shot(phone, 'phone-question-' + (round + 1));
      }
      if (q.kind === 'bits') {
        for (let i = 0; i < q.answer.length; i++) if (q.answer[i] === '1') await phone.locator(`[data-act="q-bit"][data-i="${i}"]`).click();
        await phone.locator('[data-act="q-send"]').click();
      } else await phone.locator(`[data-act="q-opt"][data-id="${q.answer}"]`).click();
      await phone.locator('.locked').waitFor();
      for (const control of await phone.locator('button:disabled').all()) assert.equal(await control.evaluate((el) => getComputedStyle(el).cursor), 'not-allowed');
      if (round === 0 && slot === 0) await shot(phone, 'phone-locked');
      await until(() => view.questionId !== qid, 'question closed');
    }
    await until(() => view.phase === 'reveal' && view.roundIdx === round, 'round reveal');
    await phone.locator('body[data-screen="reveal"]').waitFor();
    if (round === 0) { await shot(host, 'laptop-reveal'); await shot(phone, 'phone-summary'); await fit(phone, 'phone round summary'); }
    await host.locator('#tbToggle').click();
    await host.locator('#tbButtons [data-cmd="skip"]').click();
    await until(() => view.phase === 'standings', 'standings');
    if (round === 0) { await wait(1300); await shot(host, 'laptop-standings'); await shot(phone, 'phone-standings'); }
    await host.locator('#screen [data-cmd="skip"]').click();
    if (round < 4) await host.locator('#tbToggle').click();
  }
  await until(() => view.phase === 'podium', 'final podium');
  await phone.locator('.final').waitFor();
  await wait(1700);
  await shot(host, 'laptop-podium');
  await shot(phone, 'phone-final');
  await fit(phone, 'phone final 390');
  for (const width of [320, 768]) { await phone.setViewportSize({ width, height: 844 }); await fit(phone, 'phone final ' + width); }
  for (const [width, height] of [[1024, 768], [1920, 1080]]) { await host.setViewportSize({ width, height }); await fit(host, 'laptop final ' + width); }
  await phone.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await phone.locator('.flanes li').first().evaluate((el) => getComputedStyle(el).animationName), 'none');
  check('reduced-motion final lanes stop animating');
  assert.equal(view.players.length, 8);
  assert.equal(view.podium.ranked.length, 8);
  check('five rounds and all 20 questions played through UI with seven Socket.IO test players');
  assert.deepEqual(errors, []);
  check('no browser page errors or failed application assets');
}
main().then(() => { fs.writeFileSync(path.join(OUT, 'browser-results.json'), JSON.stringify({ checks, errors }, null, 2)); }).catch((err) => {
  console.error(err);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'browser-results.json'), JSON.stringify({ checks, errors, failure: err.message }, null, 2));
  process.exitCode = 1;
}).finally(async () => {
  sockets.forEach((s) => s.close());
  await browser?.close();
  if (server && server.exitCode === null) await new Promise((resolve) => { server.once('exit', resolve); server.kill(); });
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
