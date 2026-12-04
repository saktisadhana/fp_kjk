// node --test test/
const test = require('node:test');
const assert = require('node:assert');
const { scoreQuestion, rankTotals, podiumTies } = require('../server/scoring');
const { ROUNDS, GROUPS, questionFor, isValidValue, publicQuestion } = require('../server/bank');

test('shared scoring: A #1 +25, B #2 +18, C wrong, D/E #3 +11, F #5 +5', () => {
  const r = scoreQuestion([
    { playerId: 'A', correct: true, receivedAt: 1200 },
    { playerId: 'C', correct: false, receivedAt: 1300 },
    { playerId: 'B', correct: true, receivedAt: 1450 },
    { playerId: 'D', correct: true, receivedAt: 1800 },
    { playerId: 'E', correct: true, receivedAt: 1800 },
    { playerId: 'F', correct: true, receivedAt: 2100 },
  ]);
  const by = Object.fromEntries(r.map((x) => [x.playerId, [x.rank, x.points]]));
  assert.deepStrictEqual(by, { A: [1, 25], C: [null, 0], B: [2, 18], D: [3, 11], E: [3, 11], F: [5, 5] });
});

test('tie-break resolves podium order, 4–8 share', () => {
  const players = [
    { id: 'a', total: 300 }, { id: 'b', total: 300 }, { id: 'c', total: 200 },
    { id: 'd', total: 100 }, { id: 'e', total: 100 },
  ];
  let r = rankTotals(players);
  assert.deepStrictEqual(r.map((p) => p.pos), [1, 1, 3, 4, 4]);
  assert.deepStrictEqual(podiumTies(r).sort(), ['a', 'b']);
  r = rankTotals(players, [{ idx: 0, playerId: 'a', diff: 50 }, { idx: 0, playerId: 'b', diff: 0 }]);
  assert.deepStrictEqual(r.map((p) => [p.id, p.pos]), [['b', 1], ['a', 2], ['c', 3], ['d', 4], ['e', 4]]);
});

test('bank: every key is a valid option; encoding/DM spec checks', () => {
  for (const r of ROUNDS) {
    for (const slot of [...r.slots, r.backup, { x: r.practice }]) {
      for (const q of Object.values(slot)) assert.ok(isValidValue(q, q.answer), `${r.id} ${q.prompt}`);
    }
  }
  const enc = ROUNDS[2];
  assert.strictEqual(enc.slots[3][1].answer, '011');
  assert.ok(!isValidValue(enc.slots[3][1], '11'));
  assert.strictEqual(enc.slots[2][2].answer, '1101');
  assert.ok(!isValidValue(enc.slots[2][2], '110'));
  assert.strictEqual(enc.slots[1][0].answer, '00');
  const dm = ROUNDS[4];
  const bits = (t) => dm.slots.map((s) => s[t].answer).join('');
  assert.strictEqual(bits(1), '1100');
  assert.strictEqual(bits(0), '0011');
  assert.strictEqual(bits(2), '0001');
  assert.strictEqual(publicQuestion(dm.slots[0][1]).stim.next, undefined);
});

test('legacy power and difficulty fields cannot influence rank-based scoring', () => {
  const entries = [
    { playerId: 'a', correct: true, receivedAt: 10 },
    { playerId: 'b', correct: true, receivedAt: 20 },
    { playerId: 'c', correct: false, receivedAt: 5 },
    { playerId: 'd', correct: false, receivedAt: 6 },
  ];
  const legacy = entries.map((e, i) => ({ ...e, tier: ['mudah', 'sedang', 'sulit'][i % 3], power: ['double', 'fifty', 'shield', 'double'][i] }));
  const scores = (rows) => scoreQuestion(rows).map(({ playerId, rank, points }) => ({ playerId, rank, points }));
  assert.deepStrictEqual(scores(legacy), scores(entries));
  assert.deepStrictEqual(scores(legacy).map(({ rank, points }) => [rank, points]), [[1, 25], [2, 18], [null, 0], [null, 0]]);
});
test('question sets use neutral variants, preserve every key and keep DM staircases continuous', () => {
  assert.deepStrictEqual(GROUPS, [1, 2, 3]);
  for (const round of ROUNDS) {
    for (const slot of [...round.slots, round.backup]) {
      assert.deepStrictEqual(Object.keys(slot), ['0', '1', '2']);
    }
    for (let slot = -1; slot < 4; slot++) {
      const variants = GROUPS.map((group) => questionFor(round, slot, group));
      assert.strictEqual(new Set(variants).size, 3, round.id + ' distinct sets at slot ' + slot);
      for (const q of variants) assert.ok(isValidValue(q, q.answer));
    }
  }
  for (const group of GROUPS) {
    const steps = ROUNDS[4].slots.map((_, i) => questionFor(ROUNDS[4], i, group));
    assert.strictEqual(steps[0].stim.ref, 0);
    steps.slice(1).forEach((q, i) => assert.strictEqual(q.stim.ref, steps[i].stim.next));
  }
});


test('legacy SQLite data survives restart; new answers need no legacy columns or tables', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { DatabaseSync } = require('node:sqlite');
  const { openDb } = require('../server/db');
  const { Game } = require('../server/game');
  const scratch = process.env.TMPDIR || path.join(process.env.LOCALAPPDATA, 'hermes', 'cache', 'scratch');
  fs.mkdirSync(scratch, { recursive: true });
  const directory = fs.mkdtempSync(path.join(scratch, 'arena-compat-'));
  let raw, store;
  try {
    const file = path.join(directory, 'legacy.sqlite');
    raw = new DatabaseSync(file);
    raw.exec(`
      CREATE TABLE answers (
        heatId TEXT, roundId TEXT, questionId TEXT, playerId TEXT,
        submissionId TEXT, value TEXT, tier TEXT, receivedAt INTEGER,
        correct INTEGER, rank INTEGER, points INTEGER,
        UNIQUE (heatId, questionId, playerId));
      CREATE TABLE powers (
        heatId TEXT, questionId TEXT, playerId TEXT, power TEXT, removed TEXT,
        UNIQUE (heatId, questionId, playerId));
      INSERT INTO answers VALUES ('old', 'nyq', 'nyq-1', 'player', 'old-answer', 'fs16000', 'sulit', 10, 1, 1, 50);
      INSERT INTO powers VALUES ('old', 'nyq-1', 'player', 'double', NULL);
    `);
    raw.close(); raw = null;
    store = openDb(file);
    store.addPlayer({ heatId: 'old', id: 'player', seat: 'A', nickname: 'Legacy', token: 'resume-token' });
    const io = { to: () => ({ emit: () => {} }) };
    const seed = new Game(io, store, {});
    const saved = { ...seed.s, heatId: 'old', phase: 'podium', group: 2, round: 0, slot: 0, slotIds: ['nyq-1'], lastQid: 'nyq-1', closed: ['nyq-1'], tiers: { player: 'sulit' } };
    store.setMeta('state', saved);
    store.close(); store = openDb(file);
    const restored = new Game(io, store, {});
    assert.strictEqual(restored.publicView().podium.ranked[0].total, 50, 'historical awarded points stay intact');
    assert.strictEqual(restored.privateView('player').me.score, 50);
    assert.strictEqual(restored.players.get('player').token, 'resume-token');
    assert.strictEqual(restored.s.group, 2);
    assert.ok(!('powers' in restored.privateView('player').me));
    assert.ok(!('tier' in restored.privateView('player').me));
    const answer = { heatId: 'old', roundId: 'nyq', questionId: 'nyq-2', playerId: 'player', submissionId: 'new-answer', value: 'fs10000', receivedAt: 20 };
    assert.ok(store.addAnswer(answer));
    assert.strictEqual(store.addAnswer(answer), false);
    store.saveResults('old', 'nyq-2', [{ playerId: 'player', correct: true, rank: 1, points: 25 }]);
    store.close(); store = null;
    raw = new DatabaseSync(file);
    assert.strictEqual(raw.prepare("SELECT tier FROM answers WHERE submissionId = 'old-answer'").get().tier, 'sulit');
    assert.strictEqual(raw.prepare('SELECT count(*) AS n FROM powers').get().n, 1, 'old table untouched');
    assert.strictEqual(raw.prepare("SELECT points FROM answers WHERE submissionId = 'new-answer'").get().points, 25);
    raw.close(); raw = null;
    const fresh = path.join(directory, 'fresh.sqlite');
    store = openDb(fresh);
    assert.ok(store.addAnswer(answer));
    store.close(); store = null;
    raw = new DatabaseSync(fresh);
    assert.ok(!raw.prepare('PRAGMA table_info(answers)').all().some((column) => column.name === 'tier'));
    assert.strictEqual(raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name = 'powers'").get().n, 0);
  } finally {
    raw?.close(); store?.close();
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

