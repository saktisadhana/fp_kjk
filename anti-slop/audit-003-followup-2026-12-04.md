# Audit 003 follow-up: Signal Arena completion

Date: 2026-12-04. Follows audit 002 and its first follow-up. Scope: laptop `/host`, read-only `/screen`, player `/join`, paired operator `/remote`, shared game/scoring/persistence, tests, and README. All findings 6–21 were authorized; power-ups were explicitly removed rather than redesigned.

## Result

The requested implementation is complete and the scoped functional/UI checks pass. `npm test` passes 17 tests; `npm run e2e` returns `E2E OK`; `npm run test:browser` completes the five-round, 20-question game through the real player interface with seven additional Socket.IO test players. The browser evidence contains 28 recorded checks, no page errors or failed application assets, and 27 screenshots.

This is not a claim of pixel-perfect parity with every Figma frame or a full WCAG certification. Physical phone/browser, projector-distance readability, screen-reader, audio-output, and exhaustive tie-break UI checks remain untested.

## Design authority and whole-site overview

Reference: [Figma v5 Rombak](https://www.figma.com/design/sKGGC1oWUAjhcOODJyDqWD/Jarkom?node-id=146-1555&m=dev). Live design context/screenshots were retrieved for laptop lobby `146:1557`, laptop final `147:2549`, and phone question `149:4432`; the entire page overview was also inspected. The initial page-level design-context request failed because a canvas is not a selected layer; frame-level requests succeeded.

Design Read: Indonesian classroom party game, projected stage plus phones; sugar-paper worlds, dusty network doodles, chalk ink, original critters, wooden boards. ENERGY 3 / RHYTHM 2 / MOTION 2. Local `.claude/skills` design guidance was read, including Impeccable, antislop UI/mobile/human/pixel and taste guidance. The supplied Figma and explicit user changes take precedence over generic luxury/marketing recipes. `DESIGN.md` now records the direction.

| Surface | What was incomplete | Current treatment / evidence |
|---|---|---|
| Laptop lobby | Extra power-up cards, unclear set selection, host toggle over the last player | Power-ups removed; synchronized Set 1/2/3 controls below the primary action; all eight seat locations preserved; characters/names raised clear of the toolbar. `laptop-empty-lobby.png`, `laptop-full-lobby.png`. |
| Laptop intro | Leftover level terminology/layout | One shared score guide and phone practice, not three difficulty choices. `laptop-intro.png`. |
| Laptop question/reveal | Clean decorative edges and unfinished timer material | Chalk outlines/stamps retained; dusty backdrop and round stopwatch knob; actual graph boards for all five subjects. `laptop-question-1.png` through `-5.png`, `laptop-reveal.png`. |
| Laptop standings/final | Names beside bars, avatars obscuring low-score names, floating podium characters and bottom clipping | Names above tracks; compact heads positioned below labels; flex-column podium stacks put feet on blocks; visible bottom margin; original Figma Sunburst export and rough ribbon. `laptop-standings.png`, `laptop-podium.png`. |
| Phone entry/waiting | Extra board/power-up UI, lost input drafts | Title and existing three-character cast, labeled room/name inputs, inline recovery messages, pending state; own critter/name spotlight while waiting. Room and nickname drafts survive remote updates. `phone-join.png`, `phone-lobby.png`, `phone-room-full.png`. |
| Phone answering/locked | Power chips and a generic locked card replacing the choice context | HUD and prompt on wall, graph board where useful, wood choices, bit switches, selected gold choice kept visible after locking, explicit reassurance. `phone-question-1.png` through `-5.png`, `phone-locked.png`. |
| Phone round/final | Small score inside a long results board | Large stamp and +round score before detailed explanations; final rank leads above slim player lanes. `phone-summary.png`, `phone-final.png`. |
| Operator | Missing set choices and obsolete level labels | Three compact one-line set buttons, synchronized selected state, normal command flow, denied/revoked recovery text. `operator-lobby.png`; real pairing/set-command browser checks. |
| Read-only projector | Needed separation from host authority | No host command controls rendered; checked in a real browser. |

Intentional differences from old Figma: no player difficulty screen, no power-ups, host-selected sets, four-question round summaries rather than changing results to appear after every question, and compact options/graphs that keep real educational content usable. The original font family, palette, characters and chalk-party identity remain.

## Approved audit items

| # | Status | Change / source |
|---|---|---|
| 6 | PASS | Original exported `public/img/sunburst.svg` replaces conic-gradient wedges; soft chalk material on final rays. |
| 7 | PASS | Shared wall doodles reduced to 0.28 opacity and blurred 0.6px. |
| 8 | PASS | Ribbon fill/ink moved to a roughened background layer; label stays readable. |
| 12 | PASS | Phone round summary leads with a large correct/incorrect stamp, +round score, own critter and result before explanations. Gameplay stays results-at-end-of-round. |
| 13 | PASS | Empty-seat dashed chalk circles, A–H, kept visible in the empty lobby; browser asserts eight circles. |
| 14 | PASS, superseded | Power-up row removed completely, as requested; no replacement cards/help/chips. |
| 15 | PASS | Laptop player names above lane tracks; smaller heads no longer cover low-score names. |
| 16 | PASS | Rounded ink knob and neck on shared stopwatch; existing rough ring preserved. |
| 17 | PASS | Folded host control opacity is 1; browser asserts it. Ink-on-paper token contrast is 16.05:1. |
| 18 | PASS | Interactive own/seat/podium critters use named native buttons; decorative HUD/lane avatars remain spans. Phone Enter and laptop Space exercised; Space on a button does not trigger pause. |
| 19 | PASS | Disabled controls use `not-allowed`, including selected/graded phone answers. A browser regression caught and removed an old `cursor: default` override. |
| 20 | PASS | Shared button/link/summary focus style: 4px paper outline with ink backing. Browser checks keyboard focus, unit checks retain bit-switch focus across rerenders. |
| 21 | PASS | Page titles now `Signal Arena, layar depan` and `Signal Arena operator`; no middot metadata in displayed copy. |

The earlier fixes 1–5 remain in place. Existing graphical noise/material is intentional Figma identity, not a reason to replace the game with a minimal dashboard.

## Gameplay cleanup and tests

- Shared score rule: 25, 18, 11, then 5 for remaining correct answers; wrong/empty answers earn 0. No difficulty or power field can alter it.
- Server handlers, client state, badges, inventory/streak logic, level/power styles, and obsolete tests were removed. Bank variants have neutral numeric keys and still feed three question sets; DM preserves a continuous staircase per set.
- Old SQLite columns/tables are left untouched for historical data; new queries specify columns and new databases do not create removed gameplay tables. The legacy database compatibility test passes.
- Laptop and operator choose sets 1–3 in the lobby. Invalid/mid-game changes are refused; selection persists across restart; next group rotates the set.
- `npm test` now includes scoring, bank, database and frontend regression files. `npm run e2e` no longer sends removed level/power requests and has bounded waits/cleanup.
- Added Playwright browser verification with a disposable database and separate port; it never resets the classroom session on port 3000.
- README now covers shared scores, 25-second questions, early close, set selection, removed power-ups, operator pairing, recovery, and all test commands.

## Executed verification

| Check | Actual result |
|---|---|
| `npm test` | PASS, 17/17, zero failures. |
| `npm run e2e` | PASS, `E2E OK`: eight seats, full/duplicate rejection, all 20 shared questions, all eight totals, resume, pause, selected-set persistence, SQLite podium restart, operator pairing/revoke, crash/backup recovery. |
| `npm run test:browser` | PASS, 28 recorded checks; real Microsoft Edge headless; all 20 answers submitted through the player UI; seven other players are explicitly test bots. |
| Browser sizes | Laptop 1440×810 play-through, final at 1024×768 and 1920×1080. Phone 390×844 play-through; lobby/final at 320, 390 and 768 wide; full-room error at 320×720. Measured document width equals viewport in recorded checks. |
| Input/states | Host/remote set sync; visible keyboard focus; critter Enter/Space; locked choices; blank-name, duplicate-name, full-room and wrong-room errors; pause/resume; reduced-motion final lanes. |
| JavaScript | `node --check` passed for every file in `public/js`, `server`, and `test`. |
| Contrast | All 17 checked ink/surface token pairs pass 4.5:1; lowest is 5.58:1. This is a token-pair calculation, not every textured/composited pixel. |
| Production dependency audit | `npm audit --omit=dev --json`: zero vulnerabilities. Full dependency audit still reports three high findings in the development Socket.IO-client → engine.io-client → ws chain; no forced major downgrade/override applied. |
| Git | Folder is not a Git repository; no git diff, commit or push was possible or attempted. |

Browser captures use normal timing. Earlier verification iterations caught a disabled-cursor defect, and test-only timing races from accelerated phase durations, observer/client synchronization, focus modality and image decoding. The final suite waits for the actual client DOM/image state; the passing results above are from the final combined rerun.

### Mechanical detector

Impeccable static scan on the changed UI files returned exit 2: 13 findings, comprising 11 advisories and two primary warnings. No claim of a clean detector run:

- Eight bounce-easing advisories: intentional game lock-in, countdown and podium motion; reduced-motion handling is retained.
- Three repeating-stripe advisories: the existing wooden-frame grain, a supplied material rather than generic decoration.
- `dark-glow` and `radial-halo` on `host.html`: the static scanner classifies the dark letterbox container as the page and flags ink focus backing/stage lighting. The rendered stage is light sugar-paper with Figma spotlights; those techniques remain for focus contrast and character grounding, not decorative neon. These are documented narrow purpose exceptions, not globally disabled detector rules.

## Delivery Gate

| Block | Verdict | Evidence and limits |
|---|---|---|
| Hard Gate | PASS for requested scope | All requested controls are real; shared scoring and removed features verified; input/error/empty/locked/paused states exercised; source edited directly; live browser evidence, not mock screenshots. R-25/R-32/R-39 findings are closed. No invented gameplay stats/test results. |
| Purpose Gate | PASS | Wood contains graphs/options; texture, rough outlines and rays follow Figma; gold marks action/selection/winner; each screenshot has actual game content. Removing power-ups reduces unrelated chrome. Detector exceptions explained above. |
| Liveliness | PASS | ENERGY 3 / RHYTHM 2 / MOTION 2: original cast, chalk ink, stage lighting; one primary focal point per state; large round/final result, quieter answer controls. Reduced-motion lane animation was checked. |
| Craftsmanship / Quality | PASS for verified paths | Whole normal session plus protocol recovery checked, 17 tests passing, clean JS syntax, retained input/focus, no observed horizontal overflow/broken assets at recorded sizes. Not a blanket certification of every device or accessibility mode. |

### Explicit verification limits

UNTESTED: physical Safari/iOS/Android keyboard, projector-distance legibility, real sound output, screen reader/forced-colors/200% zoom, and exhaustive browser tie-break/revoke/offline states. Socket.IO recovery/revoke and tie-ranking behavior have protocol/unit coverage, not a claim of visual coverage for those states. The development-dependency advisory remains separate from this UI gate.

## Evidence files

All screenshot paths below are relative to `anti-slop/evidence-003/`:

- Laptop: `laptop-empty-lobby.png`, `laptop-full-lobby.png`, `laptop-intro.png`, `laptop-question-1.png` through `laptop-question-5.png`, `laptop-reveal.png`, `laptop-standings.png`, `laptop-paused.png`, `laptop-podium.png`.
- Phone: `phone-join.png`, `phone-lobby.png`, `phone-practice.png`, `phone-question-1.png` through `phone-question-5.png`, `phone-locked.png`, `phone-summary.png`, `phone-standings.png`, `phone-paused.png`, `phone-room-full.png`, `phone-final.png`.
- Operator: `operator-lobby.png`.
- Machine-readable: `browser-results.json`, `contrast-results.json`.

If an old `npm start` process is still running, restart it to load the changed backend; refreshing alone only reloads frontend files. Existing match data was not deleted by this pass.
