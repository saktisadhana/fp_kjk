// SQLite store (node:sqlite, built into Node 22+). Answers are written before the ack goes out;
// the unique keys stop a retry from ever scoring twice.
const { DatabaseSync } = require('node:sqlite');

function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
    CREATE TABLE IF NOT EXISTS players (
      heatId TEXT, playerId TEXT, seat TEXT, nickname TEXT, token TEXT,
      PRIMARY KEY (heatId, playerId), UNIQUE (heatId, seat));
    CREATE TABLE IF NOT EXISTS answers (
      heatId TEXT, roundId TEXT, questionId TEXT, playerId TEXT,
      submissionId TEXT, value TEXT, receivedAt INTEGER,
      correct INTEGER, rank INTEGER, points INTEGER,
      UNIQUE (heatId, questionId, playerId));
    CREATE TABLE IF NOT EXISTS voids (heatId TEXT, questionId TEXT, UNIQUE (heatId, questionId));
    CREATE TABLE IF NOT EXISTS tiebreaks (
      heatId TEXT, idx INTEGER, playerId TEXT, value INTEGER, receivedAt INTEGER,
      UNIQUE (heatId, idx, playerId));
  `);
  const q = (sql) => db.prepare(sql);
  return {
    getMeta: (k) => {
      const row = q('SELECT v FROM meta WHERE k = ?').get(k);
      return row ? JSON.parse(row.v) : null;
    },
    setMeta: (k, v) => q('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v)),
    players: (heatId) => q('SELECT * FROM players WHERE heatId = ? ORDER BY seat').all(heatId),
    addPlayer: (p) => q('INSERT INTO players VALUES (?, ?, ?, ?, ?)').run(p.heatId, p.id, p.seat, p.nickname, p.token),
    removePlayer: (heatId, id) => q('DELETE FROM players WHERE heatId = ? AND playerId = ?').run(heatId, id),
    answers: (heatId) => q('SELECT * FROM answers WHERE heatId = ?').all(heatId),
    // Explicit columns also work with old databases: unused legacy columns/tables stay untouched.
    // Returns false when (heatId, questionId, playerId) already exists.
    addAnswer: (a) =>
      q('INSERT OR IGNORE INTO answers (heatId, roundId, questionId, playerId, submissionId, value, receivedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(a.heatId, a.roundId, a.questionId, a.playerId, a.submissionId, a.value, a.receivedAt).changes === 1,
    // Results for one question land in one transaction.
    saveResults: (heatId, questionId, rows) => {
      const st = q('UPDATE answers SET correct = ?, rank = ?, points = ? WHERE heatId = ? AND questionId = ? AND playerId = ?');
      db.exec('BEGIN');
      try {
        for (const r of rows) st.run(r.correct ? 1 : 0, r.rank, r.points, heatId, questionId, r.playerId);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    voidQuestion: (heatId, questionId) => q('INSERT OR IGNORE INTO voids VALUES (?, ?)').run(heatId, questionId),
    voids: (heatId) => q('SELECT questionId FROM voids WHERE heatId = ?').all(heatId).map((r) => r.questionId),
    tiebreaks: (heatId) => q('SELECT * FROM tiebreaks WHERE heatId = ?').all(heatId),
    addTiebreak: (t) => q('INSERT OR IGNORE INTO tiebreaks VALUES (?, ?, ?, ?, ?)').run(t.heatId, t.idx, t.playerId, t.value, t.receivedAt).changes === 1,
    close: () => db.close(),
  };
}

module.exports = { openDb };
