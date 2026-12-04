// Operator phone: the same commands as the laptop's keys, as big buttons. Paired once through
// the laptop's QR (#k=…); after that the phone keeps its own token in localStorage.
(function () {
  const { esc, PLAYER } = SA;
  const $ = (s) => document.querySelector(s);
  const pair = new URLSearchParams(location.hash.slice(1)).get('k');
  const saved = localStorage.getItem('sa:op');
  const socket = SA.connect('remote', { token: saved, pair });
  let v = null, connected = false, denied = false, msg = '', seq = 0, msgTimer = null;

  socket.on('operator.token', ({ token }) => {
    localStorage.setItem('sa:op', token);
    socket.auth = { role: 'remote', token }; // reconnects use the token, never the spent QR key
    history.replaceState(null, '', '/remote');
  });
  socket.on('operator.denied', () => {
    localStorage.removeItem('sa:op'); // a revoked token is dead weight
    denied = pair && !saved ? 'used' : 'revoked';
    render();
  });
  socket.on('connect', () => { connected = true; render(); });
  socket.on('disconnect', (why) => {
    connected = false;
    if (why === 'io server disconnect') { // the laptop revoked every operator phone
      localStorage.removeItem('sa:op');
      denied = 'revoked';
    }
    render();
  });
  socket.on('session.snapshot', (nv) => {
    if (v && nv.heatId === v.heatId && nv.revision < v.revision) return;
    v = nv;
    render();
  });

  function cmd(action, target) {
    if (!v) return;
    navigator.vibrate?.(15);
    socket.emit('host.command', { commandId: `op-${Date.now()}-${++seq}`, expectedRevision: v.revision, action, target }, (r) => {
      if (r?.ok) return;
      msg = { stale: 'Layar baru berubah. Tekan sekali lagi.', phase: 'Belum bisa di bagian ini.', empty: 'Belum ada pemain.', noTie: 'Tidak ada seri di podium.' }[r?.status] || 'Ditolak.';
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => { msg = ''; render(); }, 3000);
      render();
    });
  }

  const PHASE = { lobby: 'Lobi', countdown: 'Hitung mundur', demo: 'Latihan ronde', question: 'Soal berjalan', reveal: 'Pembahasan', standings: 'Klasemen', podium: 'Podium', tiebreak: 'Soal seri', paused: 'Jeda', ended: 'Selesai' };
  const wood = (inner) => `<div class="wood"><div class="board pad">${inner}</div></div>`;
  const btn = (label, action, cls = '') => `<button class="btn wide ${cls}" data-cmd="${action}">${label}</button>`;

  function actions() {
    const ph = v.phase, out = [];
    if (ph === 'lobby') out.push(`<div class="op-sets"><h2 class="display">Set soal</h2><div class="set-buttons" role="group" aria-label="Pilih set soal">${[1, 2, 3].map((n) => `<button class="btn cream" data-cmd="group" data-target="${n}" aria-pressed="${v.group === n}">Set ${n}</button>`).join('')}</div><p>Soal yang sama untuk semua pemain.</p></div><button class="btn wide" data-cmd="start" ${v.players.length ? '' : 'disabled'}>Mulai permainan</button>`);
    if (ph === 'countdown') out.push(btn('Langsung ke ronde 1', 'skip'));
    if (ph === 'demo') out.push(btn('Mulai ronde sekarang', 'skip'));
    if (ph === 'reveal') out.push(btn('Ke klasemen', 'skip'));
    if (ph === 'standings') out.push(btn(v.roundIdx < 4 ? `Buka ronde ${v.roundIdx + 2}` : 'Lihat podium', 'skip'));
    if (['countdown', 'demo', 'question', 'reveal', 'standings'].includes(ph))
      out.push(btn(v.pauseRequested ? 'Batal jeda' : ph === 'question' ? 'Jeda setelah soal ini' : 'Jeda', 'pause', 'cream'));
    if (ph === 'paused') out.push(btn('Lanjut', 'resume'));
    if (ph === 'podium') {
      if (v.podium?.canTiebreak) out.push(btn('Buka soal seri', 'tiebreak'));
      out.push(btn('Akhiri sesi', 'end', 'cream'));
    }
    if (['podium', 'ended'].includes(ph)) out.push(btn('Grup baru', 'newHeat', 'cream'));
    if (!['lobby', 'podium', 'ended'].includes(ph)) out.push(btn('Hentikan game', 'stop', 'cream'));
    return out.join('');
  }
  function status() {
    if (v.phase === 'lobby') return `${v.players.length} dari 8 kursi terisi.`;
    const r = v.round ? `Ronde ${v.roundIdx + 1}, ${esc(v.round.title)}` : '';
    if (v.phase === 'question') return `${r}. Soal ${v.slot + 1} dari ${v.perRound}. ${v.players.filter((p) => p.locked).length} dari ${v.players.length} terkunci.`;
    if (v.phase === 'paused') return `${r}. Lanjut kalau semua HP siap.`;
    return r;
  }
  function players() {
    const lobby = v.phase === 'lobby';
    return v.players.map((p) => `<li><span class="sticker" style="--c:${PLAYER[p.seat]}">${esc(p.nickname)}</span>
        <span class="muted">${p.online ? '' : 'terputus '}</span>
        ${v.phase === 'question' ? (p.locked ? SA.LOCK : '<span class="q">?</span>') : `<b>${p.score}</b>`}
        ${lobby ? `<button class="kick" data-kick="${esc(p.id)}" aria-label="Kosongkan kursi ${esc(p.nickname)}">×</button>` : ''}</li>`).join('');
  }

  function render() {
    document.body.dataset.hue = v?.round && !['lobby', 'podium', 'ended', 'tiebreak'].includes(v.phase) ? v.round.hue : 'hub';
    SA.setHtml($('#top'), `<span class="sticker who" style="--c:var(--gold1)">Operator</span>${v ? `<span class="phase">${PHASE[v.phase] || v.phase}</span>` : ''}`);
    let html;
    if (denied) html = wood(`<h2 class="display">${denied === 'used' ? 'QR sudah terpakai' : 'Remote diputus'}</h2><p>${denied === 'used' ? '' : 'Laptop host memutus HP ini. '}Buka "Remote HP" di laptop, lalu pindai QR yang baru.</p>`);
    else if (!v) html = wood('<h2 class="display">Menyambung…</h2>');
    else html = `${wood(`<p>${status()}</p>${v.pauseRequested ? '<p class="err">Jeda setelah soal ini.</p>' : ''}<div class="op-actions">${actions()}</div>${msg ? `<p class="err" role="alert">${esc(msg)}</p>` : ''}`)}
      ${v.players.length ? wood(`<h2 class="display">Pemain</h2><ul class="op-players">${players()}</ul>`) : ''}`;
    const active = document.activeElement;
    const focusCmd = active?.dataset?.cmd, focusTarget = active?.dataset?.target;
    const appChanged = $('#app')._html !== html;
    SA.setHtml($('#app'), html);
    if (appChanged && focusCmd) document.querySelector(`[data-cmd="${CSS.escape(focusCmd)}"]${focusTarget ? `[data-target="${CSS.escape(focusTarget)}"]` : ''}`)?.focus();
    SA.setHtml($('#overlay'), v && !connected && !denied ? '<div class="banner">Menyambung ulang…</div>' : '');
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-cmd],[data-kick]');
    if (!t || t.disabled) return;
    if (t.dataset.kick) return confirm('Kosongkan kursi ini?') && cmd('kick', t.dataset.kick);
    if (t.dataset.cmd === 'stop' && !confirm('Hentikan game sekarang? Skor saat ini langsung jadi podium.')) return;
    if (t.dataset.cmd === 'newHeat' && !confirm('Mulai grup baru? Hasil grup ini tetap tersimpan.')) return;
    cmd(t.dataset.cmd, t.dataset.cmd === 'group' ? Number(t.dataset.target) : undefined);
  });
  render();
})();
