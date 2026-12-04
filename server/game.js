// Server-authoritative match engine: one heat, eight seats (A–H), five rounds × four questions.
// The scheduler lives here so a host tab losing focus never stalls the match.
const crypto = require('node:crypto');
const { ROUNDS, TIEBREAK, GROUPS, PER_ROUND, questionFor, publicQuestion, isValidValue, labelOf } = require('./bank');
const { scoreQuestion, rankTotals, podiumTies } = require('./scoring');

const SCALE = Number(process.env.TIME_SCALE || 1); // tests run the clock faster
// Sized for a 10-minute slot per group. A question closes 1.2 s after the last answer, so with answers in ~12 s:
//   round ≈ 20 s practice + 4 × ~13 s + 20 s reveal + 8 s standings ≈ 100 s; 5 rounds + countdown + podium ≈ 9.5 min.
//   Worst case (every question runs its full 20 s): 5 × 128 s ≈ 10.7 min.
const MS = { countdown: 3000, demo: 20000, question: 20000, reveal: 20000, standings: 8000, tiebreak: 15000 };
const dur = (k) => Math.round(MS[k] * SCALE);
const SEATS = 'ABCDEFGH'.split('');
const rid = (p) => p + '-' + crypto.randomBytes(5).toString('hex');
const makeRoomCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[crypto.randomInt(24)]).join('');
const shuffle = (n) => {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

class Game {
  constructor(io, db, info) {
    this.io = io;
    this.db = db;
    this.info = info; // { joinUrl, qrSvg }
    this.timer = null;
    this.online = new Map(); // playerId -> number of live sockets
    this.hostSockets = 0;
    this.seenCommands = new Set();
    const saved = db.getMeta('state');
    if (saved) {
      this.s = saved;
      this.load();
      this.recover();
    } else this.newHeat();
  }

  // ---------- state ----------
  // The next heat plays the next question set (1, 2, 3, 1, …); the host can change it in the lobby.
  newHeat() {
    clearTimeout(this.timer);
    const group = this.s ? (this.s.group % GROUPS.length) + 1 : 1;
    this.s = {
      heatId: rid('h'), roomCode: makeRoomCode(), phase: 'lobby', revision: 1, phaseRev: 1, group,
      round: -1, slot: -1, slotIds: [], attempts: {}, questionId: null, lastQid: null,
      opensAt: null, deadline: null, phaseEndsAt: null,
      pauseRequested: false, resume: null, orders: {}, tbRuns: [],
    };
    this.load();
    this.db.setMeta('state', this.s);
  }

  load() {
    const h = this.s.heatId;
    this.players = new Map(this.db.players(h).map((r) => [r.playerId, { id: r.playerId, seat: r.seat, nickname: r.nickname, token: r.token }]));
    this.answers = new Map(this.db.answers(h).map((a) => [a.questionId + '|' + a.playerId, a]));
    this.voids = new Set(this.db.voids(h));
    this.tbAnswers = this.db.tiebreaks(h);
    this.s.group ??= 1; // states saved before question sets per group
  }

  // After a restart: finished results come back from SQLite; a cut question is voided
  // for everyone and the slot reopens with the backup question when the host resumes.
  recover() {
    const s = this.s;
    const resume = {
      countdown: { action: 'demo', round: 0 },
      demo: { action: 'demo', round: s.round },
      question: { action: 'open', slot: s.slot, backup: true },
      reveal: { action: 'reveal' },
      standings: { action: 'standings' },
      tiebreak: { action: 'podium' },
    }[s.phase];
    if (!resume) return;
    if (s.phase === 'question') {
      this.db.voidQuestion(s.heatId, s.questionId);
      this.voids.add(s.questionId);
    }
    if (s.phase === 'tiebreak') s.tbRuns.pop();
    s.phase = 'paused';
    s.resume = resume;
    s.pauseRequested = false;
    s.phaseEndsAt = null;
    s.revision++;
    s.phaseRev = s.revision;
    this.db.setMeta('state', s);
  }

  get round() {
    return ROUNDS[this.s.round];
  }
  // The question this heat's group plays for a stored question id ("nyq-2", or "nyq-2b1" for a backup).
  questionById(qid) {
    const m = /^(\w+)-(\d)(b\d+)?$/.exec(qid);
    const r = ROUNDS.find((x) => x.id === m[1]);
    return questionFor(r, m[3] ? -1 : Number(m[2]) - 1, this.s.group);
  }
  publicQ(qid) {
    return publicQuestion(this.questionById(qid), this.s.orders[qid]);
  }
  // Tie-break questions rotate with the group too.
  tbQuestion(idx) {
    return TIEBREAK[(idx + this.s.group - 1) % TIEBREAK.length];
  }
  total(pid, roundId) {
    let t = 0;
    for (const a of this.answers.values())
      if (a.playerId === pid && a.points && !this.voids.has(a.questionId) && (!roundId || a.roundId === roundId)) t += a.points;
    return t;
  }
  sortedPlayers() {
    return [...this.players.values()].sort((a, b) => a.seat.localeCompare(b.seat));
  }

  bump() {
    this.s.revision++;
    this.db.setMeta('state', this.s);
    this.broadcast();
  }
  setPhase(phase, ms, onEnd) {
    clearTimeout(this.timer);
    const s = this.s;
    s.phase = phase;
    s.phaseEndsAt = ms ? Date.now() + ms : null;
    s.phaseRev = s.revision + 1;
    if (ms) this.timer = setTimeout(onEnd, ms);
    this.bump();
  }
  // Between questions and phases: honour a pause request, otherwise go on.
  boundary(next) {
    if (this.s.pauseRequested) {
      this.s.pauseRequested = false;
      this.s.resume = next;
      this.setPhase('paused');
    } else this.run(next);
  }
  run(d) {
    if (d.action === 'demo') return this.startDemo(d.round);
    if (d.action === 'open') return this.openQuestion(d.slot, d.backup);
    if (d.action === 'reveal') return this.setPhase('reveal', dur('reveal'), () => this.boundary({ action: 'standings' }));
    if (d.action === 'standings')
      return this.setPhase('standings', dur('standings'), () =>
        this.boundary(this.s.round < ROUNDS.length - 1 ? { action: 'demo', round: this.s.round + 1 } : { action: 'podium' }));
    if (d.action === 'podium') return this.setPhase('podium');
  }

  // ---------- phases ----------
  start() {
    this.setPhase('countdown', dur('countdown'), () => this.boundary({ action: 'demo', round: 0 }));
  }
  startDemo(roundIdx) {
    const s = this.s;
    s.round = roundIdx;
    s.slot = -1;
    s.slotIds = [];
    s.questionId = null;
    s.lastQid = null;
    this.setPhase('demo', dur('demo'), () => this.endDemo());
  }
  endDemo() {
    this.boundary({ action: 'open', slot: 0 });
  }
  openQuestion(slot, backup) {
    const s = this.s;
    const r = this.round;
    const base = `${r.id}-${slot + 1}`;
    if (backup) s.attempts[base] = (s.attempts[base] || 0) + 1;
    const qid = s.attempts[base] ? `${base}b${s.attempts[base]}` : base;
    s.slot = slot;
    s.slotIds[slot] = qid;
    s.questionId = qid;
    const q = this.questionById(qid);
    s.orders[qid] = q.shuffle ? shuffle(q.options.length) : null;
    s.opensAt = Date.now();
    s.deadline = s.opensAt + dur('question');
    this.setPhase('question', dur('question'), () => this.closeQuestion());
    const open = { questionId: qid, gameId: r.id, ...this.publicQ(qid), opensAt: s.opensAt, deadline: s.deadline };
    this.io.to('public').emit('question.open', open);
    for (const p of this.players.values()) this.io.to('p:' + p.id).emit('question.open', open);
  }
  closeQuestion() {
    const s = this.s;
    const qid = s.questionId;
    const key = this.questionById(qid).answer;
    const entries = [];
    for (const p of this.players.values()) {
      const a = this.answers.get(qid + '|' + p.id);
      if (a) entries.push({ playerId: p.id, receivedAt: a.receivedAt, correct: a.value === key });
    }
    const scored = scoreQuestion(entries);
    this.db.saveResults(s.heatId, qid, scored);
    for (const r of scored) Object.assign(this.answers.get(qid + '|' + r.playerId), { correct: r.correct ? 1 : 0, rank: r.rank, points: r.points });
    s.lastQid = qid;
    s.questionId = null;
    for (const p of this.players.values()) this.io.to('p:' + p.id).emit('question.result', this.myResult(p.id, qid));
    this.io.to('public').emit('question.result', this.questionResult(qid));
    this.boundary(s.slot < PER_ROUND - 1 ? { action: 'open', slot: s.slot + 1 } : { action: 'reveal' });
  }
  startTiebreak() {
    const ids = podiumTies(this.ranking());
    const idx = this.s.tbRuns.length;
    if (!ids.length || idx >= TIEBREAK.length) return false;
    this.s.tbRuns.push({ idx, players: ids, opensAt: Date.now(), deadline: Date.now() + dur('tiebreak') });
    this.setPhase('tiebreak', dur('tiebreak'), () => this.setPhase('podium'));
    return true;
  }
  ranking() {
    const players = this.sortedPlayers().map((p) => ({ id: p.id, total: this.total(p.id) }));
    const tb = [];
    for (const run of this.s.tbRuns) {
      if (this.s.phase === 'tiebreak' && run === this.s.tbRuns.at(-1)) continue; // still open
      for (const pid of run.players) {
        const a = this.tbAnswers.find((x) => x.idx === run.idx && x.playerId === pid);
        tb.push({ idx: run.idx, playerId: pid, diff: a ? Math.abs(a.value - this.tbQuestion(run.idx).answer) : Infinity });
      }
    }
    return rankTotals(players, tb);
  }

  // ---------- views ----------
  roundMeta() {
    const r = this.round;
    if (!r) return null;
    const { slots, backup, ...meta } = r;
    return { ...meta, practice: { ...publicQuestion(r.practice), answer: r.practice.answer, answerLabel: labelOf(r.practice, r.practice.answer), explain: r.practice.explain } };
  }
  resultRow(qid, pid) {
    const a = this.answers.get(qid + '|' + pid);
    const q = this.questionById(qid);
    return {
      playerId: pid, value: a?.value ?? null, valueLabel: a ? labelOf(q, a.value) : null,
      correct: !!a?.correct, rank: a?.rank ?? null, points: a?.points ?? 0,
    };
  }
  questionResult(qid) {
    const q = this.questionById(qid);
    const shown = { ...this.publicQ(qid), answer: q.answer, answerLabel: labelOf(q, q.answer), explain: q.explain, stim: q.stim };
    const perPlayer = this.sortedPlayers().map((p) => this.resultRow(qid, p.id));
    return { questionId: qid, slot: this.s.slotIds.indexOf(qid), q: shown, perPlayer, wrong: perPlayer.filter((x) => !x.correct).length };
  }
  myResult(pid, qid) {
    const row = this.resultRow(qid, pid);
    const q = this.questionById(qid);
    return { questionId: qid, answer: q.answer, answerLabel: labelOf(q, q.answer), explain: q.explain, ...row, score: this.total(pid) };
  }
  standings() {
    const r = this.round;
    return this.sortedPlayers()
      .map((p) => ({ id: p.id, roundScore: this.total(p.id, r.id), total: this.total(p.id) }))
      .sort((a, b) => b.roundScore - a.roundScore || b.total - a.total);
  }
  podium() {
    const ranked = this.ranking().map((p) => ({ ...p, perRound: Object.fromEntries(ROUNDS.map((r) => [r.id, this.total(p.id, r.id)])) }));
    const ties = podiumTies(ranked);
    return { ranked, ties, canTiebreak: ties.length > 0 && this.s.tbRuns.length < TIEBREAK.length && this.s.phase === 'podium' };
  }
  tiebreakView() {
    const run = this.s.tbRuns.at(-1);
    if (!run) return null;
    const q = this.tbQuestion(run.idx);
    const open = this.s.phase === 'tiebreak';
    const values = this.tbAnswers.filter((a) => a.idx === run.idx);
    return {
      idx: run.idx, players: run.players, prompt: q.prompt, stim: q.stim, deadline: run.deadline, open,
      answered: values.map((a) => a.playerId),
      ...(open ? {} : { answer: q.answer, explain: q.explain, values: values.map(({ playerId, value }) => ({ playerId, value })) }),
    };
  }
  base() {
    const s = this.s;
    return {
      phase: s.phase, revision: s.revision, serverNow: Date.now(), heatId: s.heatId, roomCode: s.roomCode, perRound: PER_ROUND,
      roundIdx: s.round, round: this.roundMeta(), slot: s.slot, questionId: s.questionId,
      opensAt: s.opensAt, deadline: s.deadline, phaseEndsAt: s.phaseEndsAt, group: s.group,
      pauseRequested: s.pauseRequested, resumeTo: s.resume?.action ?? null, hostOnline: this.hostSockets > 0,
      playerCount: this.players.size,
    };
  }
  publicView() {
    const s = this.s;
    const v = this.base();
    v.joinUrl = this.info.joinUrl;
    v.qrSvg = this.info.qrSvg;
    v.rounds = ROUNDS.map((r) => ({ id: r.id, no: r.no, topic: r.topic }));
    v.players = this.sortedPlayers().map((p) => ({
      id: p.id, seat: p.seat, nickname: p.nickname, online: (this.online.get(p.id) || 0) > 0,
      locked: !!(s.questionId && this.answers.has(s.questionId + '|' + p.id)),
      score: this.total(p.id), roundScore: this.round ? this.total(p.id, this.round.id) : 0,
    }));
    if (s.phase === 'question') v.question = this.publicQ(s.questionId);
    if (s.lastQid) v.last = this.questionResult(s.lastQid);
    if (s.slotIds.length && !['question', 'demo'].includes(s.phase)) v.reveal = s.slotIds.map((q) => this.questionResult(q));
    if (this.round) v.standings = this.standings();
    if (['podium', 'tiebreak', 'ended'].includes(s.phase)) v.podium = this.podium();
    if (['podium', 'tiebreak', 'ended'].includes(s.phase)) v.tiebreak = this.tiebreakView();
    return v;
  }
  privateView(pid) {
    const s = this.s;
    const p = this.players.get(pid);
    const v = this.base();
    const roundId = this.round?.id;
    v.me = {
      id: p.id, seat: p.seat, nickname: p.nickname, score: this.total(pid),
    };
    v.seatsTaken = this.sortedPlayers().map((x) => x.seat);
    if (s.phase === 'question') {
      v.question = this.publicQ(s.questionId);
      const a = this.answers.get(s.questionId + '|' + pid);
      if (a) v.myAnswer = { questionId: a.questionId, submissionId: a.submissionId, value: a.value, status: 'accepted' };
    }
    if (s.lastQid) v.myLast = this.myResult(pid, s.lastQid);
    if (s.slotIds.length && !['question', 'demo'].includes(s.phase)) {
      const roundScore = this.total(pid, roundId);
      v.myRound = {
        results: s.slotIds.map((q) => this.myResult(pid, q)), roundScore,
        place: 1 + this.standings().filter((x) => x.roundScore > roundScore).length,
      };
    }
    if (['podium', 'tiebreak', 'ended'].includes(s.phase)) {
      const pod = this.podium();
      v.final = {
        me: pod.ranked.find((x) => x.id === pid),
        lanes: pod.ranked.map((x) => ({ id: x.id, seat: this.players.get(x.id).seat, nickname: this.players.get(x.id).nickname, total: x.total, pos: x.pos })),
        tied: pod.ties.includes(pid),
      };
    }
    const tb = ['podium', 'tiebreak', 'ended'].includes(s.phase) && this.tiebreakView();
    if (tb && tb.players.includes(pid)) v.tiebreak = { ...tb, mine: this.tbAnswers.find((a) => a.idx === tb.idx && a.playerId === pid)?.value ?? null };
    return v;
  }
  broadcast() {
    this.io.to('public').emit('session.snapshot', this.publicView());
    for (const p of this.players.values()) this.io.to('p:' + p.id).emit('session.snapshot', this.privateView(p.id));
  }
  sendSnapshot(socket) {
    const pid = socket.data.playerId;
    if (socket.data.role !== 'player') return socket.emit('session.snapshot', this.publicView());
    if (pid && this.players.has(pid)) socket.emit('session.snapshot', this.privateView(pid));
    else socket.emit('session.snapshot', { ...this.base(), me: null, seatsTaken: this.sortedPlayers().map((x) => x.seat) });
  }

  // ---------- socket wiring ----------
  attach(socket) {
    const role = socket.data.role;
    const fn = (ack) => (typeof ack === 'function' ? ack : () => {});
    if (role !== 'player') socket.join('public');
    if (role === 'host') {
      this.hostSockets++;
      this.bump();
    }
    this.sendSnapshot(socket);
    socket.on('time.sync', (_, ack) => fn(ack)(Date.now()));
    socket.on('snapshot.request', () => this.sendSnapshot(socket));
    socket.on('disconnect', () => {
      if (role === 'host') {
        this.hostSockets--;
        this.bump();
      }
      const pid = socket.data.playerId;
      if (pid) {
        this.online.set(pid, Math.max(0, (this.online.get(pid) || 1) - 1));
        if (this.players.has(pid)) this.bump();
      }
    });
    if (role === 'host') socket.on('host.command', (cmd, ack) => this.hostCommand(cmd || {}, fn(ack)));
    if (role === 'player') {
      socket.on('player.join', (msg, ack) => this.join(socket, msg || {}, fn(ack)));
      socket.on('answer.submit', (msg, ack) => this.submit(socket, msg || {}, fn(ack)));
      socket.on('tiebreak.submit', (msg, ack) => this.tiebreakSubmit(socket, msg || {}, fn(ack)));
    }
  }
  bind(socket, p) {
    if (socket.data.playerId === p.id) return;
    socket.data.playerId = p.id;
    socket.join('p:' + p.id);
    this.online.set(p.id, (this.online.get(p.id) || 0) + 1);
  }
  join(socket, { nickname, resumeToken }, ack) {
    const s = this.s;
    if (resumeToken) {
      const p = [...this.players.values()].find((x) => x.token === resumeToken);
      if (p) {
        this.bind(socket, p);
        ack({ ok: true, playerId: p.id, seat: p.seat, nickname: p.nickname });
        return this.bump();
      }
      if (!nickname) return ack({ ok: false, status: 'unknownToken' });
    }
    // One game per server, so the QR alone is enough: no room code to type. A taken name gets a number
    // ("Raka" -> "Raka 2") instead of sending the player back to the form.
    let name = String(nickname || '').replace(/\s+/g, ' ').trim().slice(0, 12);
    if (!name) return ack({ ok: false, status: 'badName' });
    if (s.phase === 'ended') return ack({ ok: false, status: 'ended' });
    const taken = (n) => [...this.players.values()].some((x) => x.nickname.toLowerCase() === n.toLowerCase());
    for (let i = 2; taken(name) && i <= 9; i++) name = `${name.replace(/ \d$/, '').slice(0, 10)} ${i}`;
    const seat = SEATS.find((x) => ![...this.players.values()].some((p) => p.seat === x));
    if (!seat) return ack({ ok: false, status: 'full' });
    const p = { id: rid('p'), seat, nickname: name, token: crypto.randomBytes(16).toString('hex') };
    this.db.addPlayer({ ...p, heatId: s.heatId });
    this.players.set(p.id, p);
    this.bind(socket, p);
    ack({ ok: true, playerId: p.id, seat, nickname: name, token: p.token });
    this.bump();
  }
  submit(socket, { questionId, submissionId, value }, ack) {
    const s = this.s;
    const reply = (status) => ack({ questionId, submissionId, status });
    const pid = socket.data.playerId;
    if (!pid || !this.players.has(pid)) return reply('inactive');
    const prev = this.answers.get(questionId + '|' + pid);
    if (prev) return reply(prev.submissionId === submissionId && prev.value === value ? 'accepted' : 'alreadyLocked');
    if (questionId !== s.questionId || s.phase !== 'question') return reply(s.slotIds.includes(questionId) ? 'late' : 'stale');
    const receivedAt = Date.now();
    if (receivedAt > s.deadline) return reply('late');
    if (typeof submissionId !== 'string' || !isValidValue(this.questionById(questionId), value)) return reply('invalid');
    const row = { heatId: s.heatId, roundId: this.round.id, questionId, playerId: pid, submissionId, value, receivedAt, correct: null, rank: null, points: null };
    if (!this.db.addAnswer(row)) return reply('alreadyLocked');
    this.answers.set(questionId + '|' + pid, row);
    reply('accepted');
    this.io.to('public').emit('player.locked', { playerId: pid, questionId });
    this.bump();
    // Everyone seated has locked in: close after a short beat instead of waiting out the full 25 s.
    if ([...this.players.keys()].every((id) => this.answers.has(questionId + '|' + id))) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.closeQuestion(), Math.round(1200 * SCALE));
    }
  }
  tiebreakSubmit(socket, { idx, value }, ack) {
    const pid = socket.data.playerId;
    const run = this.s.tbRuns.at(-1);
    const n = Number(value);
    if (!run || this.s.phase !== 'tiebreak' || idx !== run.idx || !run.players.includes(pid)) return ack({ ok: false, status: 'inactive' });
    if (Date.now() > run.deadline) return ack({ ok: false, status: 'late' });
    if (value === '' || value === null || !Number.isFinite(n) || n < 0 || n > 100000) return ack({ ok: false, status: 'invalid' });
    const row = { heatId: this.s.heatId, idx, playerId: pid, value: Math.round(n), receivedAt: Date.now() };
    if (!this.db.addTiebreak(row)) return ack({ ok: false, status: 'alreadyLocked' });
    this.tbAnswers.push(row);
    ack({ ok: true });
    this.bump();
  }
  hostCommand({ commandId, expectedRevision, action, target }, ack) {
    const s = this.s;
    if (commandId && this.seenCommands.has(commandId)) return ack({ ok: true, duplicate: true });
    // A command aimed at an earlier phase is stale; lock-ins inside the same phase are not.
    if (typeof expectedRevision !== 'number' || expectedRevision < s.phaseRev) return ack({ ok: false, status: 'stale', revision: s.revision });
    if (commandId) this.seenCommands.add(commandId);
    const ok = () => ack({ ok: true });
    const no = (status) => ack({ ok: false, status });
    switch (action) {
      case 'start':
        if (s.phase !== 'lobby') return no('phase');
        if (!this.players.size) return no('empty');
        this.start();
        return ok();
      case 'group': // which question set this heat plays; only before it starts
        if (s.phase !== 'lobby') return no('phase');
        if (!GROUPS.includes(target)) return no('unknown');
        s.group = target;
        this.bump();
        return ok();
      case 'kick': {
        if (s.phase !== 'lobby' || !this.players.has(target)) return no('phase');
        this.db.removePlayer(s.heatId, target);
        this.players.delete(target);
        this.io.to('p:' + target).emit('kicked', { reason: 'host' });
        this.io.in('p:' + target).socketsLeave('p:' + target);
        this.bump();
        return ok();
      }
      case 'skip': // end the current timed phase now
        if (s.phase === 'demo') {
          clearTimeout(this.timer);
          this.endDemo();
        } else if (s.phase === 'countdown') this.run({ action: 'demo', round: 0 });
        else if (s.phase === 'reveal') this.run({ action: 'standings' });
        else if (s.phase === 'standings') this.run(s.round < ROUNDS.length - 1 ? { action: 'demo', round: s.round + 1 } : { action: 'podium' });
        else return no('phase');
        return ok();
      case 'pause':
        if (['lobby', 'podium', 'ended', 'paused', 'tiebreak'].includes(s.phase)) return no('phase');
        s.pauseRequested = !s.pauseRequested;
        this.bump();
        return ok();
      case 'resume':
        if (s.phase !== 'paused') return no('phase');
        this.run(s.resume);
        return ok();
      case 'tiebreak':
        if (s.phase !== 'podium') return no('phase');
        return this.startTiebreak() ? ok() : no('noTie');
      case 'stop': // end the game now, mid-question included: current totals go straight to the podium
        if (['lobby', 'podium', 'ended'].includes(s.phase)) return no('phase');
        s.pauseRequested = false;
        this.setPhase('podium');
        return ok();
      case 'end':
        if (s.phase !== 'podium') return no('phase');
        this.setPhase('ended');
        return ok();
      case 'newHeat':
        if (!['lobby', 'podium', 'ended'].includes(s.phase)) return no('phase');
        for (const p of this.players.values()) {
          this.io.to('p:' + p.id).emit('kicked', { reason: 'newHeat' });
          this.io.in('p:' + p.id).socketsLeave('p:' + p.id);
        }
        this.online.clear();
        this.newHeat();
        this.broadcast();
        return ok();
      default:
        return no('unknown');
    }
  }
}

module.exports = { Game };
