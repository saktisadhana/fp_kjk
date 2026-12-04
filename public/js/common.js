// Shared client helpers: socket + server clock, player colours, critter art, timers.
(function () {
  const PLAYER = { A: '#6c9bff', B: '#ff7dba', C: '#4cd98f', D: '#ffaa45', E: '#b08bff', F: '#bfe35a', G: '#e0ae78', H: '#ffdd55' };

  let offset = 0; // serverNow - localNow

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const now = () => Date.now() + offset;

  // Clock offset from the midpoint of a round trip; best of three samples.
  async function syncClock(socket) {
    let best = null;
    for (let i = 0; i < 3; i++) {
      const t0 = Date.now();
      const server = await new Promise((r) => socket.timeout(3000).emit('time.sync', null, (err, v) => r(err ? null : v)));
      const t1 = Date.now();
      if (server && (!best || t1 - t0 < best.rtt)) best = { rtt: t1 - t0, off: server - (t0 + t1) / 2 };
    }
    if (best) offset = best.off;
  }

  function connect(role, extra = {}) {
    // Polling first (plain HTTP, the path that already served this page) connects at once; the WebSocket
    // upgrade follows in the background. WebSocket-first stalls until a timeout on hotspots that hang it.
    const socket = io({ auth: { role, ...extra }, transports: ['polling', 'websocket'], timeout: 8000, reconnectionDelayMax: 2000 });
    socket.on('connect', () => syncClock(socket));
    // Coming back to the tab: ask for the latest state.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && socket.connected) socket.emit('snapshot.request');
    });
    return socket;
  }

  // Ring timer driven by the server clock, redrawn each frame.
  function timer(el, deadline, total) {
    if (!el) return;
    el.innerHTML = `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="#fff9ec" stroke="#1f1640" stroke-width="5"/><circle class="arc" cx="32" cy="32" r="27" fill="none" stroke="#1f1640" stroke-width="9" stroke-dasharray="169.6" opacity=".9"/></svg><b></b>`;
    const arc = el.querySelector('.arc'), b = el.querySelector('b');
    const tick = () => {
      if (!el.isConnected) return;
      const left = Math.max(0, deadline - now());
      b.textContent = Math.ceil(left / 1000);
      arc.setAttribute('stroke-dashoffset', String(169.6 * (1 - left / total)));
      el.classList.toggle('hot', left < 2000);
      if (left > 0) requestAnimationFrame(tick);
    };
    tick();
  }
  // bump: replay the element's 'bump' animation every time the text changes
  function countdownText(el, deadline, fmt, bump = false) {
    if (!el) return;
    const tick = () => {
      if (!el.isConnected) return;
      const left = Math.max(0, Math.ceil((deadline - now()) / 1000));
      const text = String(fmt(left));
      if (bump && el.textContent !== text) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
      el.textContent = text;
      if (left > 0) setTimeout(tick, 200);
    };
    tick();
  }

  // Numbers that climb to their value (scores on lanes, podium, phone summary).
  function countUp(el, to, ms = 900, delay = 0) {
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now() + delay;
    el.textContent = '0';
    const step = (t) => {
      if (!el.isConnected) return;
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      el.textContent = String(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }



  const critter = (seat, mood = 'idle') => `/img/critter-${seat}-${mood}.svg`;
  const prof = (pose = 'point') => `/img/prof-${pose}.svg`;
  const critterHtml = (seat, mood, cls = '') => `<span class="critter ${cls}"><img src="${critter(seat, mood)}" width="320" height="320" alt=""></span>`;
  const critterButton = (seat, mood, cls = '') => `<button type="button" data-jump class="critter ${cls}" aria-label="Lompat, karakter kursi ${esc(seat)}"><img src="${critter(seat, mood)}" width="320" height="320" alt=""></button>`;
  const fill = (line, vars) => line.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

  // Brush-chalk stamps (Figma v5): ink rim, colour body, one white chalk streak, edges roughened by #chalk-bold.
  const CHECK = `<svg class="stamp" viewBox="-14 -14 148 128" aria-hidden="true"><g filter="url(#chalk-bold)" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M14 54 C24 62 34 72 45 82 C62 58 82 34 106 14" stroke="#1f1640" stroke-width="28"/><path d="M14 54 C24 62 34 72 45 82 C62 58 82 34 106 14" stroke="#3fbf6e" stroke-width="16"/><path d="M58 60 C70 45 80 34 90 25" stroke="#fff9ec" stroke-width="4" opacity=".85"/></g></svg>`;
  const CROSS = `<svg class="stamp" viewBox="-14 -14 128 128" aria-hidden="true"><g filter="url(#chalk-bold)" stroke-linecap="round" fill="none"><path d="M20 18 C40 40 60 60 82 84 M82 18 C60 40 40 62 18 82" stroke="#1f1640" stroke-width="28"/><path d="M20 18 C40 40 60 60 82 84 M82 18 C60 40 40 62 18 82" stroke="#e5484d" stroke-width="16"/><path d="M30 30 C38 38 44 44 50 50" stroke="#fff9ec" stroke-width="4" opacity=".8"/></g></svg>`;
  const LOCK = `<svg viewBox="0 0 24 28" width="22" height="26" aria-label="terkunci"><rect x="3" y="11" width="18" height="15" rx="3" fill="#f5c955" stroke="#1f1640" stroke-width="2.5"/><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#1f1640" stroke-width="2.5"/><circle cx="12" cy="18" r="2" fill="#1f1640"/></svg>`;
  // Write markup only when it changed: re-creating <img> tags makes critters blink while they decode.
  const setHtml = (el, html) => { if (el && el._html !== html) { el.innerHTML = html; el._html = html; } };
  const bunting = (n) => `<div class="bunting">${'<i></i>'.repeat(n)}</div>`;

  // The chalk filters every page uses: #chalk roughens ink outlines and big numbers, #chalk-bold the stamps.
  // A fragment url() in a stylesheet resolves against this document, so CSS can say filter: url(#chalk).
  // Boil: the noise seed steps through three values, so every chalk line looks redrawn ~6×/s, looped
  // (hand-drawn animation's "line boil"). Still under reduced motion.
  // Boil only on the laptop, ~2 redraws/s: on phones re-filtering every chalk element costs too much.
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !/^\/(host|screen)/.test(window.location?.pathname || '');
  const boil = still ? '' : '<animate attributeName="seed" values="4;11;23" dur="1.5s" calcMode="discrete" repeatCount="indefinite"/>';
  const rough = (id, freq, scale) => `<filter id="${id}" x="-15%" y="-25%" width="130%" height="150%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="4" result="n">${boil}</feTurbulence><feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">${rough('chalk', 0.8, 4)}${rough('chalk-bold', 0.55, 7)}</svg>`);

  // Warm the other moods only after the page is up, so they never compete with the first paint on a slow hotspot.
  window.addEventListener?.('load', () => setTimeout(() => { for (const s of 'ABCDEFGH') for (const m of ['idle', 'think', 'happy', 'sad']) new Image().src = critter(s, m); }, 1500));
  window.SA = { PLAYER, esc, now, connect, timer, countdownText, critter, prof, critterHtml, critterButton, fill, CHECK, CROSS, LOCK, bunting, setHtml, countUp };
})();
