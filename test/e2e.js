// Deterministic real-server protocol test. Bounded waits; cleanup also runs on failure.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { ROUNDS, PER_ROUND, questionFor, publicQuestion } = require('../server/bank');
const { STEP } = require('../server/scoring');

const scratch = process.env.TMPDIR || path.join(process.env.LOCALAPPDATA, 'hermes', 'cache', 'scratch');
fs.mkdirSync(scratch, { recursive: true });
const dataDir = fs.mkdtempSync(path.join(scratch, 'arena-e2e-'));
const sockets = new Set(), children = new Set();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...args) => console.log('·', ...args);
let url, port, commandSequence = 0;
async function until(predicate, label, ms = 10000) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) throw new Error('Timeout waiting for ' + label);
    await wait(10);
  }
}
function once(socket, event, ms = 5000) {
  return new Promise((resolve, reject) => {
    const done = (...args) => { clearTimeout(timer); resolve(args[0]); };
    const timer = setTimeout(() => { socket.off(event, done); reject(new Error('Timeout: ' + event)); }, ms);
    socket.once(event, done);
  });
}
function emit(socket, event, message, ms = 3000) {
  return new Promise((resolve, reject) => socket.timeout(ms).emit(event, message, (error, reply) => error ? reject(new Error('No ack: ' + event)) : resolve(reply)));
}
function connect(auth = {}) {
  const socket = io(url, { auth, transports: ['websocket'], autoConnect: false, reconnection: false });
  sockets.add(socket);
  const client = { socket, view: null, results: [], opens: [] };
  socket.on('session.snapshot', (view) => { client.view = view; });
  socket.on('question.result', (result) => client.results.push(result));
  socket.on('question.open', (question) => client.opens.push(question));
  socket.connect();
  return client;
}
async function ready(client) {
  await until(() => client.socket.connected && client.view, 'client snapshot');
  return client;
}
async function command(host, action, target) {
  const reply = await emit(host.socket, 'host.command', {
    commandId: 'cmd-' + ++commandSequence, expectedRevision: host.view.revision, action, target,
  });
  if (reply.ok && action === 'group' && typeof target === 'number') await until(() => host.view.group === target, 'selected set ' + target);
  return reply;
}
function noLegacyFields(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, nested] of Object.entries(value)) {
    assert.ok(!['tier', 'tiers', 'power', 'powers', 'myPower', 'streak', 'inventory'].includes(key), 'obsolete field leaked: ' + key);
    noLegacyFields(nested);
  }
}
function question(qid, group) {
  const match = /^(\w+)-(\d)(b\d+)?$/.exec(qid);
  return questionFor(ROUNDS.find((round) => round.id === match[1]), match[3] ? -1 : Number(match[2]) - 1, group);
}
function wrongFor(q) {
  return q.kind === 'bits' ? q.answer.replace(/^./, (bit) => bit === '1' ? '0' : '1') : q.options.find((option) => option.id !== q.answer).id;
}
async function startServer(scale = '0.1') {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: { ...process.env, PORT: String(port), TIME_SCALE: scale, DATA_DIR: dataDir, HOST_IP: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.add(child);
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Server readiness timeout: ' + output)), 10000);
    const exited = (code) => finish(new Error('Server exited ' + code + ': ' + output));
    const failed = (error) => finish(error);
    const finish = (error) => {
      clearTimeout(timer); child.off('exit', exited); child.off('error', failed);
      error ? reject(error) : resolve();
    };
    child.once('exit', exited); child.once('error', failed);
    child.stdout.on('data', (data) => { output += data; if (output.includes('Signal Arena siap.')) finish(); });
    child.stderr.on('data', (data) => { output += data; });
  });
  return child;
}
async function stopServer(child) {
  if (child.exitCode !== null || child.signalCode !== null) { children.delete(child); return; }
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('Server would not exit')); }, 5000);
    child.once('exit', () => { clearTimeout(timer); children.delete(child); resolve(); });
    child.kill('SIGKILL');
  });
}
async function cleanup() {
  for (const socket of sockets) socket.close();
  await Promise.all([...children].map(stopServer));
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

async function main() {
  port = await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => { const free = probe.address().port; probe.close(() => resolve(free)); });
  });
  url = `http://127.0.0.1:${port}`;
  let server = await startServer();
  let host = await ready(connect({ role: 'host' }));
  const screen = await ready(connect({ role: 'screen' }));
  assert.equal(host.view.phase, 'lobby');
  const bots = [];
  for (const name of ['Raka', 'Nadia', 'Dimas', 'Sari', 'Bayu', 'Lala', 'Tio', 'raka']) {
    const bot = connect();
    const joined = await emit(bot.socket, 'player.join', { roomCode: host.view.roomCode, nickname: name });
    assert.ok(joined.ok, name + ' joins');
    if (name === 'raka') assert.equal(joined.nickname, 'raka 2', 'a taken name gets a number instead of a refusal');
    Object.assign(bot, { name, token: joined.token, id: joined.playerId, seat: joined.seat });
    await until(() => bot.view?.me, name + ' joined snapshot');
    bots.push(bot);
  }
  assert.equal(bots.map((bot) => bot.seat).join(''), 'ABCDEFGH');
  const ninth = await ready(connect());
  assert.equal((await emit(ninth.socket, 'player.join', { roomCode: host.view.roomCode, nickname: 'Extra' })).status, 'full');
  assert.equal((await emit(ninth.socket, 'player.join', { nickname: 'Tanpa kode' })).status, 'full', 'no room code needed, only a free seat');
  ninth.socket.close();
  for (const group of [1, 2, 3]) assert.ok((await command(host, 'group', group)).ok);
  for (const invalid of [0, 4, 1.5, 'invalid', null, true, [2], '2']) {
    assert.equal((await command(host, 'group', invalid)).ok, false, 'invalid set rejected: ' + JSON.stringify(invalid));
    assert.equal(host.view.group, 3);
  }
  noLegacyFields(host.view);
  bots.forEach((bot) => noLegacyFields(bot.view));
  assert.ok((await command(host, 'start')).ok);
  await until(() => host.view.phase === 'countdown', 'countdown');
  assert.equal((await command(host, 'group', 1)).status, 'phase');
  assert.ok((await command(host, 'skip')).ok);
  log('8 seats; no room code; duplicate name numbered; full room refused; sets 1/2/3 selectable, invalid and mid-game changes refused');
  const expectedTotals = new Map(bots.map((bot) => [bot.id, 0]));
  let answeredQuestions = 0;
  for (let roundIdx = 0; roundIdx < ROUNDS.length; roundIdx++) {
    await until(() => host.view.phase === 'demo' && host.view.roundIdx === roundIdx, 'demo ' + roundIdx);
    if (roundIdx === 1) {
      const bot = bots[6], score = bot.view.me.score;
      bot.socket.close();
      const resumed = connect();
      const joined = await emit(resumed.socket, 'player.join', { resumeToken: bot.token });
      assert.ok(joined.ok); assert.equal(joined.seat, 'G'); assert.equal(joined.playerId, bot.id);
      await until(() => resumed.view?.me, 'resumed phone');
      assert.equal(resumed.view.me.score, score);
      Object.assign(resumed, { name: bot.name, token: bot.token, id: bot.id, seat: bot.seat });
      bots[6] = resumed;
      log('phone reconnect preserves seat G, identity and score');
    }
    assert.ok((await command(host, 'skip')).ok);
    for (let slot = 0; slot < PER_ROUND; slot++) {
      const qid = `${ROUNDS[roundIdx].id}-${slot + 1}`;
      await until(() => host.view.phase === 'question' && host.view.questionId === qid && screen.view.questionId === qid && bots.every((bot) => bot.view.questionId === qid), 'all views ' + qid);
      await until(() => host.opens.at(-1)?.questionId === qid && bots.every((bot) => bot.opens.at(-1)?.questionId === qid), 'open events ' + qid);
      const q = question(qid, 3);
      const visible = JSON.parse(JSON.stringify(publicQuestion(q)));
      // Shuffle order is stored once, identically for all devices.
      if (visible.options) visible.options = host.view.question.options;
      assert.deepEqual(host.view.question, visible);
      assert.deepEqual(screen.view.question, host.view.question);
      for (const bot of bots) {
        assert.deepEqual(bot.view.question, host.view.question, bot.name + ' same question');
        assert.deepEqual(bot.opens.at(-1), host.opens.at(-1), bot.name + ' same open event');
        noLegacyFields(bot.view); noLegacyFields(bot.opens.at(-1));
      }
      noLegacyFields(host.view);
      const pause = roundIdx === 3 && slot === 0;
      if (pause) assert.ok((await command(host, 'pause')).ok);
      const correctIds = [];
      for (let i = 0; i < bots.length; i++) {
        const bot = bots[i];
        if (roundIdx === 0 && i === 2) continue;
        const correct = i === 0 || (roundIdx + slot + i) % 3 !== 0;
        const submission = { questionId: qid, submissionId: bot.name + '-' + qid, value: correct ? q.answer : wrongFor(q) };
        if (i === 0) {
          assert.equal((await emit(bot.socket, 'answer.submit', { ...submission, value: '__invalid__' })).status, 'invalid');
          assert.equal((await emit(bot.socket, 'answer.submit', { ...submission, questionId: 'obsolete-9' })).status, 'stale');
        }
        assert.equal((await emit(bot.socket, 'answer.submit', submission)).status, 'accepted');
        if (correct) correctIds.push(bot.id);
        if (i === 1) {
          assert.equal((await emit(bot.socket, 'answer.submit', submission)).status, 'accepted');
          assert.equal((await emit(bot.socket, 'answer.submit', { ...submission, submissionId: 'changed' })).status, 'alreadyLocked');
        }
        await wait(12);
      }
      if (pause) {
        await until(() => host.view.phase === 'paused', 'boundary pause');
        assert.equal(host.view.resumeTo, 'open');
        const revision = host.view.revision;
        await wait(100);
        assert.equal(host.view.phase, 'paused'); assert.equal(host.view.revision, revision);
      }
      await until(() => bots.every((bot) => bot.results.some((result) => result.questionId === qid)), 'results ' + qid);
      for (const bot of bots) {
        const result = bot.results.find((row) => row.questionId === qid);
        const index = correctIds.indexOf(bot.id);
        const points = index < 0 ? 0 : Math.max(5, 25 - index * STEP);
        assert.equal(result.rank, index < 0 ? null : index + 1, bot.name + ' rank ' + qid);
        assert.equal(result.points, points, bot.name + ' points ' + qid);
        noLegacyFields(result);
        expectedTotals.set(bot.id, expectedTotals.get(bot.id) + points);
      }
      answeredQuestions++;
      if (pause) { assert.ok((await command(host, 'resume')).ok); log('pause waits for question boundary; resume continues'); }
    }
    await until(() => host.view.phase === 'reveal', 'reveal ' + roundIdx);
    assert.ok((await command(host, 'skip')).ok);
    await until(() => host.view.phase === 'standings', 'standings ' + roundIdx);
    assert.equal(host.view.standings.find((row) => row.id === bots[0].id).roundScore, 25 * PER_ROUND);
    for (const row of host.view.standings) assert.equal(row.total, expectedTotals.get(row.id));
    log('round ' + (roundIdx + 1) + `: ${PER_ROUND} shared questions; fastest correct = ${25 * PER_ROUND}; all 8 totals verified`);
    assert.ok((await command(host, 'skip')).ok);
  }
  assert.equal(answeredQuestions, 5 * PER_ROUND);
  await until(() => host.view.phase === 'podium' && bots.every((bot) => bot.view.final), 'podium');
  const podium = host.view.podium;
  assert.equal(podium.ranked[0].id, bots[0].id); assert.equal(podium.ranked[0].total, 25 * PER_ROUND * 5);
  for (const bot of bots) {
    const mine = podium.ranked.find((row) => row.id === bot.id);
    assert.equal(mine.total, expectedTotals.get(bot.id));
    assert.equal(bot.view.final.me.pos, mine.pos); assert.equal(bot.view.me.score, mine.total);
    noLegacyFields(bot.view);
  }
  log(`${5 * PER_ROUND} questions / 5 rounds / 8 phones: podium and every score match`);
  for (const socket of sockets) socket.close();
  await stopServer(server);
  server = await startServer('1');
  host = await ready(connect({ role: 'host' }));
  assert.equal(host.view.phase, 'podium'); assert.equal(host.view.group, 3);
  assert.deepEqual(host.view.podium, podium);
  log('SQLite restart restores selected set, complete podium and totals');
  const intruder = await ready(connect());
  await assert.rejects(emit(intruder.socket, 'host.command', { action: 'end', expectedRevision: host.view.revision }, 150), /No ack/);
  intruder.socket.close(); assert.equal(host.view.phase, 'podium');
  // Pairing is closed until an operator opens the "Remote HP" panel.
  const laptop = connect({ role: 'host' });
  let link = null;
  host.socket.on('operator.link', (l) => { if (l.url) link = l; });
  host.socket.emit('operator.pairing', { open: true });
  await until(() => link, 'pairing link');
  const pair = decodeURIComponent(new URL(link.url).hash.slice(3));
  const remote1 = connect({ role: 'remote', pair });
  const { token } = await once(remote1.socket, 'operator.token');
  await ready(remote1); remote1.socket.close();
  const replay = connect({ role: 'remote', pair });
  await once(replay.socket, 'operator.denied'); replay.socket.close();
  const remote = await ready(connect({ role: 'remote', token }));
  assert.ok((await command(remote, 'newHeat')).ok);
  await until(() => remote.view.phase === 'lobby', 'remote new heat');
  assert.equal(remote.view.group, 1, 'set automatically cycles 3 to 1');
  assert.ok((await command(remote, 'group', 2)).ok);
  await until(() => host.view.group === 2, 'remote set visible on laptop');
  const gone = once(remote.socket, 'disconnect');
  host.socket.emit('operator.revoke');
  assert.equal(await gone, 'io server disconnect');
  const revoked = connect({ role: 'remote', token });
  await once(revoked.socket, 'operator.denied'); revoked.socket.close(); laptop.socket.close();
  log('remote pairing single-use; token reconnect selects set 2; revoke disconnects and denies');
  const player = connect();
  const joined = await emit(player.socket, 'player.join', { roomCode: host.view.roomCode, nickname: 'Crash' });
  assert.ok(joined.ok);
  assert.ok((await command(host, 'start')).ok);
  await until(() => host.view.phase === 'countdown', 'crash countdown');
  assert.ok((await command(host, 'skip')).ok);
  await until(() => host.view.phase === 'demo', 'crash demo');
  assert.ok((await command(host, 'skip')).ok);
  await until(() => player.view?.phase === 'question', 'cut question');
  const cut = player.view.questionId;
  assert.equal((await emit(player.socket, 'answer.submit', { questionId: cut, submissionId: 'cut', value: question(cut, 2).answer })).status, 'accepted');
  for (const socket of sockets) socket.close();
  await stopServer(server);
  server = await startServer('0.1');
  host = await ready(connect({ role: 'host' }));
  assert.equal(host.view.phase, 'paused'); assert.equal(host.view.resumeTo, 'open'); assert.equal(host.view.group, 2);
  assert.equal(host.view.players[0].score, 0);
  const resumed = connect();
  const rejoined = await emit(resumed.socket, 'player.join', { resumeToken: joined.token });
  assert.ok(rejoined.ok); assert.equal(rejoined.playerId, joined.playerId);
  await until(() => resumed.view?.me, 'crash phone resumed');
  assert.ok((await command(host, 'resume')).ok);
  await until(() => resumed.view.phase === 'question', 'backup open');
  const backup = resumed.view.questionId;
  assert.equal(backup, cut + 'b1');
  assert.equal((await emit(resumed.socket, 'answer.submit', { questionId: cut, submissionId: 'cut', value: question(cut, 2).answer })).status, 'accepted', 'old retry idempotent, not scored');
  assert.equal((await emit(resumed.socket, 'answer.submit', { questionId: backup, submissionId: 'backup', value: question(backup, 2).answer })).status, 'accepted');
  await until(() => resumed.view.myLast?.questionId === backup, 'backup scored');
  assert.equal(resumed.view.myLast.points, 25); assert.equal(resumed.view.me.score, 25);
  noLegacyFields(resumed.view);
  log('crash voids interrupted answer; same set and seat restored; backup alone scores 25');
}
main().then(() => console.log('E2E OK')).catch((error) => {
  console.error('E2E FAILED:', error); process.exitCode = 1;
}).finally(async () => {
  try { await cleanup(); } catch (error) { console.error('E2E cleanup failed:', error); process.exitCode = 1; }
});

