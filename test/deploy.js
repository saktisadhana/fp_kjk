// Deploy-mode checks: operator key, proxy headers, Origin, PUBLIC_URL, BASE_PATH, pairing window, seats.
// Every case starts its own server on a free port with a scratch DATA_DIR.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const root = path.join(__dirname, '..');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let sockets = [], child = null, data = null;

async function until(pred, label, ms = 8000) {
  const start = Date.now();
  while (!pred()) { if (Date.now() - start > ms) throw new Error('Timeout: ' + label); await wait(20); }
}
const freePort = () => new Promise((resolve, reject) => {
  const p = net.createServer(); p.on('error', reject);
  p.listen(0, '127.0.0.1', () => { const port = p.address().port; p.close(() => resolve(port)); });
});
const emit = (s, ev, msg, ms = 1500) => new Promise((resolve, reject) => s.timeout(ms).emit(ev, msg, (err, r) => err ? reject(err) : resolve(r)));

function spawnServer(env) {
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-deploy-'));
  child = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, HOST_IP: '127.0.0.1', DATA_DIR: data, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  return child;
}
async function start(env = {}) {
  const port = await freePort();
  const c = spawnServer({ PORT: String(port), ...env });
  let out = '';
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Startup timeout: ' + out)), 10000);
    c.once('exit', (code) => { clearTimeout(t); reject(new Error('Server exited ' + code + ': ' + out)); });
    c.stderr.on('data', (d) => { out += d; });
    c.stdout.on('data', (d) => { out += d; if (out.includes('siap')) { clearTimeout(t); resolve(); } });
  });
  return { port, url: `http://127.0.0.1:${port}` };
}
async function stop() {
  sockets.forEach((s) => s.close()); sockets = [];
  if (child && child.exitCode === null && child.signalCode === null) await new Promise((r) => { child.once('exit', r); child.kill(); });
  if (data) fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  child = null; data = null;
}
async function connect(url, auth = {}, opts = {}) {
  const socket = io(url, { auth, reconnection: false, transports: ['polling'], ...opts });
  sockets.push(socket);
  const c = { socket, view: null, denied: false, link: null, token: null, error: null };
  socket.on('session.snapshot', (v) => { c.view = v; });
  socket.on('operator.denied', () => { c.denied = true; });
  socket.on('operator.link', (l) => { c.link = l; });
  socket.on('operator.token', ({ token }) => { c.token = token; });
  socket.on('connect_error', (e) => { c.error = e; });
  return c;
}
const ready = (c, label) => until(() => c.view || c.error, label).then(() => { if (c.error) throw c.error; });
const isHost = (c) => emit(c.socket, 'host.command', { commandId: 'c' + Math.random(), expectedRevision: c.view.revision, action: 'group', target: 2 }).then((r) => r.ok === true, () => false);

const cases = {
  async 'token: no key -> screen + operator.denied'() {
    const { url } = await start({ OPERATOR_TOKEN: 'k' });
    const c = await connect(url, { role: 'host' });
    await ready(c, 'snapshot');
    await until(() => c.denied, 'operator.denied');
    assert.equal(await isHost(c), false);
  },
  async 'token: right key -> host'() {
    const { url } = await start({ OPERATOR_TOKEN: 'k' });
    const c = await connect(url, { role: 'host', key: 'k' });
    await ready(c, 'snapshot');
    assert.equal(await isHost(c), true);
    assert.equal(c.denied, false);
  },
  async 'token: multibyte key does not crash'() {
    const { url } = await start({ OPERATOR_TOKEN: 'k' });
    const bad = await connect(url, { role: 'host', key: 'é' });
    await ready(bad, 'bad key snapshot');
    const good = await connect(url, { role: 'host', key: 'k' });
    await ready(good, 'second connect');
    assert.equal(await isHost(good), true);
  },
  async 'proxy header strips loopback'() {
    const { url } = await start();
    const c = await connect(url, { role: 'host' }, { extraHeaders: { 'x-forwarded-for': '1.2.3.4' } });
    await ready(c, 'snapshot');
    assert.equal(await isHost(c), false);
  },
  async 'origin mismatch rejected'() {
    const { url } = await start();
    const c = await connect(url, { role: 'screen' }, { extraHeaders: { origin: 'http://evil.test' } });
    await until(() => c.error || c.view, 'connect result');
    assert.ok(c.error, 'expected connect_error');
  },
  async 'origin match allowed'() {
    const { url } = await start();
    const c = await connect(url, { role: 'screen' }, { extraHeaders: { origin: url } });
    await ready(c, 'snapshot');
  },
  async 'PUBLIC_URL drives joinUrl'() {
    const { url } = await start({ PUBLIC_URL: 'https://arena.test', BASE_PATH: '/arena' });
    const c = await connect(url, { role: 'screen' }, { path: '/arena/socket.io' });
    await ready(c, 'snapshot');
    assert.equal(c.view.joinUrl, 'https://arena.test/arena/join');
  },
  async 'BASE_PATH routing'() {
    const { url } = await start({ BASE_PATH: '/arena' });
    const get = (p) => fetch(url + p, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const join = await get('/arena/join');
    assert.equal(join.status, 200);
    assert.match(await join.text(), /<base href="\/arena\/">/);
    assert.equal((await get('/join')).status, 404);
    const bare = await get('/arena');
    assert.equal(bare.status, 302); assert.equal(bare.headers.get('location'), '/arena/');
    const health = await get('/arena/healthz');
    assert.equal(health.status, 200); assert.equal(await health.text(), 'ok');
    assert.equal((await get('/arena/css/arena.css')).status, 200);
    assert.equal((await get('/arena/socket.io/socket.io.min.js')).status, 200);
    const c = await connect(url, { role: 'screen' }, { path: '/arena/socket.io' });
    await ready(c, 'socket under base');
  },
  async 'TRUST_PROXY without token exits 1'() {
    const c = spawnServer({ PORT: String(await freePort()), TRUST_PROXY: '1', PUBLIC_URL: 'https://x.test' });
    const code = await Promise.race([new Promise((r) => c.once('exit', r)), wait(3000).then(() => 'still running')]);
    assert.equal(code, 1);
  },
  async 'pairing closed by default'() {
    const { url } = await start({ OPERATOR_TOKEN: 'k' });
    const r = await connect(url, { role: 'remote', pair: 'anything' });
    await until(() => r.denied, 'operator.denied for remote');
  },
  async 'pairing open -> single use'() {
    const { url } = await start({ OPERATOR_TOKEN: 'k', PUBLIC_URL: 'https://arena.test' });
    const op = await connect(url, { role: 'host', key: 'k' });
    await ready(op, 'operator');
    op.socket.emit('operator.pairing', { open: true });
    await until(() => op.link?.url, 'pairing link');
    assert.match(op.link.url, /^https:\/\/arena\.test\/remote#k=/);
    const k = new URLSearchParams(op.link.url.split('#')[1]).get('k');
    const first = await connect(url, { role: 'remote', pair: k });
    await until(() => first.token, 'operator.token');
    const second = await connect(url, { role: 'remote', pair: k });
    await until(() => second.denied, 'second remote denied');
  },
};

async function main() {
  const only = process.argv[2];
  let failed = 0;
  for (const [name, fn] of Object.entries(cases)) {
    if (only && !name.includes(only)) continue;
    try { await fn(); console.log('ok  ', name); }
    catch (e) { failed++; console.log('FAIL', name, '-', e.message); }
    finally { await stop(); }
  }
  if (failed) { console.log(`${failed} failed`); process.exitCode = 1; } else console.log('DEPLOY OK');
}
main();
