const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', name), 'utf8');

function client(file, pathname) {
  const nodes = new Map();
  const events = {};
  const handlers = {};
  const commands = [];
  const node = () => ({ innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, setAttribute() {}, append() {}, firstChild: { innerHTML: '' }, lastChild: { innerHTML: '' }, addEventListener() {} });
  const get = (s) => { if (!nodes.has(s)) nodes.set(s, node()); return nodes.get(s); };
  const socket = { on: (ev, cb) => { events[ev] = cb; }, emit: (ev, msg, ack) => { commands.push({ ev, msg }); ack?.({ ok: true }); } };
  const SA = { esc: String, PLAYER: {}, POWER: {}, connect: () => socket, bunting: () => '', setHtml: (el, html) => { if (el) el.innerHTML = html; } };
  const document = { querySelector: get, querySelectorAll: () => [], createElement: node, addEventListener: (ev, cb) => { handlers[ev] = cb; }, body: { dataset: {} } };
  const context = { URLSearchParams, SA, document, location: { pathname, hash: '' }, localStorage: { getItem: () => null }, history: {}, navigator: {}, innerWidth: 1440, innerHeight: 810, addEventListener() {}, clearTimeout() {}, setTimeout() {}, clearInterval() {}, confirm: () => true, console };
  vm.runInNewContext(source(file), context);
  events.connect?.();
  return { nodes, events, handlers, commands };
}
const lobby = { phase: 'lobby', heatId: 'test', revision: 1, roundIdx: -1, group: 2, rounds: [], players: [], qrSvg: '', joinUrl: 'http://localhost:3000/join', roomCode: 'TEST' };

test('laptop lobby renders set controls with selected state and no power-up cards', () => {
  const c = client('js/host.js', '/host');
  c.events['session.snapshot'](lobby);
  const html = c.nodes.get('#screen').innerHTML;
  for (const n of [1, 2, 3]) assert.match(html, new RegExp(`data-target="${n}"`));
  assert.match(html, /aria-pressed="true"[^>]*>Set 2/);
  assert.doesNotMatch(html, /lobby-powers|power-up/i);
  const t = { dataset: { cmd: 'group', target: '3' } };
  c.handlers.click({ target: { closest: (s) => s.includes('data-cmd') ? t : null } });
  assert.equal(c.commands.at(-1).msg.target, 3);
  assert.equal(c.commands.at(-1).msg.action, 'group');
});

test('lobby QR and URL refresh when Wi-Fi changes without a game-state change', () => {
  for (const pathname of ['/host', '/screen']) {
    const c = client('js/host.js', pathname);
    c.events['session.snapshot']({ ...lobby, joinUrl: 'http://10.4.73.62:3000/join', qrSvg: '<svg id="old-qr"></svg>' });
    c.events['session.snapshot']({ ...lobby, joinUrl: 'http://10.85.216.47:3000/join', qrSvg: '<svg id="new-qr"></svg>' });
    const html = c.nodes.get('#screen').innerHTML;
    assert.match(html, /10\.85\.216\.47:3000\/join/);
    assert.match(html, /id="new-qr"/);
    assert.doesNotMatch(html, /10\.4\.73\.62|old-qr/);
  }
});

test('loopback root uses the laptop controls, not the read-only screen role', () => {
  const c = client('js/host.js', '/');
  c.events['session.snapshot'](lobby);
  assert.match(c.nodes.get('#screen').innerHTML, /data-cmd="group"/);
});

test('read-only projector identifies the set without exposing host controls', () => {
  const c = client('js/host.js', '/screen');
  c.events['session.snapshot'](lobby);
  assert.match(c.nodes.get('#screen').innerHTML, /Set 2/);
  assert.doesNotMatch(c.nodes.get('#screen').innerHTML, /data-cmd=/);
});

test('operator lobby renders and sends all three set choices', () => {
  const c = client('js/remote.js', '/remote');
  c.events['session.snapshot'](lobby);
  const html = c.nodes.get('#app').innerHTML;
  for (const n of [1, 2, 3]) assert.match(html, new RegExp(`data-target="${n}"`));
  const t = { dataset: { cmd: 'group', target: '1' } };
  c.handlers.click({ target: { closest: () => t } });
  assert.equal(c.commands.at(-1).msg.target, 1);
  assert.equal(c.commands.at(-1).msg.action, 'group');
});

test('shared critter jump is a named native button, decorative art stays noninteractive', () => {
  const context = { window: {}, document: { body: { insertAdjacentHTML() {} } }, Image: class {} };
  vm.runInNewContext(source('js/common.js'), context);
  assert.equal(typeof context.window.SA.critterButton, 'function');
  assert.match(context.window.SA.critterButton('A', 'happy'), /^<button[^>]*type="button"[^>]*data-jump/);
  assert.match(context.window.SA.critterButton('A', 'happy'), /aria-label="Lompat, karakter kursi A"/);
  assert.doesNotMatch(context.window.SA.critterHtml('A', 'idle'), /data-jump|<button/);
});
