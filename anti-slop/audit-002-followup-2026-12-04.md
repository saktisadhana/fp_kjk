# Audit 002 follow-up · fixes 1-5 and 9-11 · 2026-12-04

Approved by the user: 1, 2, 3, 4, 5, 9, 10, 11. Numbers 6-8 and 12-21 were not touched.

## What was fixed

| # | Fix | Where |
|---|---|---|
| 1 | Two shared SVG roughen filters (`#chalk`, `#chalk-bold`: feTurbulence + feDisplacementMap) injected once by `common.js`. Outlined shapes (`.btn`, `.bubble`, `.pblock`, lane track and fill, `.pchip`, `.chalk-box`) paint border, fill and drop shadow on a `::before` layer that runs through `filter:url(#chalk)`, so the edge wobbles and the label text stays crisp. Timer ring uses the same filter. | `public/js/common.js`, `public/css/arena.css`, `public/css/host.css`, `public/css/join.css` |
| 2 | Floor line is now a wavy hand-drawn SVG path with its own displacement filter, repeated across the stage. | `public/css/arena.css` (`.floor::before`) |
| 3 | Big number stickers use `.chalk-text` (roughen filter, 7-12px ink stroke). Podium scores are cream, the winner gold. Seat results, lane scores, phone rank and phone lane scores use it too. | `host.js`, `host.css`, `join.js`, `join.css` |
| 4 | `SA.CHECK` / `SA.CROSS` redrawn as brush strokes: thick ink under-stroke, green or red brush stroke, cream highlight streak, all through `#chalk-bold`. | `public/js/common.js` |
| 5 | A data-URI grain (`--grain`, dark and light specks) sits over every chalk fill: podium blocks, lane bars, gold buttons, power chips, phone bars. | `public/css/arena.css` and the files above |
| 9 | P2 phone lobby rebuilt: seat letter, critter in a spotlight cone, name as a huge chalk sticker, "Tunggu host mulai, ya!", seat count. Power-up help folded into one `<details>` line so the critter stays the focal point. Top bar and own-critter dock hidden on this screen. | `join.js` `lobby()`, `join.css` |
| 10 | P3 phone question rebuilt: HUD (own critter, name, tier, points, "soal x/4", stopwatch), prompt on the wall, graph in its own WoodBoard, power chips, then one WoodBoard per option with a round navy letter. Long labels drop to 22px. The demo practice question uses flat chalk boxes. | `join.js` `hud()`, `answerUi()`, `join.css` |
| 11 | P6 phone final rebuilt: rays (only when on the podium), "Kamu peringkat", huge chalk rank number, "dari N", one-line verdict, 500 flag, thin chalk lanes with the critter head at the bar end and the score after it, own row in a dashed outline. | `join.js` `podium()`, `join.css` |

Added during verification (inside #10): the focus ring now covers every `.opt` button, so the flat practice options also show a 4px cream ring.

## Evidence

- Visual check in the built-in browser with 7 bots plus one phone at 390x844 and the laptop at 1440x810. Screens checked:
  - P2 lobby
  - P3 question: HUD, prompt on the wall, wood options, chalk chips
  - L4 reveal stamps over the seats
  - P6 final
  - L5 podium, from an earlier full-resolution `impeccable shot`: beaded edges, grainy fills, cream and gold scores, rough floor line
- P6 at 390 wide: `scrollWidth` 390, no horizontal overflow.
- `node --check` on every file in `public/js`: clean.
- `npm test`: 4 of 4 pass.
- `npm run e2e`: E2E OK. Covers 5 rounds, the podium, restart from SQLite, a crash mid-question and operator pairing.
- Impeccable detector on the six changed files: 11 hits, none new.
  - 10 "bounce-easing" advisories are the existing pop, hop and wobble motion. The cartoon brief keeps it on purpose; audit 002 lists it under "Not slop".
  - 1 "side-tab" hit is the winner ribbon `.ribbon`. That is finding #8, which was not approved.

## Delivery Gate

### Block 1: Hard Gate

- R-02 PASS: `grep` finds no em dash in `join.js`, `common.js`, `host.js`, `join.css`.
- R-03 PASS: phone screens checked at 390x844; P6 `scrollWidth` equals the viewport; long option labels shrink to 22px instead of overflowing.
- R-17 PASS: every number on screen is live game data (points, rank, seat count, 500 max).
- R-18 PASS: no testimonials.
- R-23 PASS: no new assets; critters, rays and WoodBoard come from Figma v5.
- R-24 PASS: no navbar.
- R-25 FAIL (open, #17 not approved): the folded "Kontrol host" toggle still sits at opacity 0.3.
- R-26 PASS: every new control works (options answer, power chips use a power-up, `details` opens the help).
- R-27 PASS: late answer, sending, locked, reconnecting and host-offline states still render on the rebuilt screens.
- R-28 PASS: no FAQ.
- R-32 FAIL (open, #20 not approved): power chips, tier buttons and operator buttons still use the browser's default focus ring. New controls from this pass (options, `summary`) have the 4px cream ring.
- R-33 PASS: all changes are written in source files.
- R-34 PASS: no theme toggle.
- R-35 PASS: app run with bots through all 5 rounds to the podium; e2e covers every command path.
- R-36 PASS: no claims.
- R-37 PASS: direction is Figma v5 plus the direction notes, dials ENERGY 3 / RHYTHM 2 / MOTION 2.
- R-38 PASS: no fabricated content.
- R-39 FAIL (open, #18 and #19 not approved): the critter jump has no keyboard access; `.btn:disabled` still uses `cursor: default`. New controls from this pass use `not-allowed` when disabled.
- R-40 PASS: no media without size; critters are preloaded SVG with fixed boxes.

### Block 2: Purpose-Gate

- R-01 PASS: gradients appear only on gold buttons and podium blocks, for the chalk-pastel material in Figma.
- R-04 PASS: icons are the power-up badges and lock from the game's own set.
- R-06 PASS: Lilita One display face is the Figma type.
- R-07 PASS: the wall doodles are the identity layer from Figma.
- R-08 PASS: no decorative arrows.
- R-09 PASS: no capsule badges.
- R-10 PASS: no glassmorphism.
- R-12 PASS: hard 4px ink drop shadows only on raised controls, the Figma "lift".
- R-13 PASS: no glow.
- R-14 PASS: option boards are identical on purpose: four equal choices.
- R-19 PASS: each motion has a job (lock-in hop, reveal stagger, podium 3-2-1).
- R-22 PASS: critters are the game's own cast.

### Block 3: Liveliness

- PASS: dials declared (ENERGY 3 / RHYTHM 2 / MOTION 2).
- PASS: output matches the dials: loud chalk stickers, steady screen rhythm, purposeful motion.
- PASS: one focal point per screen (P2 critter, P3 prompt, P6 rank number).
- PASS: whitespace separates the HUD, prompt and options.
- PASS: one accent, gold, for the winner, the active power-up and the primary button.
- PASS: the identity motif is chalk on a sugar-paper wall, now on every outline.
- PASS: Design Read declared in audit 002.

### Block 4: Craftsmanship & Quality Locks

- C-1 PASS: every change traces to a Figma v5 frame.
- C-2 PASS: no dead controls.
- C-3 PASS: the phone screens dropped the extra boards; each section carries game content.
- C-4 FAIL (open): keyboard gaps, same as R-32 and R-39 above.
- C-5 PASS: no claims.
- R-05 PASS: screens follow the game flow, not a web template.
- R-11 PASS: radii vary (round letter badges, square boards).
- R-15 PASS: buttons use Indonesian action copy.
- R-16 PASS: no buzzwords.
- R-20 PASS: the cast and the chalk look are specific to this game.
- R-21 PASS: the light wall comes from Figma.
- R-29 PASS: the palette comes from Figma tokens.
- R-30 PASS: not a clone of another product.
- R-31 PASS: every decision cites a Figma frame.

## Gate result

FAIL on R-25, R-32, R-39 and C-4. All four come from findings #17 to #20 in audit 002, which were not approved for this pass, so they stay open. Nothing added in this pass fails the gate. Approving 17-20 would close the gate.
