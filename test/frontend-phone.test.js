const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../public/js/join.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../public/css/join.css'), 'utf8');

// A small DOM adapter lets the actual phone script render and receive socket/input events.
function phone() {
  const handlers = {}, events = {}, emitted = [], nodes = new Map(), scrolls = [];
  let document;
  function element(attrs = {}, html = '') {
    const classes = new Set((attrs.class || '').split(' '));
    const el = {
      id: attrs.id || '', dataset: {}, value: attrs.value || '', disabled: 'disabled' in attrs,
      isConnected: true, innerHTML: html, selectionStart: 0, selectionEnd: 0,
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
      getAttribute: (k) => attrs[k] ?? null,
      setAttribute(k, value) { attrs[k] = value; },
      querySelector() { return null; },
      focus() { document.activeElement = el; },
      setSelectionRange(a, b) { el.selectionStart = a; el.selectionEnd = b; },
      closest(selector) { return selector === '[data-jump]' ? ('jump' in el.dataset ? el : null) : selector === '[data-act]' ? (el.dataset.act ? el : null) : null; },
    };
    for (const [k, v] of Object.entries(attrs)) if (k.startsWith('data-')) el.dataset[k.slice(5)] = v;
    return el;
  }
  const app = element({ id: 'app' });
  let html = '', children = [];
  Object.defineProperty(app, 'innerHTML', { get: () => html, set(value) {
    html = value;
    for (const child of children) { child.isConnected = false; if (child.id) nodes.delete(child.id); }
    children = [];
    for (const match of value.matchAll(/<(button|input|form)\b([^>]*)>/g)) {
      const attrs = {};
      for (const a of match[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] ?? '';
      const child = element(attrs); children.push(child); if (child.id) nodes.set(child.id, child);
    }
  }});
  for (const id of ['top', 'me', 'overlay']) nodes.set(id, element({ id }));
  nodes.set('app', app);
  document = { body: { dataset: {} }, activeElement: null,
    querySelector: (s) => s.startsWith('#') ? nodes.get(s.slice(1)) || null : null,
    querySelectorAll: (s) => s.includes('data-act') ? children.filter((el) => { const match = /data-act="([^"]+)"/.exec(s); return match ? el.dataset.act === match[1] : el.dataset.act; }) : [],
    getElementById: (id) => nodes.get(id) || null,
    addEventListener: (name, fn) => events[name] = fn,
  };
  const socket = { on: (name, fn) => handlers[name] = fn, timeout() { return socket; }, emit: (...args) => emitted.push(args) };
  const store = new Map();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  vm.runInNewContext(source, {
    document, window: { scrollTo: (options) => scrolls.push(options), matchMedia: () => ({ matches: false }) }, location: { search: '?r=ABCD' }, URLSearchParams, console,
    localStorage: { getItem: (k) => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    navigator: {}, setInterval() {}, setTimeout() {}, clearTimeout() {},
    Graphs: { sample: () => '<svg></svg>', dm: () => '<svg></svg>' },
    SA: { connect: () => socket, esc, PLAYER: { A: '#6c9bff' },
      critterHtml: (seat, mood, cls = '') => `<span class="critter ${cls}"><img src="/img/critter-${seat}-${mood}.svg" alt=""></span>`,
      prof: (pose) => `/img/prof-${pose}.svg`,
      critterButton: (seat, mood, cls = '') => `<button type="button" class="critter ${cls}" data-jump aria-label="Lompat, karakter kursi ${seat}"><img alt=""></button>`,
      setHtml: (el, value) => { if (el) el.innerHTML = value; },
      CHECK: '<svg class="stamp check"></svg>', CROSS: '<svg class="stamp cross"></svg>', LOCK: '<svg class="lock"></svg>',
      timer() {}, countdownText() {}, countUp() {}, now: () => 0,
    },
  });
  handlers.connect();
  let revision = 0;
  return { document, emitted, events, app, scrolls, children: () => children,
    snapshot(data = {}) { handlers['session.snapshot']({ heatId: 'heat', revision: ++revision, roomCode: 'ABCD', group: 1, phase: 'lobby', hostOnline: true, seatsTaken: ['A'], roundIdx: 0, slot: 0, me: { id: 'me', seat: 'A', nickname: 'Raka', score: 18 }, ...data }); },
    input(id, value) { const el = nodes.get(id); el.value = value; events.input({ target: el }); return el; },
  };
}

test('phone renders a plain lobby without removed gameplay systems', () => {
  assert.doesNotMatch(source, /SA\.POWER|myPower|\.powers|\.streak|\.tier|power\.use|powerBar|usePower/);
  assert.doesNotMatch(css, /\.tierpick|\.powers|\.pchip|\.pwhelp|\.streak/);
  const p = phone(); p.snapshot();
  assert.match(p.app.innerHTML, /Tunggu host mulai/);
});

const question = { kind: 'choice', prompt: 'Pilih laju sampling terendah yang aman.', stim: { type: 'sample' }, options: ['4', '8', '12', '16'].map((n) => ({ id: n, label: n + ' kS/s' })) };
const qstate = { phase: 'question', questionId: 'q2', question, deadline: 9000, opensAt: 0 };

test('join asks only for a name and keeps the draft across remote updates without stealing focus', () => {
  const p = phone(); p.snapshot({ me: null });
  assert.match(p.app.innerHTML, /class="join-cast"/);
  assert.equal((p.app.innerHTML.match(/\/img\/critter-/g) || []).length, 3);
  p.input('nick', 'Na');
  const nick = p.document.getElementById('nick'); nick.focus(); nick.setSelectionRange(1, 1);
  p.snapshot({ me: null, seatsTaken: ['A', 'B'] });
  assert.equal(p.document.getElementById('nick').value, 'Na');
  assert.equal(p.document.getElementById('roomCode'), null, 'no room code to type');
  assert.equal(p.document.activeElement.id, 'nick');
  assert.equal(p.document.activeElement.selectionStart, 1);
  p.events.submit({ preventDefault() {}, target: { id: 'joinForm' } });
  assert.match(p.app.innerHTML, /Bergabung…/);
  assert.equal(JSON.stringify(p.emitted.at(-1)[1]), JSON.stringify({ nickname: 'Na' }));
  p.emitted.at(-1)[2](null, { ok: false, status: 'full' });
  assert.equal(p.document.getElementById('nick').value, 'Na');
  p.document.activeElement = null;
  p.snapshot({ me: null });
  assert.equal(p.document.activeElement, null);
});

test('locked questions keep all choices, selected gold state and round-end reassurance', () => {
  const p = phone(); p.snapshot({ ...qstate, myAnswer: { value: '8' }, myLast: { questionId: 'q1', correct: true, rank: 1, points: 25 } });
  const choices = p.children().filter((el) => el.dataset.act === 'q-opt');
  assert.equal(choices.length, 4);
  assert.ok(choices.every((el) => el.disabled));
  assert.match(p.app.innerHTML, /class="opt wood pick"[^>]+data-id="8"/);
  assert.match(p.app.innerHTML, /Terkunci/);
  assert.match(p.app.innerHTML, /akhir ronde/);
  assert.doesNotMatch(p.app.innerHTML, /Soal sebelumnya|class="good"|Kuncinya/);
});

test('round reveal leads with a large stamp, plus score and own result before explanations', () => {
  const p = phone();
  const results = [true, false, false, false].map((correct) => ({ correct, rank: 2, value: '8', answerLabel: '8 kS/s', points: correct ? 18 : 0, explain: 'Penjelasan soal.' }));
  p.snapshot({ phase: 'reveal', round: { id: 'round1', hue: 'sample' }, myRound: { roundScore: 18, place: 3, results } });
  const h = p.app.innerHTML;
  assert.match(h, /class="round-summary[^\"]*"/);
  assert.match(h, /class="big-stamp[^\"]*"[^>]*><svg class="stamp check"/);
  assert.match(h, /class="round-score[^\"]*"[^>]*>\+<span data-count="18">18<\/span>/);
  assert.match(h, /1 dari 4 benar/);
  assert.match(h, /Peringkat 3/);
  assert.ok(h.indexOf('round-score') < h.indexOf('class="rows"'));
  p.snapshot({ phase: 'reveal', myRound: { roundScore: 0, place: 8, results: results.map((r) => ({ ...r, correct: false, points: 0 })) } });
  assert.match(p.app.innerHTML, /class="stamp cross"/);
  assert.match(p.app.innerHTML, />\+<span data-count="0">0<\/span>/);
});

test('bit tiles retain keyboard focus on the same control across snapshots', () => {
  const p = phone(); p.snapshot({ ...qstate, question: { kind: 'bits', width: 3, prompt: 'Tulis level 6 sebagai 3 bit.', stim: { type: 'enc' } } });
  const first = p.children().find((el) => el.dataset.act === 'q-bit' && el.dataset.i === '0'); first.focus();
  p.events.click({ target: first });
  assert.equal(p.document.activeElement.dataset.i, '0');
  assert.equal(p.document.activeElement.isConnected, true);
  assert.equal(p.document.activeElement.getAttribute('aria-pressed'), 'true');
});

test('bit presses keep the original DOM controls and timer alive', () => {
  const p = phone(); p.snapshot({ ...qstate, question: { kind: 'bits', width: 4, prompt: 'Tulis level 10 sebagai 4 bit.', stim: { type: 'enc' } } });
  const first = p.children().find((el) => el.dataset.act === 'q-bit' && el.dataset.i === '0');
  p.events.click({ target: first });
  assert.equal(first.isConnected, true, 'a bit press must not replace the whole phone screen');
  assert.equal(p.children().find((el) => el.dataset.act === 'q-bit' && el.dataset.i === '0'), first);
  assert.doesNotMatch(p.app.innerHTML, /class="sw"/, 'use simple bit tiles, not a toggle-switch illustration');
});

test('new screens reset old scroll, same-question updates leave scroll alone', () => {
  const p = phone(); p.snapshot(qstate);
  const before = p.scrolls.length;
  assert.ok(before > 0, 'new question must reset scroll');
  p.snapshot(qstate);
  assert.equal(p.scrolls.length, before, 'another player locking in must not move the screen');
  p.snapshot({ ...qstate, questionId: 'q3', slot: 1 });
  assert.equal(p.scrolls.length, before + 1);
  assert.equal(p.scrolls.at(-1).top, 0);
});

test('own critter uses one delegated jump handler and motion stays optional', () => {
  const p = phone(); p.snapshot();
  const critter = p.children().find((el) => 'jump' in el.dataset);
  p.events.click({ target: critter });
  assert.equal(critter.classList.contains('jump'), true);
  assert.match(css, /\.critter\.jump\s*\{/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /min-height:\s*44px/);
});
