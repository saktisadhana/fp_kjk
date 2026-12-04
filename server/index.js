// Signal Arena server: static files + Socket.IO on one port, reachable on the LAN.
//   /host   projector + host controls (loopback only)
//   /screen read-only projector view (any device)
//   /join   phone controller
//   /remote operator phone: paired once through a QR on the laptop, then holds its own token
const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs');
const zlib = require('node:zlib');
const gzipped = new Map(); // file -> { etag, buf }
const { lanAddress } = require('./network');
const path = require('node:path');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { openDb } = require('./db');
const { Game } = require('./game');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, '..', 'public');
const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const ROUTES = { '/': 'host.html', '/host': 'host.html', '/screen': 'host.html', '/join': 'join.html', '/remote': 'remote.html' };


const isLoopback = (addr) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(addr);
const sameSecret = (a, b) => typeof a === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const secret = () => crypto.randomBytes(16).toString('hex');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if ((url.pathname === '/host' || url.pathname === '/') && !isLoopback(req.socket.remoteAddress)) {
    res.writeHead(302, { Location: url.pathname === '/' ? '/join' : '/screen' });
    return res.end();
  }
  const rel = ROUTES[url.pathname] || url.pathname.slice(1);
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403);
    return res.end();
  }
  // Phones on a hotspot are slow: ETag lets a reload answer 304 with no body, gzip shrinks text/SVG ~4x.
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Tidak ditemukan');
    }
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const etag = `"${st.size}-${Math.round(st.mtimeMs)}"`;
    const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag, Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /text|svg|json/.test(type);
    const hit = gzipped.get(file);
    if (gzip && hit?.etag === etag) { res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }); return res.end(hit.buf); }
    fs.readFile(file, (err2, buf) => {
      if (err2) { res.writeHead(404); return res.end(); }
      if (gzip) { buf = zlib.gzipSync(buf); gzipped.set(file, { etag, buf }); headers['Content-Encoding'] = 'gzip'; }
      res.writeHead(200, headers);
      res.end(buf);
    });
  });
});

const io = new Server(server, { pingInterval: 5000, pingTimeout: 8000 });

async function main() {
  fs.mkdirSync(DATA, { recursive: true });
  const db = openDb(path.join(DATA, process.env.DB_FILE || 'arena.sqlite'));
  const qr = (url) => QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1f1640', light: '#0000' } });
  let address = lanAddress();
  const joinUrl = `http://${address}:${PORT}/join`;
  const game = new Game(io, db, { joinUrl, qrSvg: await qr(joinUrl) });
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
    const url = `http://${address}:${PORT}/join`;
    game.info = { joinUrl: url, qrSvg: await qr(url) };
    console.log(`Alamat LAN berubah. HP pemain: ${url}`);
    game.broadcast();
    sendLink();
  }, 4000).unref();

  // ---- operator phones ----
  // The pairing key lives only in memory and only on the laptop's own screen. It works once:
  // the first phone to use it gets a lasting token and the key rotates, so a student who scans
  // the same QR off the projector afterwards gets nothing.
  const op = { tokens: db.getMeta('operatorTokens') || [], pairKey: secret(), link: null };
  const remotes = () => [...io.sockets.sockets.values()].filter((x) => x.data.remote && x.data.role === 'host').length;
  async function sendLink() {
    const url = `http://${address}:${PORT}/remote#k=${op.pairKey}`;
    if (op.link?.url !== url) op.link = { url, svg: await qr(url) };
    io.to('local').emit('operator.link', { ...op.link, remotes: remotes() });
  }

  io.on('connection', (socket) => {
    const auth = socket.handshake.auth || {};
    const local = isLoopback(socket.handshake.address);
    let role = auth.role === 'screen' || auth.role === 'host' ? 'screen' : 'player';
    if (auth.role === 'host' && local) role = 'host';
    if (auth.role === 'remote') {
      socket.data.remote = true;
      if (op.tokens.some((t) => sameSecret(auth.token, t))) role = 'host';
      else if (sameSecret(auth.pair, op.pairKey)) {
        const token = secret();
        op.tokens.push(token);
        db.setMeta('operatorTokens', op.tokens);
        op.pairKey = secret();
        socket.emit('operator.token', { token });
        role = 'host';
      } else {
        socket.emit('operator.denied');
        role = 'screen';
      }
    }
    socket.data.role = role;
    game.attach(socket);
    if (role === 'host' && local) {
      socket.join('local');
      // Only the laptop may cut every operator phone loose.
      socket.on('operator.revoke', () => {
        op.tokens = [];
        db.setMeta('operatorTokens', []);
        op.pairKey = secret();
        for (const x of io.sockets.sockets.values()) if (x.data.remote) x.disconnect(true);
        sendLink();
      });
    }
    if (socket.data.remote || (role === 'host' && local)) {
      sendLink();
      socket.on('disconnect', () => setTimeout(sendLink, 50));
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Signal Arena siap.\n  Host (laptop):  http://localhost:${PORT}/host\n  Proyektor:      http://${address}:${PORT}/screen\n  HP pemain:      ${joinUrl}`);
    if (address === '127.0.0.1') console.warn('Tidak ada alamat LAN fisik. HP lain tidak bisa memakai QR localhost. Sambungkan Wi-Fi/hotspot atau atur HOST_IP.');
    console.log('HP harus di jaringan yang sama. Wi-Fi kampus biasanya memblokir HP ke laptop: nyalakan Mobile Hotspot laptop, QR ikut berganti sendiri.');
  });
}

main();
