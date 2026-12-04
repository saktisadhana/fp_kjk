// Projector + host controls. Renders the server snapshot; never keeps score itself.
// /host is only served on loopback (the server redirects other machines to /screen), so the path decides the role.
(function () {
  const role = location.pathname === '/screen' ? 'screen' : 'host';
  const isHost = role === 'host';
  const socket = SA.connect(role);
  const { esc, PLAYER } = SA;
  const $ = (s) => document.querySelector(s);
  const SEAT_X = (i) => 120 + i * 171.4;
  let v = null, key = '', revealIdx = 0, revealTimer = null, connected = false, msgTimer = null;
  let link = null, remoteOpen = false, remoteTimer = null; // operator-phone pairing (laptop only)

  // ---------- fit the 1440×810 stage to the window ----------
  const fit = () => ($('#stage').style.transform = `translate(-50%, -50%) scale(${Math.min(innerWidth / 1440, innerHeight / 810)})`);
  fit();
  addEventListener('resize', fit);
  $('#bunting').innerHTML = SA.bunting(46);

  socket.on('connect', () => { connected = true; render(); });
  socket.on('disconnect', () => { connected = false; render(); });
  socket.on('operator.link', (l) => {
    if (remoteOpen && l.remotes > (link?.remotes || 0)) remoteOpen = false; // paired: take the QR off the projector
    link = l;
    if (v) render();
  });
  socket.on('session.snapshot', (nv) => {
    if (v && nv.heatId === v.heatId && nv.revision < v.revision) return; // stale
    if (!v || nv.phase !== v.phase || nv.roundIdx !== v.roundIdx) revealIdx = 0;
    v = nv;
    render();
  });

  // ---------- host commands ----------
  let cmdSeq = 0;
  function cmd(action, target) {
    if (!v || !isHost) return;
    if (target !== undefined && action === 'group') target = Number(target);
    socket.emit('host.command', { commandId: `${Date.now()}-${++cmdSeq}`, expectedRevision: v.revision, action, target }, (r) => {
      if (r && !r.ok) say({ stale: 'Layar baru berubah, tekan sekali lagi.', phase: 'Belum bisa di bagian ini.', empty: 'Belum ada pemain yang duduk.', noTie: 'Tidak ada seri di posisi 1 sampai 3.' }[r.status] || 'Ditolak: ' + r.status);
    });
  }
  function say(t) {
    $('#tbMsg').textContent = t;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => ($('#tbMsg').textContent = ''), 3500);
  }

  // ---------- small builders ----------
  const player = (id) => v.players.find((p) => p.id === id);
  const progress = (extra) => {
    const cur = v.roundIdx;
    const items = v.rounds.map((r, i) => {
      const dot = `<span class="dot ${i < cur ? 'done' : i === cur ? 'cur' : ''}">${i + 1}</span>`;
      return (i ? '<span class="dash"></span>' : '') + dot + (i === cur ? `<span class="topic">${esc(r.topic)}</span>` : '');
    });
    return `<div class="progress">${items.join('')}<span class="meta">${extra || ''}</span></div>`;
  };
  const hdr = (extra, right = '') =>
    `<div class="hdr">${progress(extra)}<div class="hdr-right">${v.pauseRequested ? '<span class="pause-note">Jeda setelah soal ini</span>' : ''}${isHost ? '<span class="keys">Jeda <kbd>Spasi</kbd> &nbsp; Lewati <kbd>N</kbd></span>' : ''}${right}</div></div>`;
  const wood = (inner, cls = '', style = '') => `<div class="wood ${cls}" style="${style}"><div class="board">${inner}</div></div>`;
  const sticker = (txt, color, cls = '') => `<span class="sticker ${cls}" style="--c:${color}">${esc(txt)}</span>`;
  const profImg = (pose, style) => `<div class="prof" style="${style}"><img src="${SA.prof(pose)}" alt="Prof. Hertz"></div>`;
  const bubble = (text, cls, style) => `<div class="bubble prof-bubble ${cls}" style="${style}">${esc(text)}</div>`;

  // ---------- note zone beside each graph ----------
  function note(st, q) {
    const G = Graphs;
    switch (st.type) {
      case 'nyquist': {
        if (st.fs) return [`${G.num(st.fs)} kS/s`, `cuma ${G.num(st.fs)} sampel tiap ms untuk sinyal ${G.num(st.comps[0])} kHz`];
        const fmax = Math.max(...st.comps);
        return [`${G.num(fmax)} kHz`, st.comps.length > 1 ? 'komponen paling cepat yang menentukan' : 'komponen paling cepat di sinyal ini'];
      }
      case 'quant': {
        const L = 2 ** st.bits, D = (st.max - st.min) / L / 1000;
        return [`${st.bits} bit`, `${L} level, tiap interval ${G.num(D)} V`];
      }
      case 'quantBudget': return [`maks ${G.num(st.maxErr / 1000)} V`, 'Error terbesar = Δ/2. Pilih bit paling hemat yang masih muat.'];
      case 'enc': return [`${st.bits} bit`, `${2 ** st.bits} level, dihitung dari 0 di bawah. Bobot terbesar di kiri.`];
      case 'dm': return [`Δ = ${G.num(st.delta)}`, 'Bandingkan target dengan tangga sekarang, bukan dengan target sebelumnya.'];
      case 'mulaw': return [null, (q.options || []).map((o, i) => `<b>${'AB'[i]}</b> ${esc(o.label)}`).join('<br>')];
    }
    return [null, ''];
  }
  const graph = (st, opts = {}) => Graphs[st.type](st, opts);
  function noteHtml(st, q) {
    const [fact, txt] = note(st, q);
    return `<div class="note">${fact ? `<div class="fact">${esc(fact)}</div>` : ''}<div class="txt">${txt}</div></div>`;
  }

  // ---------- screens ----------
  const screens = {
    lobby() {
      const free = 8 - v.players.length;
      return `
        <div class="lobby-title rise">Signal Arena</div>
        <div class="lobby-sub">Pindai QR pakai kamera HP, ketik nama, selesai.</div>
        <div class="lobby-act">${isHost ? `<button class="btn" data-cmd="start" ${v.players.length ? '' : 'disabled'}>Mulai permainan</button>` : ''}<span id="seatCount">${v.players.length} dari 8 kursi terisi</span></div>
        <div class="lobby-sets"><span class="set-label">Set soal</span>${isHost ? `<div class="set-buttons" role="group" aria-label="Pilih set soal">${[1, 2, 3].map((n) => `<button class="btn cream" data-cmd="group" data-target="${n}" aria-pressed="${v.group === n}">Set ${n}</button>`).join('')}</div>` : `<strong>Set ${v.group}</strong>`}<p>Soal yang sama untuk semua pemain. 5 ronde, ${5 * v.perRound} soal, sekitar 10 menit.</p></div>
        <div class="qr">${wood(`<div class="code">${v.qrSvg}</div><div class="url">${esc(v.joinUrl.replace(/^https?:\/\//, ''))}</div><div class="room">${free ? 'Wi-Fi sama dengan laptop. Tidak terbuka? Nyalakan hotspot laptop.' : 'Kursi penuh'}</div>`)}</div>`;
    },
    countdown() {
      return `<div class="big"><div class="n pop" id="cdNum">3</div><div class="s">Bersiap! Ronde 1 sebentar lagi.</div></div>`;
    },
    demo() {
      const r = v.round;
      return `${hdr(`${v.perRound} soal`)}
        <div class="intro-title pop">${esc(r.title)}</div>
        <div class="intro-lead">${esc(r.lead)}</div>
        <div class="intro-pick">Coba soal latihan di HP-mu</div>
        <div class="score-guide">${wood('<span class="nm">25, 18, 11, 5 poin</span><span class="pt">Benar tercepat: ke-1, 2, 3, sisanya</span>', 'pts')}</div>
        <div class="intro-go">${isHost ? '<button class="btn" data-cmd="skip">Mulai ronde</button>' : ''}<span id="demoLeft"></span></div>
        ${bubble(r.prof.intro, 'tail-down near-right', 'left:1010px;top:250px;width:360px')}
        ${profImg('point', 'left:1185px;top:496px;width:190px')}
        ${r.id === 'mul' ? '<div class="audio-chip" id="audioChip" hidden></div>' : ''}`;
    },
    question() {
      const q = v.question, st = q.stim;
      return `${hdr(`soal ${v.slot + 1}/${v.perRound}`, '<div class="timer" id="qTimer"></div>')}
        <div class="title">${esc(q.prompt)}</div>
        <div class="board-at" style="left:150px;top:168px;width:1140px;height:336px">
          ${wood(`<div class="board-in"><div class="graph">${graph(st, { w: 760, h: 270 })}</div>${noteHtml(st, q)}</div>`, '', 'height:100%')}
        </div>
        ${prevChip()}`;
    },
    reveal() {
      const list = v.reveal || [];
      if (!list.length) return hdr('');
      const res = list[Math.min(revealIdx, list.length - 1)];
      const sed = res.q, st = sed.stim;
      const anyWrong = res.perPlayer.some((p) => p.value && !p.correct);
      const opts = { w: st.type === 'mulaw' ? 760 : 560, h: 270 }; // µ-law's legend needs its full width
      if (st.type === 'nyquist' && !st.fs) {
        const thr = 2 * Math.max(...st.comps);
        const lows = st.options.filter((x) => x <= thr);
        opts.reveal = { good: st.key, bad: lows.length ? Math.max(...lows) : null };
      } else if (st.type === 'nyquist') opts.reveal = {};
      if (st.type === 'quant' || st.type === 'quantBudget') opts.reveal = true;
      if (st.type === 'enc') opts.bits = sed.answer;
      if (st.type === 'dm') opts.reveal = { wrong: anyWrong };
      return `${hdr(`soal ${res.slot + 1}/${v.perRound}`, '<div class="timer" id="rTimer"></div>')}
        <div class="title" style="right:520px;left:70px;text-align:left;font-size:30px;line-height:1.15">${esc(sed.prompt)}</div>
        <div class="board-at" style="left:60px;top:164px;width:940px;height:344px">
          ${wood(`<div class="board-in"><div class="graph">${graph(st, opts)}</div><div class="note rv${st.type === 'mulaw' ? ' slim' : ''}"><ul class="legend">${revealLegend(st, sed, res, anyWrong)}</ul></div></div>`, '', 'height:100%')}
        </div>
        <div class="burst pop" style="left:1025px;top:100px;width:290px;height:290px">${burstSvg()}<b style="font-size:${burstSize(sed.answerLabel)}px">${esc(sed.answerLabel)}</b></div>
        <div class="slotnav" style="right:490px">${list.map((_, i) => `<i class="${i === revealIdx ? 'on' : ''}"></i>`).join('')}</div>
        ${v.round.id === 'mul' ? '<div class="audio-chip" id="audioChip" hidden></div>' : ''}`;
    },
    standings() {
      const st = v.standings || [];
      const lead = st[0], second = st[1];
      let line = 'Belum ada poin. Ronde berikutnya pasti lebih seru!';
      if (lead && lead.roundScore > 0) {
        const n1 = player(lead.id).nickname;
        if (second && second.roundScore === lead.roundScore) line = `${n1} dan ${player(second.id).nickname} sama kuat!`;
        else if (second) line = `${n1} memimpin! ${player(second.id).nickname} cuma tertinggal ${lead.roundScore - second.roundScore} poin.`;
        else line = `${n1} memimpin ronde ini!`;
      }
      const next = v.roundIdx < 4 ? `Buka ronde ${v.roundIdx + 2}` : 'Lihat podium';
      return `${hdr(`${v.perRound} soal selesai`)}
        <div class="display" style="position:absolute;left:70px;top:96px;font-size:44px">Klasemen ronde ${v.roundIdx + 1}</div>
        ${lanes(st.map((x) => ({ id: x.id, score: x.roundScore })), { left: 60, top: 168, width: 1060, rowH: 62, max: 25 * v.perRound })}
        ${isHost ? `<button class="btn" data-cmd="skip" style="position:absolute;left:1160px;top:200px;font-size:20px">${next}</button>` : ''}
        ${bubble(line, 'tail-down near-right', 'left:1150px;top:300px;width:270px;font-size:19px')}
        ${profImg('cheer', 'left:1230px;top:507px;width:180px')}`;
    },
    podium() {
      const pod = v.podium, r = pod.ranked;
      const nick = (i) => (r[i] ? player(r[i].id).nickname : '');
      const tieTop = r[1] && r[1].pos === 1;
      const ribbon = tieTop ? 'Seri di puncak!' : `${nick(0)} juara!`;
      let line = tieTop ? 'Wah, seri di puncak! Kita butuh soal seri.' : `Selamat, ${nick(0)}!` + (r[2] ? ` ${nick(1)} dan ${nick(2)} juga hebat.` : '');
      if (v.phase === 'ended') line = 'Terima kasih sudah main! Sampai jumpa di arena.';
      const tb = v.tiebreak && !v.tiebreak.open ? v.tiebreak : null;
      const slots = [[0, 'p1', 270, 250], [1, 'p2', 30, 180], [2, 'p3', 510, 140]];
      const blocks = slots.filter(([i]) => r[i]).map(([i, cls, x, h]) => {
        const p = player(r[i].id);
        const tbv = tb && tb.values.find((y) => y.playerId === p.id);
        const tbLine = tb && tb.players.includes(p.id) ? `<span class="tied">${tbv ? `soal seri: ${tbv.value} mV` : 'soal seri: tidak menjawab'}</span>` : pod.ties.includes(p.id) ? '<span class="tied">Seri</span>' : '';
        return `<div class="pblock ${cls}" style="left:${x}px;height:${h}px">${r[i].pos}</div>
          <div class="pwho rise" style="left:${x}px;bottom:${h + 6}px">${sticker(p.nickname, PLAYER[p.seat], 'nm')}<span class="sticker sc chalk-text" style="--c:${r[i].pos === 1 ? 'var(--gold1)' : 'var(--cream)'}" data-count="${r[i].total}">${r[i].total}</span>${SA.critterButton(p.seat, i === 0 && !tieTop ? 'happy' : 'idle')}${tbLine}</div>`;
      }).join('');
      const confetti = tieTop ? '' : Array.from({ length: 26 }, (_, i) => {
        const c = Object.values(PLAYER)[i % 8];
        return `<i class="confetti" style="left:${(i * 53) % 820}px;top:${-40 - ((i * 37) % 200)}px;background:${c};animation-duration:${4 + (i % 5)}s;animation-delay:${-(i % 7)}s"></i>`;
      }).join('');
      const rest = r.slice(3).map((x) => ({ id: x.id, score: x.total, pos: x.pos }));
      return `<div class="rays" style="left:450px;top:420px"></div>
        <div style="position:absolute;left:70px;top:0;width:820px;height:700px;overflow:hidden;pointer-events:none">${confetti}</div>
        <div class="ribbon"><span>${esc(ribbon)}</span></div>
        <div class="pod-sub">Skor akhir dari 5 ronde. Maksimal ${25 * v.perRound * 5}.</div>
        <div class="podium">${blocks}</div>
        ${rest.length ? lanes(rest, { left: 880, top: 250, width: 500, rowH: 66, max: 25 * v.perRound * 5, compact: true }) : ''}
        ${bubble(line, 'tail-right', 'left:920px;top:40px;width:310px;font-size:19px')}
        ${profImg(tieTop && v.phase !== 'ended' ? 'shocked' : 'cheer', 'left:1260px;top:16px;width:140px')}
        ${isHost ? `<div style="position:absolute;left:880px;top:604px;display:flex;gap:12px">${pod.canTiebreak ? '<button class="btn" data-cmd="tiebreak" style="font-size:20px">Soal seri</button>' : ''}<button class="btn cream" data-cmd="newHeat" style="font-size:20px">Grup baru</button></div>` : ''}`;
    },
    tiebreak() {
      const tb = v.tiebreak;
      return `<div class="hdr"><div class="progress"><span class="topic" style="font-size:24px">Soal seri untuk posisi 1 sampai 3</span></div><div class="hdr-right"><div class="timer" id="tbTimer"></div></div></div>
        <div class="title">${esc(tb.prompt)}</div>
        <div class="board-at" style="left:150px;top:168px;width:1140px;height:336px">
          ${wood(`<div class="board-in"><div class="graph">${graph(tb.stim, { w: 760, h: 270 })}</div><div class="note"><div class="fact">mV</div><div class="txt">Paling dekat dengan jawaban yang menang. Tidak menjawab berarti paling jauh.</div></div></div>`, '', 'height:100%')}
        </div>`;
    },
    pausedBase() {
      return v.round ? hdr('') + `<div class="intro-title" style="top:150px">${esc(v.round.title)}</div>` : '<div class="lobby-title">Signal Arena</div>';
    },
  };
  screens.ended = screens.podium;

  function revealLegend(st, sed, res, anyWrong) {
    const G = Graphs, items = [];
    if (st.type === 'nyquist' && !st.fs) {
      const thr = 2 * Math.max(...st.comps);
      const lows = st.options.filter((x) => x <= thr), bad = lows.length ? Math.max(...lows) : null;
      items.push(`<li><i class="good"></i>${G.num(st.key)} kS/s: bentuk sinyal tertangkap</li>`);
      if (bad) {
        const f = Math.max(...st.comps), m = f % bad, fa = m <= bad / 2 ? m : bad - m;
        items.push(`<li><i class="bad"></i>${G.num(bad)} kS/s: terlalu jarang</li><li><i class="dash"></i>terbaca sebagai ${G.num(fa)} kHz</li>`);
      }
    } else if (st.type === 'nyquist') items.push(`<li><i class="bad"></i>sampel ${G.num(st.comps[0])} kHz di ${G.num(st.fs)} kS/s</li><li><i class="dash"></i>terdengar ${esc(sed.answerLabel)}</li>`);
    else if (st.type === 'dm') items.push(`<li><i class="good"></i>langkah yang benar</li>${anyWrong ? '<li><i class="dash"></i>arah yang salah</li>' : ''}`);
    items.push(`<li>${esc(sed.explain)}</li>`);
    items.push(`<li><b>${res.perPlayer.filter((p) => p.correct).length} dari ${res.perPlayer.length} benar</b></li>`);
    if (res.wrong >= 4) items.push(`<li>${esc(SA.fill(v.round.prof.manyWrong, { n: res.wrong }))}</li>`);
    return items.join('');
  }
  const burstSize = (label) => (label.length <= 8 ? 52 : label.length <= 14 ? 38 : label.length <= 20 ? 30 : 26);
  function burstSvg() {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, r = i % 2 ? 128 : 160;
      pts.push(`${(165 + Math.cos(a) * r).toFixed(1)},${(165 + Math.sin(a) * r).toFixed(1)}`);
    }
    return `<svg viewBox="0 0 330 330"><defs><linearGradient id="burstFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5c955"/><stop offset="1" stop-color="#e8a640"/></linearGradient></defs><polygon points="${pts.join(' ')}" fill="url(#burstFill)" stroke="#1f1640" stroke-width="6" stroke-linejoin="round"/></svg>`;
  }
  function prevChip() {
    const last = v.last;
    if (!last || last.questionId === v.questionId) return '';
    return `<div class="prev">Soal ${last.slot + 1}: jawaban <b>${esc(last.q.answerLabel)}</b><span class="ok">${last.perPlayer.filter((p) => p.correct).length} dari ${last.perPlayer.length} benar</span></div>`;
  }
  // Score lanes racing toward a flag (25 × questions per round, × 5 for the session).
  function lanes(rows, { left, top, width, rowH, max, compact }) {
    const posW = 46, trackX = posW + 14, trackW = width - trackX - 100;
    const out = rows.map((row, idx) => {
      const p = player(row.id), c = PLAYER[p.seat];
      const pos = row.pos ?? 1 + rows.filter((x) => x.score > row.score).length;
      const medal = ['', 'gold', 'silver', 'bronze'][pos] || '';
      const fx = Math.max(22, Math.min(1, row.score / max) * trackW);
      return `<div class="lane ${compact ? 'compact' : ''}" style="--i:${idx};height:${rowH}px;grid-template-columns:${posW}px ${trackW}px;column-gap:14px">
          <span class="pos ${medal}">${pos}</span>
          <div class="runner"><span class="who">${sticker(p.nickname, c)}</span>
          <div class="track"><span class="fill" style="--c:${c};width:${fx}px"></span>
            <span class="head" style="left:${fx}px"><span class="critter"><img src="${SA.critter(p.seat, 'idle')}" width="320" height="320" alt=""></span></span>
            <span class="score sticker chalk-text" style="--c:${c};left:${fx + 30}px" data-count="${row.score}">${row.score}</span></div></div>
        </div>`;
    }).join('');
    const fx = left + trackX + trackW;
    return `<div class="flag" style="left:${fx - 3}px;top:${top - 38}px"><svg viewBox="0 0 22 30" aria-hidden="true"><path d="M3 2v26" stroke="#1f1640" stroke-width="3" stroke-linecap="round"/><path d="M4 3l15 5.5L4 14z" fill="#ff5c8a" stroke="#1f1640" stroke-width="2" stroke-linejoin="round"/></svg>${max}</div><div class="finish" style="left:${fx}px;top:${top - 8}px;height:${rows.length * rowH + 8}px"></div>
      <div class="lanes" style="left:${left}px;top:${top}px;width:${width}px">${out}</div>`;
  }

  // ---------- seats on the floor ----------
  // One persistent element per seat: a lock-in animates that seat only, and critter <img>s are
  // patched by src instead of being re-created (re-creating them makes critters blink).
  const seatEls = {}, seen = new Set();
  let lockedQ = null, lockedSet = new Set();
  const replay = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  function seatEl(s, i) {
    if (!seatEls[s]) {
      const el = document.createElement('div');
      el.className = 'seat';
      el.style.left = SEAT_X(i) + 'px';
      el.dataset.seat = s;
      el.innerHTML = '<div class="mark"></div><div class="body"></div>';
      $('#seats').append(el);
      seatEls[s] = el;
    }
    return seatEls[s];
  }

  function seats() {
    const hide = !v || ['demo', 'standings', 'podium', 'ended'].includes(v.phase); // the professor owns the floor on these
    $('#seats').hidden = hide;
    if (hide) return;
    const bySeat = Object.fromEntries(v.players.map((p) => [p.seat, p]));
    const res = v.phase === 'reveal' && v.reveal?.length ? v.reveal[Math.min(revealIdx, v.reveal.length - 1)] : null;
    const tb = v.phase === 'tiebreak' ? v.tiebreak : null;
    if (v.questionId !== lockedQ) {
      lockedQ = v.questionId;
      lockedSet = new Set(v.players.filter((p) => p.locked).map((p) => p.id));
    }
    'ABCDEFGH'.split('').forEach((s, i) => {
      const el = seatEl(s, i), p = bySeat[s], markEl = el.firstChild, body = el.lastChild;
      if (!p) {
        el.hidden = v.phase !== 'lobby';
        el.classList.add('empty');
        el.classList.remove('dim', 'thinking');
        SA.setHtml(markEl, '');
        SA.setHtml(body, `<div class="ring">${s}</div>`);
        return;
      }
      el.hidden = false;
      el.classList.remove('empty');
      let mark = '', mood = 'idle', dim = false;
      if (v.phase === 'question') {
        mark = (p.locked ? `<span class="pop">${SA.LOCK}</span>` : '<span class="q">?</span>');
        mood = p.locked ? 'idle' : 'think';
      } else if (res) {
        const r = res.perPlayer.find((y) => y.playerId === p.id);
        if (r) {
          const word = v.round.id === 'enc' && r.value ? `<span class="word">${esc(r.value)} = ${parseInt(r.value, 2)}</span>` : '';
          const pts = r.correct ? `#${r.rank} +${r.points}` : `+${r.points}`;
          mark = `<span class="res pop" style="animation-delay:${i * 70}ms">${word}${r.correct ? SA.CHECK : SA.CROSS}<span class="sticker pts chalk-text">${pts}</span></span>`;
          mood = r.correct ? 'happy' : 'sad';
          dim = !r.correct && !r.points;
        }
      } else if (tb) {
        const on = tb.players.includes(p.id);
        dim = !on;
        mark = on ? (tb.answered.includes(p.id) ? SA.LOCK : '<span class="q">?</span>') : '';
      }
      el.classList.toggle('dim', dim);
      el.classList.toggle('thinking', mood === 'think');
      el.classList.toggle('cheer', mood === 'happy');
      const kick = v.phase === 'lobby' && isHost ? `<button class="kick" data-kick="${esc(p.id)}" aria-label="Kosongkan kursi ${esc(p.nickname)}">×</button>` : '';

      SA.setHtml(markEl, mark);
      SA.setHtml(body, `${SA.critterButton(p.seat, 'idle')}${p.online ? '' : '<span class="off" title="Terputus"></span>'}${sticker(p.nickname, PLAYER[p.seat], 'name')}${kick}`);
      const img = body.querySelector('.critter img'), src = SA.critter(p.seat, mood);
      if (img.getAttribute('src') !== src) img.src = src;
      el.style.setProperty('--d', `${-i * 0.37}s`); // breathing out of step
      if (!seen.has(p.id)) {
        seen.add(p.id);
        if (v.phase === 'lobby') replay(el, 'land');
      }
      if (v.phase === 'question' && p.locked && !lockedSet.has(p.id)) {
        lockedSet.add(p.id);
        replay(el, 'hop');
      }
    });
  }

  // ---------- spotlight on the moment's character ----------
  function spotlight() {
    const hero = $('#hero'), pool = $('#heroPool');
    let x = null;
    if (v.phase === 'lobby' && v.players.length) x = SEAT_X('ABCDEFGH'.indexOf(v.players.map((p) => p.seat).sort().at(-1)));
    else if (v.phase === 'demo') x = 1280;
    else if (v.phase === 'reveal' && v.reveal?.length) {
      const res = v.reveal[Math.min(revealIdx, v.reveal.length - 1)];
      const first = res.perPlayer.find((r) => r.rank === 1);
      if (first) x = SEAT_X('ABCDEFGH'.indexOf(player(first.playerId).seat));
    } else if (['podium', 'ended'].includes(v.phase)) x = 450;
    else if (v.phase === 'standings') x = 1320;
    hero.style.opacity = x === null ? 0 : 0.85;
    pool.style.opacity = x === null ? 0 : 0.9;
    if (x !== null) {
      hero.style.left = x - 180 + 'px';
      pool.style.left = x - 150 + 'px';
    }
  }

  // ---------- overlay: pause, connection ----------
  function overlay() {
    let h = '';
    if (!connected) h += '<div class="banner">Server terputus. Menyambung ulang…</div>';
    if (remoteOpen && link) {
      h += `<div class="paused remote-card">${wood(`<div class="code">${link.svg}</div><div><h2>Remote HP</h2>
        <p>Pindai dengan HP operator. QR ini hanya berlaku sekali, lalu otomatis diganti.</p>
        <p><b>${link.remotes ? `${link.remotes} HP operator terhubung` : 'Belum ada HP operator'}</b></p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-cmd="local:remoteClose">Tutup</button>${link.remotes ? '<button class="btn cream" data-cmd="local:revoke">Putuskan semua</button>' : ''}</div></div>`)}</div>`;
    }
    if (v && v.phase === 'paused') {
      h += `<div class="paused">${wood(`<img src="${SA.prof('think')}" alt=""><div><h2>Jeda</h2><p>Lanjut kalau semua HP sudah siap.${v.resumeTo === 'open' ? ' Soal berikutnya dibuka dengan waktu penuh.' : ''}</p>${isHost ? '<button class="btn" data-cmd="resume">Lanjut</button>' : ''}</div>`)}</div>`;
    }
    SA.setHtml($('#overlay'), h);
  }

  // ---------- toolbar (host only) ----------
  function toolbar() {
    const tb = $('#toolbar');
    tb.hidden = !isHost;
    if (!isHost) return;
    const b = (label, action, cls = 'cream') => `<button class="btn ${cls}" data-cmd="${action}">${label}</button>`;
    const ph = v.phase, out = [];
    if (ph === 'lobby') out.push(b('Tes suara', 'local:chime'));
    if (['countdown', 'demo', 'reveal', 'standings'].includes(ph)) out.push(b('Lewati <kbd>N</kbd>', 'skip'));
    if (['countdown', 'demo', 'question', 'reveal', 'standings'].includes(ph)) out.push(b(v.pauseRequested ? 'Batal jeda' : 'Jeda <kbd>Spasi</kbd>', 'pause'));
    if (ph === 'paused') out.push(b('Lanjut <kbd>Spasi</kbd>', 'resume', ''));
    if (v.round && v.round.id === 'mul' && ['demo', 'reveal'].includes(ph)) out.push(b('Putar contoh µ-law', 'local:mulaw'));
    if (ph === 'podium') out.push(b('Akhiri sesi', 'end'));
    if (!['lobby', 'podium', 'ended'].includes(ph)) out.push(b('Hentikan game', 'stop'));
    out.push(b(link?.remotes ? `Remote HP (${link.remotes})` : 'Remote HP', 'local:remote'));
    out.push(b('Layar penuh <kbd>F</kbd>', 'local:full'));
    SA.setHtml($('#tbButtons'), out.join(''));
  }

  // ---------- render ----------
  function screenKey() {
    if (v.phase === 'paused' && key) return key; // keep the frozen screen under the pause card
    const extra = v.phase === 'reveal' ? revealIdx : ['podium', 'ended', 'tiebreak'].includes(v.phase) ? JSON.stringify([v.podium?.ranked.map((r) => r.id + r.pos + r.total), v.podium?.canTiebreak, v.tiebreak?.open, v.tiebreak?.idx]) : '';
    return [v.heatId, v.phase, v.roundIdx, v.questionId, v.lastQid, v.group, v.phase === 'lobby' ? v.joinUrl : '', extra].join('|');
  }
  function render() {
    if (!v) return overlay();
    document.body.dataset.screen = v.phase;
    document.body.dataset.hue = v.round && !['lobby', 'podium', 'ended', 'tiebreak'].includes(v.phase) ? v.round.hue : 'hub';
    const k = screenKey();
    if (k !== key) {
      const focused = document.activeElement;
      const focusCmd = focused?.dataset?.cmd, focusTarget = focused?.dataset?.target;
      key = k;
      $('#screen').innerHTML = (screens[v.phase] || screens.pausedBase)();
      if (focusCmd) document.querySelector(`#screen [data-cmd="${CSS.escape(focusCmd)}"]${focusTarget ? `[data-target="${CSS.escape(focusTarget)}"]` : ''}`)?.focus();
      afterRender();
    } else patch();
    seats();
    spotlight();
    overlay();
    toolbar();
  }
  function afterRender() {
    clearInterval(revealTimer);
    if (v.phase === 'question') SA.timer($('#qTimer'), v.deadline, v.deadline - v.opensAt);
    if (v.phase === 'reveal' && v.phaseEndsAt) {
      SA.timer($('#rTimer'), v.phaseEndsAt, Math.max(1000, v.phaseEndsAt - SA.now()));
      // walk q1..q4 across the reveal time; arrow keys take over
      const n = (v.reveal || []).length;
      const each = Math.max(1500, (v.phaseEndsAt - SA.now()) / Math.max(1, n - revealIdx));
      revealTimer = setInterval(() => {
        if (revealIdx < n - 1) {
          revealIdx++;
          render();
        } else clearInterval(revealTimer);
      }, each);
    }
    if (v.phase === 'tiebreak') SA.timer($('#tbTimer'), v.tiebreak.deadline, Math.max(1000, v.tiebreak.deadline - SA.now()));
    if (v.phase === 'demo') SA.countdownText($('#demoLeft'), v.phaseEndsAt, (s) => `Ronde mulai dalam ${s} detik`);
    if (v.phase === 'countdown') SA.countdownText($('#cdNum'), v.phaseEndsAt, (s) => Math.max(1, s), true);
    document.querySelectorAll('#screen [data-count]').forEach((el, i) => SA.countUp(el, +el.dataset.count, 900, 250 + i * 80));
  }
  function patch() {
    const c = $('#seatCount');
    if (c) c.textContent = `${v.players.length} dari 8 kursi terisi`;
    const start = document.querySelector('[data-cmd="start"]');
    if (start) start.disabled = !v.players.length;
  }

  // ---------- input ----------
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-jump]');
    if (c) return replay(c.closest('.seat, .pwho'), 'jump');
    const t = e.target.closest('[data-cmd],[data-kick]');
    if (!t || !isHost) return;
    if (t.dataset.kick) return cmd('kick', t.dataset.kick);
    const a = t.dataset.cmd;
    if (a === 'local:full') return fullscreen();
    if (a === 'local:chime') return Sound.chime();
    if (a === 'local:mulaw') return Sound.mulaw();
    if (a === 'local:remote' || a === 'local:remoteClose') {
      remoteOpen = a === 'local:remote';
      clearTimeout(remoteTimer);
      if (remoteOpen) remoteTimer = setTimeout(() => { remoteOpen = false; render(); }, 60000); // never left up on the projector
      return render();
    }
    if (a === 'local:revoke') {
      if (confirm('Putuskan semua HP operator? Mereka harus memindai QR baru.')) socket.emit('operator.revoke');
      return;
    }
    if (a === 'stop' && !confirm('Hentikan game sekarang? Skor saat ini langsung jadi podium.')) return;
    if (a === 'newHeat' && !confirm('Mulai grup baru? Hasil grup ini tetap tersimpan, layar kembali ke lobi.')) return;
    cmd(a, t.dataset.target);
  });
  $('#tbToggle').addEventListener('click', () => {
    const tb = $('#toolbar');
    tb.classList.toggle('folded');
    $('#tbToggle').setAttribute('aria-expanded', String(!tb.classList.contains('folded')));
  });
  document.addEventListener('keydown', (e) => {
    if (!v || !isHost || e.target.closest('input,textarea,button,summary,a')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      cmd(v.phase === 'paused' ? 'resume' : 'pause');
    } else if (e.key === 'n' || e.key === 'N') cmd('skip');
    else if (e.key === 'f' || e.key === 'F') fullscreen();
    else if (v.phase === 'reveal' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      clearInterval(revealTimer);
      revealIdx = Math.max(0, Math.min((v.reveal || []).length - 1, revealIdx + (e.key === 'ArrowRight' ? 1 : -1)));
      render();
    }
  });

  // ---------- sound: the laptop speaker is the only one in the room ----------
  const Sound = (() => {
    let ctx = null;
    const ac = () => (ctx ||= new AudioContext());
    function play(samples, rate, at) {
      const c = ac(), buf = c.createBuffer(1, samples.length, rate);
      buf.getChannelData(0).set(samples);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(c.destination);
      src.start(at);
      return at + samples.length / rate;
    }
    function chime() {
      const c = ac(), rate = c.sampleRate, n = Math.floor(rate * 0.8), s = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / rate, second = t >= 0.3, t0 = second ? t - 0.3 : t;
        s[i] = 0.35 * Math.sin(2 * Math.PI * (second ? 880 : 660) * t) * Math.exp(-5 * t0);
      }
      play(s, rate, c.currentTime + 0.05);
      say('Tes suara diputar. Terdengar sampai belakang?');
    }
    // A voice-like source swinging from whisper to shout, then 4-bit linear and 4-bit µ-law copies of it.
    function mulaw() {
      const c = ac(), rate = 16000, n = Math.floor(rate * 2.2), src = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / rate, syl = Math.floor(t / 0.275);
        const loud = [0.04, 0.08, 0.9, 0.05, 0.6, 0.03, 0.95, 0.07][syl % 8];
        const env = Math.sin(Math.PI * ((t % 0.275) / 0.275)) ** 2;
        const f0 = 130 + 25 * Math.sin(2 * Math.PI * 1.3 * t);
        let x = 0;
        for (let h = 1; h <= 12; h++) x += (Math.sin(2 * Math.PI * f0 * h * t) * Math.exp(-Math.abs(h * f0 - (syl % 2 ? 700 : 1100)) / 500)) / h;
        src[i] = 0.5 * loud * env * x;
      }
      const M = 7, mu = 255; // 4 bit: sign + 7 magnitude steps
      const lin = src.map((x) => Math.round(Math.max(-1, Math.min(1, x)) * M) / M);
      const mul = src.map((x) => {
        const y = Math.round((Math.log(1 + mu * Math.min(1, Math.abs(x))) / Math.log(1 + mu)) * M) / M;
        return Math.sign(x) * ((Math.pow(1 + mu, y) - 1) / mu);
      });
      const chip = () => $('#audioChip');
      let t = c.currentTime + 0.1;
      for (const [label, s] of [['Asli', src], ['Linear 4 bit', lin], ['µ-law 4 bit', mul]]) {
        setTimeout(() => chip() && Object.assign(chip(), { hidden: false, textContent: 'Sedang diputar: ' + label }), (t - c.currentTime) * 1000);
        t = play(s, rate, t) + 0.45;
      }
      setTimeout(() => chip() && (chip().hidden = true), (t - c.currentTime) * 1000);
    }
    return { chime, mulaw };
  })();
})();
