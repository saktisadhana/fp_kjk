# Signal Arena: screenshot follow-up

Scope: user-supplied phone result/practice screenshots, phone animation, encoding graphs, intro scoring board, and long answer burst. Changes preserve the existing Figma chalk-party language, colors, fonts and character art. No scoring rules, question keys or classroom data were changed.

## Changes and reasons

- **Bit controls:** replaced tall illustrated toggle switches with simple chalk-edged bit tiles. Weights remain above digits; a live binary/decimal readout explains the selected sum. Gold plus the digit/pressed state communicates selection without relying on color alone. No additional icon library, assets or dependency.
- **Interaction:** bit taps update the existing pressed state, digits, readout and submit label. They do not replace the whole app, timer SVG, avatar or focused button. Same-question peer snapshots preserve that DOM. Screen transitions use a short opacity/6px transform; score counting has no initial delay and lasts 420ms. Reduced motion disables nonessential transitions, idle breathing, jumps and score counting.
- **Short phones:** compact, unframed round introduction above one practice board; no large fixed character dock or unnecessary bottom reservation. Controls fit the tested short viewports. Optional phone graphs use an explicit “Lihat grafik” disclosure because the classroom projector remains the main diagram surface. This is a layout choice, not deletion of the educational graphs.
- **Results:** compact stamp/score/result before an explicit per-question disclosure. Explanations remain available as normal document scrolling. The player header scrolls with the page rather than covering content. A new phase/question resets stale scroll; peer updates within a question do not.
- **Laptop diagrams:** encoding ladder, label and bit-group geometry now derive from the supplied SVG dimensions. All bits and weights fit the actual reveal panel. Long answer bursts reserve a padded inner text region; intro score-board copy has genuine padding.

## Verification

| Check | Result | Evidence |
| --- | --- | --- |
| Unit/regression suite | PASS: 27 tests | `npm run test`; includes bank/scoring/persistence, phone DOM identity/scroll/focus, responsive encoding geometry, score guide and burst content |
| Focused real-browser UI regression | PASS: 30 recorded checks, zero page errors | `npm run test:ui`; `evidence-004/ui-results.json` |
| Short phone layouts | PASS for tested fixtures | 320×568, 360×640 and 390×720; practice, 2/3/4-bit editors, choice questions across the other four rounds; answer controls are inside the viewport and there is no horizontal document overflow |
| Actual DOM continuity | PASS | Touch interaction plus peer snapshot retains the original bit button, timer SVG and avatar; native keyboard behavior also covered by the phone regression tests |
| Scroll recovery | PASS | Open long results, scroll to the bottom, switch to next practice: scroll returns to zero and practice controls remain visible |
| SVG clipping | PASS | Actual browser `getBBox()` on rects and text for 2/3/4-bit laptop reveal diagrams; test also asserts the expected number of ladder/bit rects so a cached earlier reveal cannot create a false pass |
| Results score | PASS | Browser waits for the actual animated score to reach 75 before screenshot capture; summary is not captured during its zero/count-up state |
| Reduced motion | PASS for tested phone lobby and screen transition | Browser inspects subtree animations; CSS overrides and nonanimated score output are in place |
| Full live-protocol browser playthrough | PASS | `npm run test:browser`: player browser plus seven Socket.IO test players, five rounds / 20 questions, operator pairing/commands, pause/resume, keyboard, layout variants and final results; no page errors or failed application assets. Uses a separate server/disposable database |
| Protocol/gameplay/persistence | PASS | `npm run e2e`: five rounds, all eight totals, reconnect, pause/resume, SQLite restart, remote pairing/revocation and interrupted-answer recovery; output ends `E2E OK` |
| Classroom server delivery | PASS for inspected script | GET `/js/join.js` on localhost:3000 returns 200, `Cache-Control: no-cache`, and the updated bit-patching/scroll-reset code. No active classroom session was reset |
| Physical phone FPS/browser chrome/keyboard | UNTESTED | Edge mobile viewport/touch emulation is not a measurement on the user's physical phone; no guaranteed FPS claim |

The focused UI screenshots are **explicit bank-derived test fixtures**, not production score/session observations. `test/ui-regression.js` serves the real frontend code with a fixture socket; `test:browser` separately exercises the real Socket.IO server. Both use isolated test state.

## Visual review and anti-slop gate

Design Read remains classroom game, sugar-paper wall, chalk outlines and wooden learning tools. ENERGY 3 / RHYTHM 2 / MOTION 2. The new controls remove an unrelated switch illustration rather than sterilizing the supplied design.

| Gate | Status and basis |
| --- | --- |
| Hard gate | PASS for scoped tests: controls are real, fixture claims labeled, phone touch/keyboard/state changes exercised, no new theme or unrelated backend change |
| Purpose | PASS: weights and live sum teach encoding; disclosures reduce density without deleting explanations; wood/characters/chalk retain the supplied game identity |
| Liveliness | PASS in inspected screenshots: existing round colors, original characters and chalk marks remain; no new decorative dashboard widgets or fabricated assets |
| Craftsmanship | PASS for measured geometry, interactions and inspected renders; physical-device performance and complete WCAG/screen-reader conformance remain UNTESTED |

Opaque token contrast calculations for ink `#1f1640`: paper `#fff9ec` 16.048569312422686:1, selected gold `#f5c955` 10.719892287126896:1, whiteboard `#fdfdfb` 16.5346330138041:1. These are token pair checks, not a full-page accessibility certification.

## Inspected screenshots

- `evidence-004/phone-practice-360.png`
- `evidence-004/phone-bits-360.png`
- `evidence-004/phone-choices-360.png`
- `evidence-004/phone-summary-360.png`
- `evidence-004/phone-summary-expanded.png`
- `evidence-004/laptop-intro.png`
- `evidence-004/laptop-encoding-reveal.png`
- `evidence-004/laptop-long-answer.png`

Historical audits describe previous layouts. This follow-up supersedes the old tall phone switches, fixed player header/dock and always-expanded phone explanation/graph treatment.
