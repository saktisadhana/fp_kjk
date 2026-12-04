# Signal Arena: deploy-ready, React client, multi-room

Date: 2026-12-04. Status: builder-checked, waiting for approval.

## Why

The lecturer (dosen) wants to run Signal Arena on their own server instead of a student laptop on a hotspot. Today the app assumes one laptop on a LAN:
- the operator is whoever sits at `localhost`;
- the join QR comes from LAN-IP detection;
- only one game runs per server.

On a remote server none of those hold. The client also moves from hand-written DOM strings to React + Vite, so it is easier to maintain after handover.

## Goals

1. Deploy to a Linux server, with Docker or with systemd + nginx, from a README alone.
2. The operator reaches `/host` from anywhere with a secret key. Students cannot get host controls, including through a reverse proxy.
3. Several rooms run at the same time, each its own 8-seat game.
4. A React + Vite client for `/host`, `/screen`, `/join` and `/remote`. It behaves like today and looks like today; small pixel drift is allowed.
5. The game keeps working after every phase. The five test scripts pass at the end of each phase.

## Non-goals

- User accounts, sign-up, or per-person roles.
- TLS inside Node: nginx or the host's proxy terminates HTTPS.
- Horizontal scaling. Stays one Node process with one SQLite file.
- Per-room host keys. Add them if assistants must be kept out of each other's rooms.
- A visual redesign.

## Anti-goals (a failure even if it "works")

- Behind nginx every request arrives from 127.0.0.1, and today's loopback check would hand **every student** host controls. This must be impossible.
- The operator key shows on the projector: in the address bar, the page, or a QR.
- A join QR that points at the wrong host: a LAN IP or localhost on a public server.
- Two rooms leak state into each other: answers, snapshots, kicks.
- The live game is broken between phases.

## Constraints

- Node 24, `node:sqlite`, Socket.IO 4. The server stays authoritative.
- Keep these recent fixes:
  - gzip + ETag static serving;
  - client transports `['polling','websocket']`;
  - LAN re-detection with 12 s hysteresis, used only when `PUBLIC_URL` is unset;
  - phone chalk boil filter stays off.
- Never touch the real `data/` or a server on ports 3000/3001. Tests use `DATA_DIR` scratch dirs.
- Escape user text. In React, JSX does this; `dangerouslySetInnerHTML` is only for server-generated SVG such as graphs and QR, never for nicknames.
- Look: BBA party energy, chalk/doodle, must not look AI-made (see `DESIGN.md`).

## Decisions made with the user

| Topic | Decision |
|---|---|
| Server | Unknown. Ship both: Dockerfile + compose, and a systemd unit + nginx config. |
| Operator auth | Secret token in the URL: `/host#key=…`, from env `OPERATOR_TOKEN`. |
| Rooms | Several rooms at once. |
| Look | Same look; small drift allowed, so CSS may be reorganised per component. |
| Order | Deploy-readiness first, React second (user's suggestion). |

## Approaches (phase order)

- **A. Chosen: deploy (single game) → React port → multi-room in React.** The room UI (room list, code entry) is written once, in React. The lecturer gets a deployable build soonest.
- B. Deploy + rooms in vanilla → React. Rooms land sooner, but the room UI is written twice.
- C. React → deploy. Dropped: the game stays broken the longest.

The user said "continue" without choosing a room model, so the room model below is Claude's call.

---

## Phase 1: deploy-ready (server + small vanilla changes)

### Config (env vars, read once in `server/index.js`)

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Listen port. |
| `HOST` | `0.0.0.0` | Bind address. Use `127.0.0.1` behind nginx on the same box. |
| `PUBLIC_URL` | unset | For example `https://arena.kampus.ac.id`. When set it builds the join/remote QR and the LAN detection interval is skipped. When unset: today's LAN detection (`HOST_IP` still honoured). |
| `DATA_DIR` | `./data` | SQLite location. A volume in Docker. |
| `OPERATOR_TOKEN` | unset | Operator key. When unset, today's loopback-only operator. |
| `TRUST_PROXY` | unset | Set to `1` behind a reverse proxy. |
| `BASE_PATH` | empty | Subpath mount, for example `/arena` (user decision: support both root and subpath). |

How `BASE_PATH` is used:
- The server strips it before route lookup and 404s anything outside it.
- Socket.IO `path` becomes `${BASE_PATH}/socket.io`.
- QR and pairing URLs are `PUBLIC_URL` + `BASE_PATH` + route.
- Phase 1 (vanilla): pages get the base from a `<meta name="base-path">` injected when HTML is served, and every client path (socket path, `/img/…`, links) is built from it.
- Phase 2: Vite builds with `base: './'` (relative assets), so one `dist/` works at any base; the socket path still comes from the injected meta.
- The nginx example shows both a root `location /` and a `location /arena/` variant.
- Tests: one connection test runs with `BASE_PATH=/arena`.

### Operator auth

- Host sockets send `auth: { role: 'host', key }`. The server compares the key to `OPERATOR_TOKEN` with `timingSafeEqual` (the existing `sameSecret`). A wrong or missing key gives the `screen` role plus an `operator.denied` event, and the page shows a small "kunci operator salah" note.
- The client reads `#key=` from the hash, moves it to `sessionStorage`, and clears it with `history.replaceState`. The key never stays in the address bar on the projector. A hash is also never sent to nginx logs or in `Referer`.
- **Loopback bypass only when `OPERATOR_TOKEN` is unset.** When it is set, loopback means nothing.
- **The server refuses to start with `TRUST_PROXY=1` and no `OPERATOR_TOKEN`**, with a clear error. It also refuses `TRUST_PROXY=1` without `PUBLIC_URL`, so the QR can never fall back to a LAN IP or localhost.
- **Proxy detection that doesn't rely on the flag (Claude's call).** Any HTTP request or socket handshake that carries `X-Forwarded-For` or `Forwarded` is treated as non-loopback, whatever the flag says. A forgotten `TRUST_PROXY` behind nginx then still gives students no host controls. Spoofing that header can only take loopback away, never grant it. The nginx example always sets `X-Forwarded-For`.
- URLs are built from `PUBLIC_URL` only. `X-Forwarded-Host` / `X-Forwarded-Proto` are not read.
- The HTTP redirect of `/host` to `/screen` for non-loopback stays only in tokenless mode. With a token, `/host` serves to anyone; the socket decides the role.
- The socket.io room `local` becomes `operators`: every authenticated host socket.
  - It receives `operator.link`, the remote-pairing QR.
  - It may send `operator.revoke`.
  - Remote phone pairing (single-use key → lasting token in `meta.operatorTokens`) is unchanged.
  - The pairing URL uses `PUBLIC_URL` when set.

### Hardening (from the 2026-12-04 security review of the baseline)

These matter more once the server is public.

1. **`sameSecret` can throw.** It compares string lengths, but `timingSafeEqual` needs equal byte lengths. A non-ASCII `pair` or `key` of the same character count throws a `RangeError` inside the connection handler, and an unauthenticated client could take the server down.
   - Fix: compare `Buffer` byte lengths and reject non-strings.
   - Test: a multibyte key does not crash the server.
2. **Cross-site WebSocket hijack in tokenless mode.** A malicious page open on the laptop could connect to `localhost:3000` as host. Fix: in `allowRequest`, reject a handshake whose `Origin` host differs from the request `Host`. A missing `Origin` is allowed, because Node test clients do not send one.
3. **The pairing key lives forever until used.** Fix:
   - issue a pair key only while an operator has the "Remote HP" panel open (`operator.pairing` open/close event from an authenticated host);
   - let it expire after 2 minutes;
   - reject keys outside that window.
4. **Seat squatting.** One socket can call `player.join` repeatedly and fill all 8 seats. Fix:
   - reject `player.join` without a resume token when the socket is already bound to a player;
   - the host's existing kick works in every phase.
   - Late joins mid-game stay allowed.

Out of scope, noted as a follow-up: some µ-law questions send `stim.mu` / `stim.focus` in `question.open`, which can give away the answer to someone reading socket traffic (for example the "Celah pertama 0,041" question, where `mu: 10` is the answer). This is a question-bank content fix, not a deploy issue.

### Reverse proxy and server hygiene

- `GET /healthz` returns `200 ok`, for the Docker HEALTHCHECK and uptime checks.
- On `SIGTERM`/`SIGINT`: stop timers, close `io` and the HTTP server, then exit. Game state is already saved through `db.setMeta('state')` on each transition, so a restart recovers via `Game.recover()`.
- No Express: the plain `http` server is enough.

### Deploy artefacts (`deploy/`)

- `Dockerfile`:
  - `node:24-slim`, `npm ci --omit=dev`, `USER node`;
  - `ENV DATA_DIR=/data`, `VOLUME /data`, `EXPOSE 3000`;
  - `HEALTHCHECK` on `/healthz`;
  - multi-stage from Phase 2 (build `dist/` in stage 1).
- `docker-compose.yml`: one service, `.env` file, named volume for `/data`, port `127.0.0.1:3000:3000` (nginx in front).
- `nginx.conf` example:
  - `proxy_pass http://127.0.0.1:3000`;
  - for `/socket.io/`: `proxy_http_version 1.1`, `Upgrade`/`Connection` headers, `proxy_read_timeout 60s`;
  - `X-Forwarded-*` headers;
  - certbot comment block for HTTPS.
- `signal-arena.service` systemd unit:
  - `EnvironmentFile=/etc/signal-arena.env`, `Restart=on-failure`;
  - runs as a dedicated user;
  - `WorkingDirectory=/opt/signal-arena`.
- `.env.example` listing every variable above.
- README "Deploy" section with two paths (Docker; systemd + nginx), how to make a token (`openssl rand -hex 24`), and how the operator opens `https://…/host#key=…`.

### Phase 1 tests

- Existing five scripts pass unchanged in tokenless mode.
- New checks in `test/connection.js` or a new `test/deploy.test.js`:
  - with `OPERATOR_TOKEN`: no key gives screen, wrong key gives screen, right key gives host;
  - loopback without a key is screen;
  - `TRUST_PROXY=1` without a token exits non-zero;
  - `PUBLIC_URL` drives `joinUrl`;
  - `/healthz` returns 200.

---

## Phase 2: React + Vite client

### Layout

```
client/
  host.html  join.html  remote.html      Vite multi-page entries
  public/img, public/fonts               copied as-is (critters, prof, doodles, fonts)
  src/lib/   socket.js (connect + clock sync), graphs.js, sound.js, critters.js
  src/host/  Stage (1440×810 scaler), Lobby, Question, Reveal, Standings, Podium, Controls, RemoteModal
  src/join/  JoinForm, Waiting, Answer pads, Result, Tiebreak
  src/remote/
  src/css/   arena.css, host.css, join.css (moved, then split per component where it helps)
dist/                                     build output, served by the Node server
```

- Multi-page, no router: `/host` and `/screen` both serve `host.html`; the role comes from the pathname, as today.
- No state library. Each page holds the latest `session.snapshot` in `useReducer`; events (`question.open`, `question.result`, `player.locked`, `operator.link`) fold into it.
- Socket: one module-level socket per page with the same options as today (`transports: ['polling','websocket']`, `timeout: 8000`, `reconnectionDelayMax: 2000`) and the same `time.sync` clock offset. Timers (ring, countdown) are small components driven by `requestAnimationFrame` on the server clock.
- `graphs.js` stays pure functions returning SVG strings, rendered through `dangerouslySetInnerHTML` (no user text inside). That keeps `graphs.test` simple.
- Phone screens still set `document.body.dataset.screen`, because the CSS keys off it.
- **Selectors kept** for Playwright:
  - `#app`, `#screen`, `#nick`, `#joinForm`, `#joinError`, `#tbToggle`;
  - `[data-cmd]`, `[data-target]`, `[data-act]`, `[data-decimal]`;
  - `.graph svg`, `.burst`, `.score-guide .board`, `.round-details summary`.
- `npm run art` writes to `client/public/img`.
- Fonts come from the existing `woff2` files (no change needed).

### Server

- Serve `dist/` when present. Hashed files under `/assets/` get `Cache-Control: public, max-age=31536000, immutable`. HTML stays `no-cache` + ETag. gzip as today.
- Route map: `/host`, `/screen` → `host.html`; `/join` → `join.html`; `/remote` → `remote.html`.
- `public/` is deleted at the end of Phase 2, once the React pages pass every test.

### Scripts and deps

- Deps:
  - runtime: `react`, `react-dom`;
  - dev: `vite`, `@vitejs/plugin-react`, `vitest`.
- Nothing else: no router, no CSS framework, no state library.
- Scripts:
  - `dev`: Vite dev server proxying `/socket.io` (ws) to the Node server;
  - `build`: `vite build`;
  - `start`: unchanged.
- `e2e`, `test:browser`, `test:ui` and `test:connection` run against a fresh `build` (pre-scripts).

### Phase 2 tests

- `frontend-host.test.js` and `frontend-phone.test.js` (vm + fake DOM) are rewritten:
  - Markup assertions become Vitest tests rendering components with `react-dom/server` `renderToStaticMarkup` on fixture snapshots. The existing regexes mostly carry over.
  - Interaction assertions (click → `host.command`) move to Playwright in `browser-ui.js`.
- `graphs.test.js` imports the ES module.
- `scoring`, `network` and `e2e` are unchanged.
- `ui-regression.js` re-baselines once after a visual check; drift is allowed, breakage is not.

---

## Phase 3: multi-room (Claude's call on the model)

### Model

- One `OPERATOR_TOKEN` for all rooms. Dosen and assistants are trusted alike.
- A room has a stable 4-letter code (existing `makeRoomCode` alphabet, no I/O). Heats come and go inside a room.
- URLs:
  - `/host`: operator room list, with "Buat room" and "Tutup room";
  - `/host/ABCD`: run room ABCD;
  - `/screen/ABCD`: read-only projector;
  - `/join/ABCD`: phone; the QR points here, so nobody types;
  - `/join`: code entry form, for when the QR fails;
  - `/remote/ABCD`: operator phone for that room.
- **The one-laptop flow stays roomless (Claude's call).**
  - A fresh database auto-creates one room.
  - While exactly one room is open, bare `/host`, `/screen` and `/join` redirect to it (302 to `/…/ABCD`).
  - The room list and code-entry form appear only when there are zero or several rooms.
  - The lecturer on a laptop never has to press "Buat room", and the existing test scripts keep using bare URLs. Only the new two-room e2e uses codes.
- Limits: `MAX_ROOMS` (default 10). `ROOM_TTL_HOURS` (default 6): a room with no connected sockets and no phase change for that long is closed. Closing drops it from memory; its heats and answers stay in SQLite.

### Server

- A `Rooms` map: code → `Game`. Each room is a Socket.IO namespace `/r/ABCD` (dynamic namespace `io.of(/^\/r\/[A-Z]{4}$/)`), and its `Game` gets that namespace as its `io`.
  - `game.js` emits to `'public'`, `'p:'+id` and uses `io.in(...)`; all of these exist on a namespace, so emit logic does not change and rooms cannot leak into each other.
  - A connection to an unknown code is refused with a `room.missing` event.
- The main namespace `/` carries operator room management: `rooms.list`, `rooms.create`, `rooms.close`. Host key required.
- Persistence: meta key `state` → `room:ABCD`, plus `rooms` (list of open codes). On first start after upgrade, an existing `state` becomes the first room.
- `Game` takes the room code from outside. `newHeat()` stops generating a code. The phone's saved seat token moves from `sa:<roomCode>` to `sa:<heatId>`, because the room code no longer changes per heat.
- Remote pairing: the QR encodes `PUBLIC_URL/remote/ABCD#k=…`. Paired operator tokens stay global, so a paired phone can open any room.
- Nginx needs no change: all namespaces share `/socket.io/`.

### Phase 3 tests

- e2e: two rooms play at the same time with different players. Neither room sees the other's snapshot, answers or kicks.
- Unknown code is refused.
- `MAX_ROOMS` is enforced.
- Restart restores both rooms.

---

## Left to the builder

- Exact component split and file names inside `client/src`.
- Whether CSS stays in three files or splits per component.
- Wording of new Indonesian UI strings: room list, code entry, denied note. Follow `DESIGN.md` voice.
- Whether new Phase 1 checks live in `connection.js` or a new test file.
- Room list visuals, within the existing chalk/doodle style.

## Claude's calls the user has not confirmed

- Single shared `OPERATOR_TOKEN` across rooms; no per-room host keys.
- Loopback bypass only when no token is set; refusing to start with `TRUST_PROXY` and no token.
- The key moved from the URL hash to `sessionStorage`.
- Socket.IO namespace per room.
- `MAX_ROOMS=10` and `ROOM_TTL_HOURS=6` defaults.
- Vitest + `renderToStaticMarkup` for component tests; interaction tests in Playwright.
- `/healthz` and graceful shutdown added.
- `BASE_PATH` subpath support (user chose: both root and subpath).
- Header-based proxy detection; `TRUST_PROXY` also requires `PUBLIC_URL`.
- Roomless one-laptop flow: auto room + redirect when exactly one room is open.
