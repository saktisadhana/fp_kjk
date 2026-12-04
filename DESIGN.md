# Signal Arena: design direction

## Product and audience

An Indonesian classroom party quiz: one projected laptop stage, up to eight players on phones, and an optional paired operator phone. The primary task is joining a seat, answering the same question as everyone else, then understanding the result. This is a game, not a marketing site.

## Authority and design read

Visual reference: Figma `sKGGC1oWUAjhcOODJyDqWD`, page `146:1555` (v5 Rombak). Laptop lobby `146:1557`, podium `147:2549`, phone question `149:4432`. The approved changes replace individual difficulty choices with a host-selected question set and remove power-ups entirely. Those functional differences intentionally supersede the old Figma level screens.

Design Read: classroom party game; sugar-paper stage, dusty network doodles, ink-outlined chalk lettering, wooden whiteboards, the original eight critters and Prof. Hertz. ENERGY 3 / RHYTHM 2 / MOTION 2.

The local `.claude/skills` guidance supplies layout, hierarchy, accessibility, and verification checks. Its opt-in luxury/marketing recipes do not override the supplied Figma, introduce a landing-page scaffold, or justify new fonts, glass navigation, stock imagery, and scroll effects.

## Tokens and roles

- Ink `#1f1640`: text, outlines, focus contrast.
- Paper `#fff9ec`: chalk lettering, secondary actions, highlights.
- Whiteboard `#fdfdfb`: graphs, answer options and explanations.
- Gold `#f5c955` / `#e8a640`: primary action, selected set, first place.
- Correct `#3fbf6e`, incorrect `#e5484d`: marks, never color alone.
- Round wall/floor colors and seat colors remain the existing Figma-derived tokens in `public/css/arena.css` and `public/js/common.js`.
- Display: self-hosted Lilita One. Body and utilities: self-hosted Rubik.
- Spacing register: 4, 8, 12, 16, 24, 32. Projector composition uses a scaled 1440×810 stage; phones reflow independently instead of shrinking that stage.

## Composition and interaction

- Laptop lobby: title/instructions/action left, QR board right, all eight seat positions on the floor. Set choices live below the primary action, not as feature cards.
- Laptop questions: one clear prompt, one graph board, seats/lock state below. Round introductions explain the shared score rule, not obsolete player levels.
- Laptop results: character, name and points form one podium stack; other players' names sit above their bars. The podium has a visible bottom margin rather than touching the viewport edge.
- Player phone: title/cast/form on entry; one large own critter while waiting; HUD and prompt above wood options; locked choice remains recognizable; round summary leads with a stamp and earned points; final rank leads above compact lanes.
- Phone answering is compact and content-sized: simple chalk bit tiles with weights and a live binary-to-decimal readout, not illustrated pill switches. A bit tap patches the existing controls rather than rebuilding the screen or restarting its timer. Graphs and per-question explanations are explicit disclosures; primary answer controls remain visible on short phone viewports. New phases/questions reset old scroll, while updates within a question preserve position and focus. The player header scrolls with the page instead of covering result text.
- Laptop encoding diagrams derive their ladder and bit-group geometry from their SVG dimensions. Answer bursts reserve an inner text-safe region; score-guide copy has real board insets.
- Operator phone: status and real commands, including set selection only in the lobby. No decorative controls or player-level labels.
- Rays only support podium/final moments. `public/img/sunburst.svg` is the exported Figma Sunburst, not a screenshot of an interface.
- Clickable critters are named native buttons; decorative HUD/lane avatars remain noninteractive. Visible keyboard focus and reduced-motion overrides apply.

## Verification

The follow-up audit records actual test/browser evidence and any limits. A detector result alone is not a visual or usability pass. Historical audit files describe earlier versions, not the current app.
