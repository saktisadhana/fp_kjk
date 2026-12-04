// Disposable LAN smoke test: never joins or resets the classroom session already on port 3000.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { lanAddress } = require('../server/network');
const root = path.join(__dirname, '..');
const scratch = process.env.TMPDIR || path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'hermes', 'cache', 'scratch');
fs.mkdirSync(scratch, { recursive: true });
const data = fs.mkdtempSync(path.join(scratch, 'arena-lan-'));
const sockets = [];
let child;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(pred, label) {
  const start = Date.now();
  while (!pred()) { if (Date.now() - start > 8000) throw new Error('Timeout: ' + label); await wait(20); }
}
const emit = (socket, event, payload) => new Promise((resolve, reject) => socket.timeout(3000).emit(event, payload, (err, reply) => err ? reject(err) : resolve(reply)));
async function connect(url, auth = {}, transports = ['websocket']) {
  const socket = io(url, { auth, transports, reconnection: false });
  sockets.push(socket);
  const client = { socket, view: null };
  socket.on('session.snapshot', (view) => { client.view = view; });
  await until(() => socket.connected && client.view, 'Socket.IO ' + transports.join(','));
  return client;
}
async function main() {
  const ip = lanAddress();
  assert.notEqual(ip, '127.0.0.1', 'No physical LAN found. Connect Wi-Fi/hotspot, or set HOST_IP to its IPv4 address.');
  const port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject); probe.listen(0, '0.0.0.0', () => { const p = probe.address().port; probe.close(() => resolve(p)); });
  });
  const url = `http://${ip}:${port}`;
  child = spawn(process.execPath, ['server/index.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST_IP: ip, DATA_DIR: data }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Startup timeout: ' + output)), 10000);
    child.once('error', (e) => { clearTimeout(t); reject(e); });
    child.once('exit', (code) => { clearTimeout(t); reject(new Error('Server exited ' + code + ': ' + output)); });
    child.stderr.on('data', (d) => { output += d; });
    child.stdout.on('data', (d) => { output += d; if (output.includes('siap')) { clearTimeout(t); resolve(); } });
  });
  for (const route of ['/join', '/screen', '/remote', '/socket.io/socket.io.min.js', '/css/arena.css']) {
    const response = await fetch(url + route, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, route);
    await response.arrayBuffer();
  }
  console.log('PASS LAN HTTP and client assets:', url);
  const hostRedirect = await fetch(url + '/host', { redirect: 'manual', signal: AbortSignal.timeout(5000) });
  assert.equal(hostRedirect.status, 302); assert.equal(hostRedirect.headers.get('location'), '/screen');
  const screen = await connect(url, { role: 'host' });
  assert.equal(screen.view.joinUrl, url + '/join');
  assert.ok(screen.view.qrSvg.startsWith('<svg'));
  await assert.rejects(emit(screen.socket, 'host.command', { action: 'start', expectedRevision: screen.view.revision }));
  console.log('PASS LAN QR URL matches physical interface; LAN visitor cannot issue laptop commands');
  const polling = await connect(url, { role: 'screen' }, ['polling']);
  assert.equal(polling.socket.io.engine.transport.name, 'polling'); polling.socket.close();
  console.log('PASS Socket.IO polling fallback over LAN');
  const host = await connect(`http://127.0.0.1:${port}`, { role: 'host' });
  const player = await connect(url);
  const joined = await emit(player.socket, 'player.join', { roomCode: host.view.roomCode, nickname: 'LAN test' });
  assert.ok(joined.ok);
  await until(() => host.view.players.length === 1, 'laptop sees LAN player');
  player.socket.disconnect();
  const resumed = await connect(url);
  const rejoined = await emit(resumed.socket, 'player.join', { roomCode: host.view.roomCode, resumeToken: joined.token });
  assert.ok(rejoined.ok); assert.equal(rejoined.playerId, joined.playerId); assert.equal(rejoined.seat, joined.seat);
  const chosen = await emit(host.socket, 'host.command', { commandId: 'lan-set', expectedRevision: host.view.revision, action: 'group', target: 3 });
  assert.ok(chosen.ok);
  await until(() => resumed.view.group === 3, 'set sync to LAN phone');
  console.log('PASS LAN WebSocket join, laptop player sync, same-seat reconnect and set sync');
  console.log('CONNECTION OK. This tests the laptop via its LAN IP, not a second physical phone or router client-isolation policy.');
}
main().catch((err) => { console.error('CONNECTION FAILED:', err.message); process.exitCode = 1; }).finally(async () => {
  sockets.forEach((s) => s.close());
  if (child && child.exitCode === null && child.signalCode === null) await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
