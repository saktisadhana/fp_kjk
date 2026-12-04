// Points for the n-th fastest correct answer: 25, 18, 11, then 5 for everyone after.
const STEP = 7;

// entries: [{ playerId, correct, receivedAt }] for one question; everyone sees the same question.
// Only correct answers are ranked, by server receivedAt; equal ms share rank (1, 1, 3).

function scoreQuestion(entries) {
  const times = entries.filter((e) => e.correct).map((e) => e.receivedAt);
  return entries.map((e) => {
    if (!e.correct) return { ...e, rank: null, points: 0 };
    const rank = 1 + times.filter((t) => t < e.receivedAt).length;
    const points = Math.max(5, 25 - (rank - 1) * STEP);
    return { ...e, rank, points };
  });
}


// players: [{ id, total }]; tb: [{ idx, playerId, diff }] (diff = Infinity when no answer).
// Totals decide; inside an equal total, the first tie-break both played with different diffs decides.
// Returns [{ ...player, pos }] best first. Equal players share pos.
function rankTotals(players, tb = []) {
  const byIdx = new Map();
  for (const t of tb) {
    if (!byIdx.has(t.idx)) byIdx.set(t.idx, new Map());
    byIdx.get(t.idx).set(t.playerId, t.diff);
  }
  const idxs = [...byIdx.keys()].sort((a, b) => a - b);
  const cmp = (a, b) => {
    if (a.total !== b.total) return b.total - a.total;
    for (const i of idxs) {
      const m = byIdx.get(i);
      if (m.has(a.id) && m.has(b.id) && m.get(a.id) !== m.get(b.id)) return m.get(a.id) - m.get(b.id);
    }
    return 0;
  };
  const sorted = [...players].sort(cmp);
  let pos = 0;
  return sorted.map((p, i) => {
    if (!i || cmp(sorted[i - 1], p) !== 0) pos = i + 1;
    return { ...p, pos };
  });
}

// Ids of players sharing a podium position (1–3) with someone else.
function podiumTies(ranked) {
  return ranked.filter((p) => p.pos <= 3 && ranked.some((q) => q !== p && q.pos === p.pos)).map((p) => p.id);
}

module.exports = { STEP, scoreQuestion, rankTotals, podiumTies };

