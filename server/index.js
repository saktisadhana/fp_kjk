// Signal Arena server: static files + Socket.IO on one port. Every path below sits under BASE_PATH.
//   /host   projector + host controls (OPERATOR_TOKEN via #key=…, or the laptop itself when no token is set)
//   /screen read-only projector view (any device)
//   /join   phone controller
//   /remote operator phone: paired once through a QR on the host screen, then holds its own token
const http = require('node:http');
const fs = require('node:fs');
const zlib = require('node:zlib');
const path = require('node:path');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { lanAddress } = require('./network');
const { openDb } = require('./db');
const { Game } = require('./game');
const { loadConfig } = require('./config');
const { sameSecret, isLocal, hostRole, originAllowed, secret } = require('./auth');

let cfg;
try { cfg = loadConfig(); } catch (e) { console.error(e.message); process.exit(1); }
const BASE = cfg.basePath;
const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const ROUTES = { '/': 'host.html', '/host': 'host.html', '/screen': 'host.html', '/join': 'join.html', '/remote': 'remote.html' };
const gzipped = new Map(); // file -> { etag, buf }
const redirect = (res, to) => { res.writeHead(302, { Location: to }); res.end(); };

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (BASE && pathname === BASE) return redirect(res, BASE + '/');
  if (BASE && !pathname.startsWith(BASE + '/')) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Tidak ditemukan'); }
  const route = pathname.slice(BASE.length);
  if (route === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (route === '/' || route === '/host') {
    // With a token, the root is for students; without one, only the laptop itself gets the host page.
    if (cfg.operatorToken && route === '/') return redirect(res, BASE + '/join');
    if (!cfg.operatorToken && !isLocal(req.socket.remoteAddress, req.headers)) return redirect(res, BASE + (route === '/' ? '/join' : '/screen'));
  }
  const file = path.normalize(path.join(PUBLIC, ROUTES[route] || route.slice(1)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  // Phones on a hotspot are slow: ETag lets a reload answer 304 with no body, gzip shrinks text/SVG ~4x.
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Tidak ditemukan'); }
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const html = type.startsWith('text/html');
    const etag = `"${st.size}-${Math.round(st.mtimeMs)}${html ? BASE : ''}"`;
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /text|svg|json/.test(type);
    const hit = gzipped.get(file);
    if (gzip && hit?.etag === etag) { res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }); return res.end(hit.buf); }
    fs.readFile(file, (err2, buf) => {
      if (err2) { res.writeHead(404); return res.end(); }
      // Every client path is relative, so <base> is all it takes to run under a subpath.
      if (html) buf = Buffer.from(buf.toString('utf8').replace('<head>', `<head><base href="${BASE}/">`));
      if (gzip) { buf = zlib.gzipSync(buf); gzipped.set(file, { etag, buf }); headers['Content-Encoding'] = 'gzip'; }
      res.writeHead(200, headers);
      res.end(buf);
    });
  });
});

const io = new Server(server, {
  path: BASE + '/socket.io',
  pingInterval: 5000, pingTimeout: 8000,
  allowRequest: (req, cb) => cb(null, originAllowed(req.headers)),
});

async function main() {
  fs.mkdirSync(cfg.dataDir, { recursive: true });
  const db = openDb(path.join(cfg.dataDir, process.env.DB_FILE || 'arena.sqlite'));
  const qr = (url) => QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1f1640', light: '#0000' } });
  let address = lanAddress();
  const origin = () => cfg.publicUrl || `http://${address}:${cfg.port}`;
  const joinUrl = () => `${origin()}${BASE}/join`;
  const game = new Game(io, db, { joinUrl: joinUrl(), qrSvg: await qr(joinUrl()) });
  if (!cfg.publicUrl) {
    // Switching to a hotspot after start (campus Wi-Fi blocks phone-to-laptop traffic) must not need a restart.
    // The hotspot adapter blinks out for a moment now and then: switch only to an address that held for 3 checks
    // (12 s), so the QR never flips back and forth under players who are scanning it.
    let seen = null, streak = 0;
    setInterval(async () => {
      const now = lanAddress();
      if (now === address) { streak = 0; return; }
      streak = now === seen ? streak + 1 : 1;
      seen = now;
      if (streak < 3) return;
      address = now;
      game.info = { joinUrl: joinUrl(), qrSvg: await qr(joinUrl()) };
      console.log(`Alamat LAN berubah. HP pemain: ${joinUrl()}`);
      game.broadcast();
      sendLink();
    }, 4000).unref();
  }

  // ---- operator phones ----
  // A pairing key exists only while an operator has the "Remote HP" panel open, for 2 minutes at most,
  // and works once. A student who scans the QR off the projector afterwards gets nothing.
  const op = { tokens: db.getMeta('operatorTokens') || [], pairKey: null, timer: null, link: null };
  const remotes = () => [...io.sockets.sockets.values()].filter((x) => x.data.remote && x.data.role === 'host').length;
  async function sendLink() {
    const url = op.pairKey ? `${origin()}${BASE}/remote#k=${op.pairKey}` : null;
    if (url && op.link?.url !== url) op.link = { url, svg: await qr(url) };
    io.to('operators').emit('operator.link', url ? { ...op.link, remotes: remotes() } : { url: null, svg: null, remotes: remotes() });
  }
  function setPairing(open) {
    clearTimeout(op.timer);
    op.pairKey = open ? secret() : null;
    if (open) op.timer = setTimeout(() => setPairing(false), 120000).unref();
    sendLink();
  }

  io.on('connection', (socket) => {
    const auth = socket.handshake.auth || {};
    const access = hostRole({ auth, address: socket.handshake.address, headers: socket.handshake.headers }, cfg);
    let role = access === 'host' ? 'host' : auth.role === 'screen' || auth.role === 'host' ? 'screen' : 'player';
    if (access === 'denied') socket.emit('operator.denied');
    if (auth.role === 'remote') {
      socket.data.remote = true;
      if (op.tokens.some((t) => sameSecret(auth.token, t))) role = 'host';
      else if (op.pairKey && sameSecret(auth.pair, op.pairKey)) {
        const token = secret();
        op.tokens.push(token);
        db.setMeta('operatorTokens', op.tokens);
        socket.emit('operator.token', { token });
        role = 'host';
        setPairing(false);
      } else {
        socket.emit('operator.denied');
        role = 'screen';
      }
    }
    socket.data.role = role;
    game.attach(socket);
    const operator = role === 'host' && !socket.data.remote;
    if (operator) {
      socket.join('operators');
      socket.on('operator.pairing', (msg) => setPairing(!!msg?.open));
      // Only an operator screen may cut every operator phone loose.
      socket.on('operator.revoke', () => {
        op.tokens = [];
        db.setMeta('operatorTokens', []);
        for (const x of io.sockets.sockets.values()) if (x.data.remote) x.disconnect(true);
        setPairing(false);
      });
    }
    if (socket.data.remote || operator) {
      sendLink();
      socket.on('disconnect', () => setTimeout(sendLink, 50));
    }
  });

  server.listen(cfg.port, cfg.host, () => {
    const local = `http://localhost:${cfg.port}${BASE}`;
    console.log(`Signal Arena siap.\n  Host:       ${cfg.operatorToken ? origin() + BASE + '/host#key=<OPERATOR_TOKEN>' : local + '/host (hanya laptop ini)'}\n  Proyektor:  ${origin()}${BASE}/screen\n  HP pemain:  ${joinUrl()}`);
    if (cfg.publicUrl) return;
    if (address === '127.0.0.1') console.warn('Tidak ada alamat LAN fisik. HP lain tidak bisa memakai QR localhost. Sambungkan Wi-Fi/hotspot atau atur HOST_IP / PUBLIC_URL.');
    console.log('HP harus di jaringan yang sama. Wi-Fi kampus biasanya memblokir HP ke laptop: nyalakan Mobile Hotspot laptop, QR ikut berganti sendiri.');
  });

  const shutdown = () => {
    setTimeout(() => process.exit(0), 3000).unref();
    io.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main();
