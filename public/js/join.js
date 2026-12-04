// Phone: join a seat, answer fast. The server owns every score; the phone only shows it.
(function () {
  const socket = SA.connect('player');
  const { esc, PLAYER } = SA;
  const $ = (s) => document.querySelector(s);
  let v = null, joined = false, resuming = false, connected = false, joinErr = '', kicked = null, sending = false;
  let lastHtml = '', lastView = '', buzzed = null;
  const drafts = {}; // questionId -> { submissionId, value, bits, status }
  const practice = {}; // roundId -> { value, bits }
  const tbDraft = { idx: -1, value: '', status: '' };
  const joinDraft = { nickname: null };

  const room = () => v?.roomCode; // only keys the saved seat token; nobody types it
  const store = {
    get: (r) => { try { return JSON.parse(localStorage.getItem('sa:' + r)); } catch { return null; } },
    set: (r, o) => localStorage.setItem('sa:' + r, JSON.stringify(o)),
    del: (r) => localStorage.removeItem('sa:' + r),
  };
  const rid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

  // ---------- connection + resume ----------
  socket.on('connect', () => { connected = true; joined = false; resuming = false; render(); });
  socket.on('disconnect', () => { connected = false; render(); });
  socket.on('session.snapshot', (nv) => {
    if (v && nv.heatId === v.heatId && nv.revision < v.revision) return;
    v = nv;
    if (v.me) joined = true;
    tryResume();
    render();
  });
  socket.on('kicked', ({ reason }) => {
    if (room()) store.del(room());
    joined = false;
    kicked = reason;
    socket.emit('snapshot.request'); // fetch the new room code
    render();
  });

  function tryResume() {
    if (joined || resuming || !v || !room()) return;
    const saved = store.get(room());
    if (!saved?.token) return;
    resuming = true;
    socket.emit('player.join', { resumeToken: saved.token }, (r) => {
      resuming = false;
      if (r?.ok) {
        joined = true;
        resendAll();
      } else store.del(room());
      render();
    });
  }
  function join(nickname) {
    if (sending) return;
    sending = true;
    joinErr = '';
    render();
    socket.timeout(5000).emit('player.join', { nickname }, (err, r) => {
      sending = false;
      if (err) joinErr = 'Server belum menjawab. Coba lagi.';
      else if (r.ok) {
        store.set(room(), { token: r.token, nickname: r.nickname });
        joined = true;
        kicked = null;
      } else {
        joinErr = {
          nameTaken: 'Nama itu sudah dipakai. Coba nama lain.',
          full: 'Kedelapan kursi sudah terisi. Tunggu grup berikutnya.',
          badName: 'Nama 1 sampai 12 huruf.',
          ended: 'Sesi ini sudah selesai.',
        }[r.status] || 'Belum bisa masuk: ' + r.status;
      }
      render();
    });
  }

  // ---------- answers: same submissionId on every retry, so a resend never counts twice ----------
  function submit(qid, value) {
    const d = (drafts[qid] ||= {});
    if (d.status === 'accepted' || d.status === 'sending') return;
    d.submissionId ||= rid();
    d.value = value;
    send(qid);
  }
  function send(qid) {
    const d = drafts[qid];
    d.status = 'sending';
    render();
    if (!connected || !joined) return (d.status = 'retry');
    socket.timeout(5000).emit('answer.submit', { questionId: qid, submissionId: d.submissionId, value: d.value }, (err, r) => {
      if (err || r.status === 'inactive') d.status = 'retry';
      else if (r.status === 'invalid') d.status = '';
      else d.status = r.status;
      if (r?.status === 'accepted') navigator.vibrate?.(25);
      render();
    });
  }
  function resendAll() {
    for (const [qid, d] of Object.entries(drafts)) if (d.status === 'retry') send(qid);
  }
  setInterval(() => connected && joined && resendAll(), 3000);

  // ---------- pieces ----------
  const wood = (inner, cls = '') => `<div class="wood ${cls}"><div class="board pad">${inner}</div></div>`;
  const myColor = () => PLAYER[v.me.seat];
  const resultText = (r) => (r.correct ? `Benar, urutan ${r.rank}` : r.value ? 'Belum tepat' : 'Tidak menjawab');

  // state: { value, bits }; prefix names the click action; done = { answer } shows the key instead of inputs
  function answerUi(q, state, prefix, done, locked = false) {
    if (q.kind === 'bits') {
      const n = q.width, bits = locked && state.value != null ? String(state.value).split('').map(Number) : state.bits || (state.bits = Array(n).fill(0));
      const sw = bits.map((b, i) => {
        return `<button type="button" class="bit" data-act="${prefix}-bit" data-i="${i}" aria-pressed="${!!b}" aria-label="Bit bobot ${2 ** (n - 1 - i)}" ${done || locked ? 'disabled' : ''}><span class="w">${2 ** (n - 1 - i)}</span><span class="v">${b}</span></button>`;
      }).join('');
      return `<p class="bit-hint">Ketuk angka untuk mengganti 0 atau 1.</p><div class="bits" role="group" aria-label="Susun ${n} bit">${sw}</div><p class="bit-readout" aria-live="polite"><span data-word="${prefix}">${bits.join('')}</span><span> = </span><b data-decimal="${prefix}">${parseInt(bits.join(''), 2)}</b></p>${done || locked ? '' : `<button class="btn wide" data-act="${prefix}-send">Kirim ${bits.join('')}</button>`}`;
    }
    const two = q.options.length === 2 && q.stim.type === 'dm';
    return `<div class="opts ${two ? 'two' : ''}">${q.options.map((o, i) => {
      let cls = state.value === o.id ? 'pick' : '';
      if (done && done.answer === o.id) cls = 'good';
      else if (done && state.value === o.id) cls = 'bad';
      if (o.label.length > 12) cls += ' long';
      return `<button class="opt ${prefix === 'q' ? 'wood' : 'flat'} ${cls}" style="--i:${i}" data-act="${prefix}-opt" data-id="${esc(o.id)}" aria-pressed="${state.value === o.id}" ${done || locked || state.value != null ? 'disabled' : ''}><span class="board${prefix === 'q' ? '' : ' chalk-box'}">${two ? '' : `<span class="k">${'ABCD'[i]}</span>`}<span class="lb">${esc(o.label)}</span></span></button>`;
    }).join('')}</div>`;
  }
  // Encoding already has real bit controls; do not duplicate its diagram on the phone.
  const graphHtml = (st) => (st.type === 'enc' ? '' : `<div class="qgraph">${Graphs[st.type](st, { w: 420, h: 230, small: true })}</div>`);
  const graphDetails = (st) => {
    const graph = graphHtml(st);
    return graph ? `<details class="stimulus"><summary>Lihat grafik</summary>${graph}</details>` : '';
  };
  // The HUD avatar is decorative; only the player's spotlight critter jumps.
  function hud(timerId) {
    return `<div class="hud">${SA.critterHtml(v.me.seat, mood(), 'ava')}
      <div class="who"><span><b>${esc(v.me.nickname)}</b></span>
        <span><b class="display">${v.me.score} poin</b> soal ${v.slot + 1}/${v.perRound}</span></div>
      ${timerId ? `<div class="timer" id="${timerId}"></div>` : ''}</div>`;
  }


  // Prof. Hertz's tip under the question: the same facts the projector shows, never the answer.
  function hint(q) {
    const st = q.stim, G = Graphs;
    if (st.type === 'quant') return `${st.bits} bit = ${2 ** st.bits} level, tiap interval ${G.num((st.max - st.min) / 2 ** st.bits / 1000)} V.`;
    if (st.type === 'quantBudget') return 'Error terbesar = Δ/2. Pilih bit paling hemat yang masih muat.';
    if (st.type === 'enc') return `${st.bits} bit: level dihitung dari 0 di bawah. Bobot terbesar di kiri.`;
    if (st.type === 'dm') return `Δ = ${G.num(st.delta)}. Bandingkan target dengan tangga sekarang.`;
    return v.round?.prof?.active || '';
  }
  const profHint = (text) => !text ? '' : `<div class="prof-hint"><img src="${SA.prof('point')}" alt="Prof. Hertz"><p class="bubble tail-left">${esc(text)}</p></div>`;
  // Your own critter standing on the floor at the bottom of the screen, acting out the current mood.
  const floor = (m = mood()) => `<div class="mascot-floor" aria-hidden="true">${SA.critterHtml(v.me.seat, m)}</div>`;

  // ---------- screens ----------
  const screens = {
    join() {
      const msg = kicked === 'host' ? 'Host mengosongkan kursimu. Duduk lagi kalau mau main.' : kicked === 'newHeat' ? 'Grup baru dimulai. Ketik nama untuk duduk.' : '';
      return `<div class="hero"><h1 class="display sticker" style="--c:var(--cream)">Signal Arena</h1>
          <div class="join-cast" aria-hidden="true">${['A', 'C', 'H'].map((seat) => SA.critterHtml(seat, 'idle')).join('')}</div>
          <p>Ketik namamu, lalu tekan Gabung.</p></div>
        <form id="joinForm" class="join-form" novalidate aria-busy="${sending}">
          ${msg ? `<p>${esc(msg)}</p>` : ''}
          <label class="field">Nama panggilan<input id="nick" name="nick" maxlength="12" autocomplete="nickname" autocapitalize="words" enterkeyhint="go" required aria-invalid="${!!joinErr}" ${joinErr ? 'aria-describedby="joinError"' : ''} value="${esc(joinDraft.nickname ?? store.get('last')?.nickname ?? '')}"></label>
          ${joinErr ? `<p id="joinError" class="err" role="alert">${esc(joinErr)}</p>` : ''}
          <button class="btn wide join-submit" ${sending || !connected ? 'disabled' : ''}>${sending ? 'Bergabung…' : connected ? 'Gabung' : 'Menyambung ke arena…'}</button>
        </form>`;
    },
    lobby() {
      return `<div class="wait">
        <p class="display seatno">Kursi ${v.me.seat}</p>
        <div class="spot">${SA.critterButton(v.me.seat, 'happy', 'big')}</div>
        <h1 class="display sticker chalk-text name" style="--c:${myColor()}">${esc(v.me.nickname)}</h1>
        <p class="display hold">Tunggu host mulai, ya!</p>
        <p class="seats">Set soal ${v.group}. ${v.seatsTaken.length} dari 8 kursi terisi</p>
      </div>`;
    },
    countdown() {
      return `<div class="cd" id="cd">3</div>`;
    },
    demo() {
      const r = v.round;
      const p = r.practice, ps = (practice[r.id] ||= {});
      const checked = ps.value != null;
      return `<section class="demo-intro"><p class="round-label">Ronde ${r.no} dari 5</p><h1 class="display">${esc(r.title)}</h1><p class="demo-lead">${esc(r.lead)}</p><p class="left" id="demoLeft"></p></section>
        ${wood(`<div class="practice-heading"><h2 class="display">Coba dulu</h2><span>Tidak dihitung</span></div>
          <p class="practice-prompt">${esc(p.prompt)}</p>${graphDetails(p.stim)}${answerUi(p, ps, 'pr', checked ? { answer: p.answer } : null)}
          ${checked ? `<p class="feedback">${ps.value === p.answer ? 'Benar! ' : `Kuncinya ${esc(p.answerLabel)}. `}${esc(p.explain)}</p>` : ''}`, 'practice-board')}${floor()}`;
    },
    question() {
      const q = v.question, qid = v.questionId;
      const d = (drafts[qid] ||= {});
      const locked = v.myAnswer || d.status === 'accepted' || d.status === 'alreadyLocked';
      const late = d.status === 'late' || d.status === 'stale';
      const pending = d.status === 'sending' || d.status === 'retry';
      const state = locked ? { ...d, value: v.myAnswer?.value ?? d.value } : d;
      const graph = graphDetails(q.stim);
      const answers = answerUi(q, state, 'q', null, !!locked || late || pending);
      return `${hud(locked ? null : 'qTimer')}
          <h2 class="display qprompt">${esc(q.prompt)}</h2>
          ${locked ? '' : profHint(hint(q))}
          ${graph}
          ${q.kind === 'bits' ? wood(answers, 'qwood') : answers}
          ${locked ? `<div class="locked lock-note" role="status">${SA.LOCK}<div><h2 class="display">Terkunci</h2><p>Jawabanmu aman. Hasilnya muncul di akhir ronde.</p></div></div>` : late ? '<p class="err" role="status">Waktu habis sebelum jawabanmu sampai. Tunggu hasil di akhir ronde.</p>' : pending ? `<p class="sending" role="status">${d.status === 'retry' ? 'Belum terkonfirmasi. Mencoba kirim lagi…' : 'Mengirim jawaban…'}</p>` : ''}
          ${floor()}`;
    },
    reveal() {
      const m = v.myRound;
      if (!m) return wood('<h2 class="display">Ronde selesai</h2>');
      const right = m.results.filter((r) => r.correct).length;
      const rows = m.results.map((r, i) => `<li style="--i:${i}">${r.correct ? SA.CHECK : SA.CROSS}<div><div class="ans">Soal ${i + 1}: ${resultText(r)}</div>
          <div class="why">${r.correct ? '' : `${r.valueLabel ? `Kamu ${esc(r.valueLabel)}, k` : 'K'}uncinya ${esc(r.answerLabel)}. `}${esc(r.explain)}</div></div><span class="pts">+${r.points}</span></li>`).join('');
      const earned = m.roundScore > 0;
      return `<section class="round-summary ${earned ? 'earned' : 'missed'}" aria-label="Hasil ronde ${v.roundIdx + 1}">
          <div class="big-stamp pop">${earned ? SA.CHECK : SA.CROSS}</div>
          <h1 class="round-score display sticker chalk-text" style="--c:${earned ? 'var(--good)' : 'var(--bad)'}">+<span data-count="${m.roundScore}">${m.roundScore}</span></h1>
          <p class="round-score-label">poin ronde ini</p>
          <div class="round-own"><div><h2 class="display">${right} dari ${m.results.length} benar</h2><p>Peringkat ${m.place ?? '–'}, ${v.me.score} poin total</p></div></div>
        </section>
        <details class="round-details"><summary>Pembahasan ${m.results.length} soal</summary><ul class="rows">${rows}</ul></details>${floor()}`;
    },
    standings() {
      const m = v.myRound;
      return wood(`<p class="muted" style="text-align:center">Klasemen ronde ${v.roundIdx + 1}</p><div class="place">#${m?.place ?? '–'}</div>
        <div class="total"><span>Poin ronde ini</span><b>${m?.roundScore ?? 0}</b></div><div class="total"><span>Total</span><b>${v.me.score}</b></div>
        <p class="muted">${v.roundIdx < 4 ? 'Ronde berikutnya sebentar lagi.' : 'Podium sebentar lagi!'}</p>`) + floor();
    },
    podium() {
      const f = v.final, me = f.me;
      const max = 25 * v.perRound * 5, top = Math.max(max, ...f.lanes.map((l) => l.total));
      const lanes = f.lanes.map((l) => {
        const w = Math.max(4, (l.total / top) * 100);
        return `<li class="${l.id === v.me.id ? 'mine' : ''}" style="--c:${PLAYER[l.seat]};--w:${w}%"><span class="pos display">${l.pos}</span><span class="nm sticker">${esc(l.nickname)}</span>
          <span class="bar"><i></i><span class="hd">${SA.critterHtml(l.seat, 'idle')}</span><b class="sc sticker">${l.total}</b></span></li>`;
      }).join('');
      const tb = v.tiebreak && !v.tiebreak.open ? v.tiebreak : null;
      const tbLine = tb ? `<p class="note">Soal seri: kamu ${tb.mine != null ? tb.mine + ' mV' : 'tidak menjawab'}, jawabannya ${tb.answer} mV.</p>` : f.tied && v.phase === 'podium' ? '<p class="note"><b>Kamu seri di podium.</b> Host bisa membuka soal seri.</p>' : '';
      const verdict = me.pos === 1 ? 'Kamu juara grup ini!' : me.pos <= 3 ? 'Kamu naik podium!' : v.phase === 'ended' ? 'Terima kasih sudah main!' : 'Skor akhir dari 5 ronde.';
      return `${me.pos <= 3 ? '<div class="rays"></div>' : ''}<div class="final">
        <p class="lbl">Kamu peringkat</p>
        <div class="rank"><span class="display sticker chalk-text big" style="--c:${me.pos === 1 ? 'var(--gold1)' : 'var(--cream)'}">${me.pos}</span><span class="display">dari ${f.lanes.length}</span></div>
        <p class="display verdict">${me.total} poin. ${verdict}</p>${tbLine}
        <div class="flag"><span class="display">${max}</span><svg viewBox="0 0 22 30" aria-hidden="true"><path d="M3 2v26" stroke="#1f1640" stroke-width="3" stroke-linecap="round"/><path d="M4 3l15 5.5L4 14z" fill="#ff5c8a" stroke="#1f1640" stroke-width="2" stroke-linejoin="round"/></svg></div>
        <ol class="flanes">${lanes}</ol>
      </div>${floor(me.pos <= 3 ? 'happy' : 'idle')}`;
    },
    tiebreak() {
      const tb = v.tiebreak;
      if (!tb) return wood('<h2 class="display">Soal seri</h2><p>Pemain yang seri di podium sedang menjawab. Lihat layar depan.</p>');
      if (tbDraft.idx !== tb.idx) Object.assign(tbDraft, { idx: tb.idx, value: '', status: '' });
      if (tb.mine != null) return wood(`<div class="locked">${SA.LOCK}<h2 class="display">Terkirim</h2><p>Jawabanmu: <b>${tb.mine} mV</b></p></div>`);
      return wood(`<div class="qhead"><div class="prompt">${esc(tb.prompt)}</div><div class="timer" id="tbTimer"></div></div>
        ${graphHtml(tb.stim)}
        <form id="tbForm" class="num"><input id="tbVal" inputmode="numeric" pattern="[0-9]*" aria-label="Jawaban dalam mV" value="${esc(tbDraft.value)}"><span>mV</span><button class="btn">Kirim</button></form>
        ${tbDraft.status ? `<p class="err">${esc(tbDraft.status)}</p>` : ''}`);
    },
  };
  screens.ended = screens.podium;
  screens.paused = () => wood('<h2 class="display">Jeda sebentar</h2><p>Host akan melanjutkan. Jangan tutup halaman ini.</p>') + floor('idle');

  // ---------- render: rebuild only when the markup changes, so timers and inputs survive lock-ins ----------
  function render() {
    const active = document.activeElement;
    const focus = active ? { element: active, id: active.id, act: active.dataset?.act, i: active.dataset?.i, option: active.dataset?.id, jump: active.dataset?.jump, start: active.selectionStart, end: active.selectionEnd } : null;
    const viewKey = `${v?.heatId ?? ''}:${joined ? v?.phase : 'join'}:${v?.roundIdx ?? ''}:${v?.questionId ?? ''}:${v?.tiebreak?.idx ?? ''}`;
    const sameView = lastView === viewKey;
    lastView = viewKey;
    const me = v?.me && joined;
    document.body.dataset.hue = v?.round && me && !['lobby', 'podium', 'ended', 'tiebreak'].includes(v.phase) ? v.round.hue : 'hub';
    document.body.dataset.screen = me && v ? v.phase : 'join';
    document.body.dataset.question = v?.questionId || '';
    SA.setHtml($('#top'), me && !['lobby', 'question', 'podium', 'ended'].includes(v.phase) ? `<span class="sticker who" style="--c:${myColor()}">${esc(v.me.nickname)}</span>
      <span class="dots">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < v.roundIdx || ['podium', 'ended', 'tiebreak'].includes(v.phase) ? 'done' : i === v.roundIdx && v.phase !== 'lobby' ? 'cur' : ''}"></i>`).join('')}</span>
      <span class="sticker score" style="--c:var(--cream)">${v.me.score}</span>` : '');

    let html = '';
    if (!me) html = connected && store.get(room() || '')?.token ? wood('<h2 class="display">Kembali ke kursimu…</h2>') : screens.join();
    else if (v) html = (screens[v.phase] || screens.lobby)();
    if (html !== lastHtml) {
      $('#app').innerHTML = html;
      lastHtml = html;
      afterRender();
    }
    SA.setHtml($('#me'), '');
    if (!sameView) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('#app').animate?.([{ opacity: 0.6, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    }
    if (sameView && focus && !focus.element.isConnected) {
      const replacement = focus.id ? document.getElementById(focus.id) : [...document.querySelectorAll('[data-act], [data-jump]')].find((el) => focus.act ? el.dataset.act === focus.act && el.dataset.i === focus.i && el.dataset.id === focus.option : focus.jump != null && el.dataset.jump === focus.jump);
      if (replacement && !replacement.disabled) {
        replacement.focus({ preventScroll: true });
        if (focus.start != null && replacement.setSelectionRange) replacement.setSelectionRange(focus.start, focus.end);
      }
    }
    overlay();
  }
  function patchBits(prefix, state) {
    document.querySelectorAll(`[data-act="${prefix}-bit"]`).forEach((button, i) => {
      button.setAttribute('aria-pressed', String(!!state.bits[i]));
      const digit = button.querySelector('.v');
      if (digit) digit.textContent = state.bits[i];
    });
    const word = document.querySelector(`[data-word="${prefix}"]`);
    const decimal = document.querySelector(`[data-decimal="${prefix}"]`);
    const send = document.querySelector(`[data-act="${prefix}-send"]`);
    if (word) word.textContent = state.bits.join('');
    if (decimal) decimal.textContent = parseInt(state.bits.join(''), 2);
    if (send) send.textContent = 'Kirim ' + state.bits.join('');
    // Keep the render cache in step without replacing controls, graph, avatar or timer.
    lastHtml = screens[v.phase]();
  }
  function mood() {
    const ph = v.phase;
    if (ph === 'question') return v.myAnswer || drafts[v.questionId]?.status === 'accepted' ? 'idle' : 'think';
    if (ph === 'reveal' || ph === 'standings') return (v.myRound?.roundScore ?? 0) > 0 ? 'happy' : 'sad';
    if (['podium', 'ended'].includes(ph)) return v.final?.me.pos <= 3 ? 'happy' : 'idle';
    if (ph === 'tiebreak') return 'think';
    return 'idle';
  }
  function afterRender() {
    if (!v || !joined) return;
    if (v.phase === 'question') SA.timer($('#qTimer'), v.deadline, v.deadline - v.opensAt);
    if (v.phase === 'tiebreak' && v.tiebreak) SA.timer($('#tbTimer'), v.tiebreak.deadline, Math.max(1000, v.tiebreak.deadline - SA.now()));
    if (v.phase === 'demo') SA.countdownText($('#demoLeft'), v.phaseEndsAt, (s) => (s ? `Ronde mulai dalam ${s} detik` : 'Ronde dimulai'));
    if (v.phase === 'countdown') SA.countdownText($('#cd'), v.phaseEndsAt, (s) => Math.max(1, s), true);
    document.querySelectorAll('#app [data-count]').forEach((el) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) el.textContent = (el.dataset.plus ? '+' : '') + el.dataset.count;
      else SA.countUp(el, +el.dataset.count, 420, 0);
    });
    if (v.phase === 'reveal' && buzzed !== v.round?.id) {
      buzzed = v.round?.id; // once per round, not on every re-render
      navigator.vibrate?.(v.myRound?.roundScore ? [30, 60, 30] : 60);
    }
  }
  function overlay() {
    let h = '';
    if (!connected && v) h = '<div class="cover"><div class="wood"><div class="board pad"><h2 class="display">Menyambung ulang…</h2><p>Jawabanmu aman. Halaman ini tersambung lagi sendiri.</p></div></div></div>';
    else if (v && joined && v.me && !v.hostOnline && !['lobby', 'ended'].includes(v.phase)) h = '<div class="banner">Layar host terputus. Tunggu sebentar.</div>';
    SA.setHtml($('#overlay'), h);
  }

  // ---------- input ----------
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'joinForm') {
      if (sending) return;
      const nick = $('#nick').value.trim();
      joinDraft.nickname = $('#nick').value;
      if (!nick) {
        joinErr = 'Isi nama dulu.';
        return render();
      }
      store.set('last', { nickname: nick });
      join(nick);
    }
    if (e.target.id === 'tbForm') {
      const val = $('#tbVal').value.trim();
      tbDraft.value = val;
      socket.emit('tiebreak.submit', { idx: v.tiebreak.idx, value: val === '' ? '' : Number(val) }, (r) => {
        tbDraft.status = r?.ok ? '' : { invalid: 'Isi angka mV, misalnya 250.', late: 'Waktu habis.', alreadyLocked: 'Jawabanmu sudah terkunci.' }[r?.status] || 'Belum terkirim.';
        render();
      });
    }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'tbVal') tbDraft.value = e.target.value;
    if (e.target.id === 'nick') joinDraft.nickname = e.target.value;
  });
  document.addEventListener('click', (e) => {
    const critter = e.target.closest('[data-jump]');
    if (critter) {
      critter.classList.remove('jump');
      void critter.offsetWidth;
      critter.classList.add('jump');
      return navigator.vibrate?.(10);
    }
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled || !v) return;
    const act = t.dataset.act;
    if (act.startsWith('pr-')) {
      const ps = practice[v.round.id];
      if (act === 'pr-opt') ps.value = t.dataset.id;
      if (act === 'pr-bit') {
        ps.bits[+t.dataset.i] ^= 1;
        return patchBits('pr', ps);
      }
      if (act === 'pr-send') ps.value = ps.bits.join('');
      return render();
    }
    if (v.phase !== 'question') return;
    const qid = v.questionId, d = (drafts[qid] ||= {});
    if (act === 'q-opt') {
      t.classList.add('sent');
      submit(qid, t.dataset.id);
    }
    if (act === 'q-bit') {
      d.bits[+t.dataset.i] ^= 1;
      patchBits('q', d);
    }
    if (act === 'q-send') submit(qid, d.bits.join(''));
  });
})();
