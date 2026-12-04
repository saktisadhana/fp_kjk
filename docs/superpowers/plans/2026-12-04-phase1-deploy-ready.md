# Signal Arena Phase 1: Deploy-Ready Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the current vanilla Signal Arena on a remote Linux server behind nginx (root or subpath), with a secret operator key, env-only config, and Docker/systemd artefacts. The existing classroom laptop flow keeps working unchanged.

**Architecture:**
- Two new pure modules hold every decision that can be unit-tested:
  - `server/config.js` parses env;
  - `server/auth.js` covers secrets, proxy detection, role and origin.
- `server/index.js` wires them into HTTP routing, the Socket.IO handshake and operator pairing.
- The client switches every absolute path to a relative one. The server injects `<base href="${basePath}/">` into served HTML, so one set of pages works at `/` and at `/arena/`.

**Tech Stack:** Node 24 (`node:sqlite`, `node:test`), Socket.IO 4, plain `http`, vanilla JS client, Playwright (existing), Docker, nginx, systemd.

**Spec:** `docs/superpowers/specs/2026-12-04-deploy-react-rooms-design.md` (Phase 1 sections). Phases 2 (React) and 3 (rooms) get their own plans after this one lands.

**Refinement of the spec:** the spec says the base path reaches pages through a `<meta name="base-path">` tag. This plan uses a `<base href>` tag instead. It does the same job, and it also makes every relative `<link>`, `<script>` and `<img>` resolve correctly with no JS. Clients read it as `document.baseURI`.

## Global Constraints

- Node `>=22.13` (`package.json` engines); Docker image `node:24-slim`.
- No new runtime dependencies. No Express.
- Env vars and defaults:
  - `PORT=3000`
  - `HOST=0.0.0.0`
  - `PUBLIC_URL` unset
  - `BASE_PATH` empty
  - `DATA_DIR=./data`
  - `OPERATOR_TOKEN` unset
  - `TRUST_PROXY` unset
  - `HOST_IP` and `TIME_SCALE` keep their current meaning.
- With `OPERATOR_TOKEN` unset and no proxy headers, behaviour is identical to today: loopback is the operator, and non-loopback `/host` redirects to `/screen`.
- Keep:
  - gzip + ETag static serving;
  - client `transports: ['polling','websocket']`;
  - the 12 s LAN hysteresis (only when `PUBLIC_URL` is unset);
  - the phone boil filter off.
- Never touch `data/` or ports 3000/3001. Tests use `DATA_DIR` scratch dirs and random ports.
- User-facing strings are Indonesian, in the voice of `DESIGN.md`. Escape user text with `SA.esc`.
- Commit after each task, with the attribution trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **nginx does not forward `Host`.** The `Origin` check would then reject every browser. nginx example must set `proxy_set_header Host $host`. Test in Task 3 (origin matches Host: allowed; mismatched: rejected); grep check in Task 6.
2. **`PUBLIC_URL` with a trailing slash or a path** (`https://x.id/`) would give `https://x.id//join`. `loadConfig` strips trailing slashes. Test in Task 1.
3. **`OPERATOR_TOKEN` pasted with a trailing newline** (from `openssl … > file`) would never match. `loadConfig` trims it. Test in Task 1.
4. **Operator opens `/host` on a token server without the key, or with a wrong one.** They must see the projector view plus a visible "kunci operator salah" note, not a blank page or a silent screen. Test in Task 3 (`operator.denied` emitted, role screen) and Task 4 (note rendered).
5. **Requests outside `BASE_PATH`.** With `BASE_PATH=/arena`, `GET /join` is 404, `GET /arena/join` is 200 with `<base href="/arena/">`, and `GET /arena` redirects to `/arena/`. Test in Task 3.

---

### Task 1: `server/config.js`, env parsing and startup guards

**Files:**
- Create: `server/config.js`
- Test: `test/config.test.js`

**Interfaces:**
- Produces: `loadConfig(env = process.env) -> { port: number, host: string, publicUrl: string|null, basePath: string, dataDir: string, operatorToken: string|null, trustProxy: boolean }`. Throws `Error` with an Indonesian message on invalid config.
- `basePath` is `''` or `'/seg[/seg]'`: no trailing slash, always a leading slash.
- `publicUrl` has no trailing slash.
- `dataDir` defaults to `path.join(__dirname, '..', 'data')`.

- [ ] **Step 1: Write failing tests** in `test/config.test.js` (node:test):
  - `defaults`: `loadConfig({})` gives `port: 3000`, `host: '0.0.0.0'`, `publicUrl: null`, `basePath: ''`, `operatorToken: null`, `trustProxy: false`.
  - `normalises PUBLIC_URL and BASE_PATH`: `{ PUBLIC_URL: 'https://x.id/', BASE_PATH: 'arena/' }` gives `publicUrl: 'https://x.id'`, `basePath: '/arena'`. `BASE_PATH: '/'` gives `''`.
  - `trims OPERATOR_TOKEN`: `'abc\n'` gives `'abc'`; `'  '` gives `null`.
  - `rejects bad PUBLIC_URL`: `'arena.kampus.ac.id'` (no scheme) throws `/PUBLIC_URL/`.
  - `TRUST_PROXY needs token`: `{ TRUST_PROXY: '1', PUBLIC_URL: 'https://x.id' }` throws `/OPERATOR_TOKEN/`.
  - `TRUST_PROXY needs PUBLIC_URL`: `{ TRUST_PROXY: '1', OPERATOR_TOKEN: 'k' }` throws `/PUBLIC_URL/`.
  - `TRUST_PROXY ok`: with both set, `trustProxy === true`.
- [ ] **Step 2:** Run `node --test test/config.test.js`. Expected: FAIL, cannot find module `../server/config`.
- [ ] **Step 3:** Implement `loadConfig` in `server/config.js`. `TRUST_PROXY` is truthy for `'1'`/`'true'`/`'yes'`. `PUBLIC_URL` must parse with `new URL` and have protocol `http:` or `https:`.
- [ ] **Step 4:** Run `node --test test/config.test.js`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(server): env config with proxy startup guards`.

### Task 2: `server/auth.js`, secrets, proxy detection, roles, origin

**Files:**
- Create: `server/auth.js`
- Test: `test/auth.test.js`

**Interfaces:**
- Produces:
  - `sameSecret(a: unknown, b: string|null) -> boolean`. False unless both are strings with equal **byte** length. Never throws.
  - `isLocal(address: string, headers: object) -> boolean`. True only for loopback `address` (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`) **and** no `x-forwarded-for` / `forwarded` header.
  - `hostRole({ auth, address, headers }, cfg) -> 'host' | 'screen' | 'denied'`:
    - for `auth.role === 'host'`: `'host'` when `cfg.operatorToken` is set and `sameSecret(auth.key, token)`; also `'host'` when the token is unset and `isLocal`; `'denied'` when the token is set and the key is wrong or missing;
    - otherwise `'screen'`.
  - `originAllowed(headers) -> boolean`. True when there is no `origin` header, or `new URL(origin).host === headers.host`. A malformed origin gives false.
  - `secret() -> string` (32 hex chars), moved from `index.js`.

- [ ] **Step 1: Write failing tests** in `test/auth.test.js`:
  - `sameSecret('k', 'k') === true`; `sameSecret('é', 'ab') === false` (same char count, different bytes: must not throw); `sameSecret(undefined, 'k') === false`; `sameSecret('k', null) === false`.
  - `isLocal('127.0.0.1', {}) === true`; `isLocal('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }) === false`; `isLocal('::1', { forwarded: 'for=1.2.3.4' }) === false`; `isLocal('10.0.0.5', {}) === false`.
  - `hostRole`, with `cfgTok = { operatorToken: 'k' }` and `cfgNone = { operatorToken: null }`:
    - right key: `'host'`;
    - wrong key from loopback: `'denied'`;
    - no key, no token, loopback: `'host'`;
    - no token, proxied loopback: `'screen'`;
    - `auth.role: 'screen'`: `'screen'`.
  - `originAllowed({ host: 'x.id', origin: 'https://x.id' }) === true`; `originAllowed({ host: 'x.id', origin: 'https://evil.id' }) === false`; `originAllowed({ host: 'x.id' }) === true`; `originAllowed({ host: 'x.id', origin: 'null' }) === false`.
- [ ] **Step 2:** Run `node --test test/auth.test.js`. Expected: FAIL, module missing.
- [ ] **Step 3:** Implement `server/auth.js`. `sameSecret` turns both values into `Buffer`s first, compares `.length`, then `crypto.timingSafeEqual`.
- [ ] **Step 4:** Run `node --test test/auth.test.js`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(server): auth helpers, byte-safe secret compare, proxy-aware loopback`.

### Task 3: wire config + auth into `server/index.js`

**Files:**
- Modify: `server/index.js` (whole file; currently 148 lines)
- Create: `test/deploy.js` (integration script, same style as `test/connection.js`: spawn `server/index.js` with env, random port, scratch `DATA_DIR`, `socket.io-client`)
- Modify: `package.json`, adding the script `"test:deploy": "node test/deploy.js"`

**Interfaces:**
- Consumes: `loadConfig` (Task 1); `sameSecret`, `isLocal`, `hostRole`, `originAllowed`, `secret` (Task 2).
- Produces, for the client (Task 4) and later phases:
  - Served HTML contains `<base href="${basePath}/">`, inserted right after `<head>`.
  - Socket.IO is served at `path: basePath + '/socket.io'`.
  - Socket events:
    - `operator.denied` (server → client, sent to a host socket with a bad key);
    - `operator.pairing` (client → server, `{ open: boolean }`, host role only);
    - `operator.link` (server → `operators` room, `{ url, svg, remotes }`, or `{ url: null, svg: null, remotes }` while pairing is closed).
  - `GET ${basePath}/healthz` returns `200 ok`.

Behaviour to implement (each line is checked by a test in Step 1):

1. **Routing.**
   - Strip `basePath` from the pathname. Anything not under it is a 404.
   - `${basePath}` exactly redirects with 302 to `${basePath}/`.
   - Only in tokenless mode, and only when `!isLocal(...)`: `/` and `/host` redirect to `${basePath}/join` and `${basePath}/screen`.
2. **HTML.** Inject the `<base>` tag before gzip/ETag. Fold `basePath` into the ETag so a changed base never serves a stale 304.
3. **Handshake.**
   - `new Server(server, { path, allowRequest: (req, cb) => cb(null, originAllowed(req.headers)) })`.
   - Role comes from `hostRole({ auth, address: socket.handshake.address, headers: socket.handshake.headers }, cfg)`.
   - `'denied'` becomes `'screen'` and emits `operator.denied`.
   - The remote branch keeps the token/pair logic but uses `sameSecret` from `auth.js`.
4. **Operators room.**
   - Every `host`-role socket that is not a remote joins `operators`. That replaces `local`.
   - `operator.revoke` and `operator.pairing` are registered for those sockets.
5. **Pairing window.**
   - `op.pairKey` is `null` until an operator sends `operator.pairing {open:true}`.
   - Opening sets `pairKey = secret()` and `pairExpires = Date.now() + 120000`, then broadcasts the link.
   - `{open:false}`, a successful pair, or expiry (a `setTimeout`, `unref`'d) set `pairKey = null` and broadcast `{ url: null, … }`.
   - A remote presenting an expired or closed key gets `operator.denied`.
6. **URLs.**
   - `const origin = cfg.publicUrl || \`http://${address}:${cfg.port}\``.
   - Join URL: `${origin}${basePath}/join`. Pairing URL: `${origin}${basePath}/remote#k=…`.
   - When `publicUrl` is set, skip the LAN `setInterval` entirely.
7. **Listen and shutdown.**
   - `server.listen(cfg.port, cfg.host)`.
   - On `SIGTERM`/`SIGINT`: `io.close()`, `server.close()`, `process.exit(0)` after close or a 3 s fallback.
   - Startup log prints the real join/host URLs. On a `loadConfig` error, print the message and `process.exit(1)`.

- [ ] **Step 1: Write `test/deploy.js`** with an `async main()` that runs these cases in order, each spawning a fresh server and killing it after. `assert` on each:
  - `token: no key → screen + operator.denied`. Env `OPERATOR_TOKEN=k`. Connect `{ role:'host' }`. The snapshot arrives with no host controls (`socket.emit('host.command', {action:'pause'})` ack is absent or `ok:false`), and `operator.denied` fires.
  - `token: right key → host`. `{ role:'host', key:'k' }`. The `host.command` ack is `ok:true` for `{ action:'group', target: 2 }`.
  - `token: multibyte key does not crash`. `{ role:'host', key:'é' }`, then a second normal connect still succeeds.
  - `proxy header strips loopback`. No token; connect with `extraHeaders: { 'x-forwarded-for': '1.2.3.4' }`, `{ role:'host' }`, transport `polling`. Result: role is screen (host command refused).
  - `origin mismatch rejected`. `extraHeaders: { origin: 'http://evil.test' }`, transport `polling`. `connect_error` fires.
  - `origin match allowed`. `origin: http://127.0.0.1:${port}`. Connects.
  - `PUBLIC_URL drives joinUrl`. `PUBLIC_URL=https://arena.test BASE_PATH=/arena`. Snapshot `joinUrl === 'https://arena.test/arena/join'`.
  - `BASE_PATH routing`, via `fetch`:
    - `/arena/join` is 200 and its body contains `<base href="/arena/">`;
    - `/join` is 404;
    - `/arena` is 302 to `/arena/`;
    - `/arena/healthz` is 200 `ok`;
    - `/arena/css/arena.css` is 200;
    - socket connects with `path: '/arena/socket.io'`.
  - `TRUST_PROXY without token exits 1`. Spawn with `TRUST_PROXY=1 PUBLIC_URL=https://x.test`; the exit code is 1 within 3 s.
  - `pairing closed by default`. Remote with `{ role:'remote', pair:'anything' }` gets `operator.denied`.
  - `pairing open → single use`. Operator (right key) emits `operator.pairing {open:true}`, reads `k` from the `operator.link` url hash. The first remote with that `pair` gets `operator.token`; a second remote with the same `pair` gets `operator.denied`.
- [ ] **Step 2:** Run `npm run test:deploy`. Expected: FAIL at the first case (`operator.denied` never fires).
- [ ] **Step 3:** Implement items 1–7 above in `server/index.js`.
- [ ] **Step 4:** Run `npm run test:deploy`. Expected: prints each case as ok and exits 0.
- [ ] **Step 5:** Run `npm test && npm run e2e && npm run test:connection`. Expected: all pass. Tokenless behaviour is unchanged.
- [ ] **Step 6:** Commit: `feat(server): operator key, BASE_PATH, PUBLIC_URL, origin check, pairing window`.

### Task 4: vanilla client, relative paths, key handling, pairing events

**Files:**
- Modify:
  - `public/host.html`, `public/join.html`, `public/remote.html`: drop the leading `/` from every `href`/`src`, e.g. `"/css/arena.css"` → `"css/arena.css"`, `"/socket.io/socket.io.min.js"` → `"socket.io/socket.io.min.js"`.
  - `public/js/common.js`: at lines 83–84, `img/…` relative. In `connect()`, add `path: new URL('socket.io', document.baseURI).pathname`. New export `SA.route()`.
  - `public/js/host.js`: line 4 role check, key handling, denied note, pairing open/close around the `local:remote` / `local:remoteClose` handlers (around line 464).
  - `public/js/remote.js`: line 14 path check via `SA.route()`.
  - `public/css/host.css`: style for the denied note.
- Test: `test/frontend-host.test.js` (extend the fake context with `sessionStorage`, `history.replaceState`, `document.baseURI`); `test/browser-ui.js` (existing).

**Interfaces:**
- Consumes (Task 3): `<base href>`, `operator.denied`, `operator.pairing`, `operator.link` with `url: null`.
- Produces: `SA.route() -> string`, the pathname relative to the base (for example `'/screen'`), computed as `'/' + location.pathname.slice(new URL('.', document.baseURI).pathname.length)`. Phase 2 reuses this rule.

Behaviour:
- **Key.** `host.js` reads `key` from `location.hash`. If present, it stores it in `sessionStorage['sa:key']` and calls `history.replaceState(null, '', location.pathname)`. Then it connects with `SA.connect(role, { key: sessionStorage.getItem('sa:key') })`.
- **Denied.** On `operator.denied`, remove `sa:key` and render a small note in the screen corner: **"Kunci operator salah atau tidak ada. Buka link /host#key=… dari dosen."** The view stays read-only.
- **Pairing.** Opening the remote panel emits `operator.pairing {open:true}`; closing emits `{open:false}`. When `link.url` is null, the panel shows **"Membuat QR…"** instead of the QR.

- [ ] **Step 1: Write failing tests** in `test/frontend-host.test.js`:
  - `hash key moves to sessionStorage and leaves the URL`. Context `location.hash = '#key=abc'`. After load, `sessionStorage['sa:key'] === 'abc'`, `replaceState` was called with no hash, and the connect auth includes `key: 'abc'`. The fake `SA.connect` records its args.
  - `operator.denied shows the note`. Fire `events['operator.denied']()` and assert `#screen` (or the note node) contains `Kunci operator salah`.
  - `opening the remote panel requests pairing`. Click `data-cmd="local:remote"`; the last emit is `operator.pairing` with `{ open: true }`.
- [ ] **Step 2:** Run `node --test test/frontend-host.test.js`. Expected: the 3 new tests fail.
- [ ] **Step 3:** Implement the client changes listed under Files and Behaviour.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Run `npm run test:browser && npm run test:ui && npm run test:deploy`. Expected: all pass. Assets and fonts load through relative paths.
- [ ] **Step 6:** Commit: `feat(client): relative paths under <base>, operator key from hash, pairing window UI`.

### Task 5: one seat per socket (`server/game.js`)

**Files:**
- Modify: `server/game.js:383-409` (`join`); `public/js/join.js:71` (status message map)
- Test: `test/deploy.js` (add a case)

**Interfaces:** `player.join` ack gains the status `'alreadyJoined'`.

- [ ] **Step 1: Add a case** to `test/deploy.js`: `one seat per socket`. One player socket sends `player.join {nickname:'A'}`, which acks `ok:true`. A second `player.join {nickname:'B'}` on the same socket acks `{ ok:false, status:'alreadyJoined' }`. The snapshot shows exactly 1 player.
- [ ] **Step 2:** Run `npm run test:deploy`. Expected: FAIL, the second join gives `ok:true`.
- [ ] **Step 3:** In `join()`, after the resume branch and before name handling: if `socket.data.playerId && this.players.has(socket.data.playerId)`, ack `{ ok:false, status:'alreadyJoined' }`. In `join.js`, map `alreadyJoined` to **"HP ini sudah punya kursi."**
- [ ] **Step 4:** Run `npm run test:deploy && npm run e2e`. Expected: pass.
- [ ] **Step 5:** Commit: `fix(game): one seat per socket`.

### Task 6: deploy artefacts + README

**Files:**
- Create:
  - `Dockerfile` (repo root, so the build context is the repo)
  - `.dockerignore` (`node_modules`, `data`, `dist`, `.git`, `anti-slop`, `.claude`, `test`, `assets`)
  - `deploy/docker-compose.yml`
  - `deploy/nginx.conf`
  - `deploy/signal-arena.service`
  - `.env.example`
- Modify: `README.md`, adding a "Deploy ke server" section.

Content that is pinned:
- **Dockerfile:**
  - `FROM node:24-slim`, `WORKDIR /app`;
  - copy `package*.json`, `npm ci --omit=dev`, copy `server public`;
  - `ENV NODE_ENV=production DATA_DIR=/data PORT=3000`;
  - `RUN mkdir /data && chown node /data`, `VOLUME /data`, `USER node`, `EXPOSE 3000`;
  - `HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+(process.env.BASE_PATH||'')+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`;
  - `CMD ["node","server/index.js"]`.
- **compose:** service `arena`, `build: ..`, `env_file: ../.env`, `ports: ["127.0.0.1:3000:3000"]`, `volumes: [arena-data:/data]`, `restart: unless-stopped`.
- **nginx.conf:**
  - an `upstream arena { server 127.0.0.1:3000; }` block, and a root `location /` with:
    - `proxy_pass http://arena`;
    - `proxy_http_version 1.1`;
    - `proxy_set_header Upgrade $http_upgrade`;
    - `proxy_set_header Connection $connection_upgrade` (with the `map` block);
    - `proxy_set_header Host $host`;
    - `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for`;
    - `proxy_set_header X-Forwarded-Proto $scheme`;
    - `proxy_read_timeout 60s`;
  - a commented `location /arena/` variant (`proxy_pass http://arena;` with no URI rewrite, because the app handles `BASE_PATH`);
  - a commented certbot block.
- **service:**
  - `User=arena`, `WorkingDirectory=/opt/signal-arena`, `EnvironmentFile=/etc/signal-arena.env`;
  - `ExecStart=/usr/bin/node server/index.js`;
  - `Restart=on-failure`, `NoNewPrivileges=true`.
- **.env.example:** every Global Constraints variable, with comments. Example values: `PUBLIC_URL=https://arena.kampus.ac.id`, `TRUST_PROXY=1`, `HOST=127.0.0.1` (systemd), `OPERATOR_TOKEN=` (empty; the comment says `openssl rand -hex 24`).
- **README "Deploy ke server":**
  - path A Docker (`cp .env.example .env`, edit, `docker compose -f deploy/docker-compose.yml up -d --build`);
  - path B systemd + nginx (copy to `/opt/signal-arena`, `npm ci --omit=dev`, install the unit and nginx conf, `certbot --nginx`);
  - "Operator membuka `https://…/host#key=TOKEN`"; projector `…/screen`; students scan the QR;
  - subpath note (`BASE_PATH=/arena` + nginx `location /arena/`);
  - backup: copy `DATA_DIR/arena.sqlite*` while stopped.

- [ ] **Step 1:** Write the files above.
- [ ] **Step 2:** Run `grep -q 'proxy_set_header Host $host' deploy/nginx.conf && grep -q 'Upgrade' deploy/nginx.conf && echo ok`. Expected: `ok` (Review Focus 1).
- [ ] **Step 3:** Build and smoke-test the image: `docker build -t signal-arena:test .`, then `docker run -d --rm -p 127.0.0.1:3997:3000 -e OPERATOR_TOKEN=k -e PUBLIC_URL=http://127.0.0.1:3997 --name arena-test signal-arena:test`. After ~3 s, `curl -fsS http://127.0.0.1:3997/healthz` prints `ok` and `docker inspect -f '{{.State.Health.Status}}' arena-test` eventually reads `healthy`. Then `docker stop arena-test`. If the Docker daemon is not running, record that in the commit message and skip; do not start Docker Desktop without asking.
- [ ] **Step 4:** Run the full suite: `npm test && npm run e2e && npm run test:browser && npm run test:ui && npm run test:connection && npm run test:deploy`. Expected: all pass. `test:connection` needs a physical LAN, as today.
- [ ] **Step 5:** Commit: `feat(deploy): Dockerfile, compose, nginx, systemd, README deploy guide`.

---

## Self-review notes

- **Spec coverage, Phase 1:**
  - config: Task 1;
  - auth, proxy, origin, multibyte: Task 2 and Task 3;
  - pairing window: Task 3 and Task 4;
  - seat squatting: Task 5;
  - healthz and shutdown: Task 3;
  - `BASE_PATH`: Task 3 and Task 4;
  - artefacts and README: Task 6.
- The µ-law stim leak is out of scope, as the spec says.
- Phase 2/3 plans are written after Phase 1 merges. They consume `SA.route()`'s rule, the `<base href>` injection, and the socket path from `document.baseURI`.
