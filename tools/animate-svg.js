// Turns the raw Figma SVG exports (assets/figma/*.svg) into the animated art the game serves (public/img).
// Run: npm run art
// Motion lives inside each SVG's own <style>, so it plays even through a plain <img> and each file keeps its
// own ids (Figma reuses filter ids across exports; inlining two critters would make them share one filter).
const fs = require('node:fs');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'assets', 'figma');
const OUT = path.join(__dirname, '..', 'public', 'img');

const box = (sel, origin) => `${sel}{transform-box:fill-box;transform-origin:${origin}}`;
const KEYS = `
@keyframes breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.03,.97)}}
@keyframes hop{0%,100%{transform:translateY(0) scale(1,1)}12%{transform:translateY(0) scale(1.07,.92)}42%{transform:translateY(-10px) scale(.96,1.05)}72%{transform:translateY(0) scale(1.05,.95)}}
@keyframes droop{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(2px) scale(1.01,.97)}}
@keyframes ponder{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes wiggle{0%,55%,100%{transform:rotate(0)}66%{transform:rotate(-9deg)}78%{transform:rotate(7deg)}90%{transform:rotate(-3deg)}}
@keyframes wave{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}
@keyframes blink{0%,90%,100%{transform:scaleY(1)}94%{transform:scaleY(.08)}}
@keyframes tap{0%,100%{transform:rotate(0) translateY(0)}50%{transform:rotate(-4deg) translateY(-1.5px)}}
@keyframes float{0%,100%{transform:translateY(0);opacity:1}50%{transform:translateY(-4px);opacity:.7}}
@keyframes glow{50%{opacity:.4}}
@keyframes pump{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-6px) rotate(-3deg)}}
@keyframes shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-2px)}40%,80%{transform:translateX(2px)}}
@keyframes scratch{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
@keyframes point{0%,100%{transform:rotate(0)}40%{transform:rotate(-10deg)}60%{transform:rotate(-6deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

function critterStyle(seat, mood) {
  const lag = -('ABCDEFGH'.indexOf(seat) * 0.37).toFixed(2); // eight seats should not breathe in unison
  const body = { idle: 'breathe 2.6s ease-in-out', happy: 'hop .9s ease-in-out', sad: 'droop 3.6s ease-in-out', think: 'ponder 3.2s ease-in-out' }[mood];
  return [
    box('#art', '50% 100%'), `#art{animation:${body} ${lag}s infinite}`,
    box('#antenna-ears,#headset-band,#ears,#signal-spikes,#bear-ears,#satellite-hat', '50% 100%'),
    `#antenna-ears,#headset-band,#ears,#signal-spikes,#bear-ears,#satellite-hat{animation:wiggle 3.4s ease-in-out ${lag}s infinite}`,
    box('#cable-tail', '0% 0%'), '#cable-tail{animation:wave 1.6s ease-in-out infinite}',
    box('#left-upper-tentacle,#left-lower-tentacle', '100% 50%'), box('#right-upper-tentacle,#right-lower-tentacle', '0% 50%'),
    '#left-upper-tentacle,#right-lower-tentacle{animation:wave 1.8s ease-in-out infinite}',
    '#right-upper-tentacle,#left-lower-tentacle{animation:wave 1.8s ease-in-out -.9s infinite}',
    mood === 'happy' ? '' : `${box('#eyes,#bear-eyes', '50% 50%')}#eyes,#bear-eyes{animation:blink 4.2s ${lag}s infinite}`,
    box('#smartphone', '50% 100%'), '#smartphone{animation:tap 1.7s ease-in-out infinite}',
    '#mood{animation:float 1.9s ease-in-out infinite}',
    '#belly-light{animation:glow 1.3s ease-in-out infinite}',
  ].join('');
}

function profStyle(pose) {
  const part = {
    point: `${box('#wooden-pointer,#pointing-hand', '100% 100%')}#wooden-pointer,#pointing-hand{animation:point 1.6s ease-in-out infinite}`,
    cheer: `${box('#cheering-arms', '50% 100%')}#cheering-arms{animation:pump .55s ease-in-out infinite}`,
    shocked: '#shocked-hands{animation:shake .5s linear infinite}',
    think: `${box('#thinking-scratching-hand', '50% 100%')}#thinking-scratching-hand{animation:scratch .5s ease-in-out infinite}`,
  }[pose];
  const body = { point: 'breathe 3s ease-in-out', cheer: 'hop .9s ease-in-out', shocked: 'shake .6s linear', think: 'ponder 3.4s ease-in-out' }[pose];
  return `${box('#art', '50% 100%')}#art{animation:${body} infinite}${box('[id$="-cap"]', '50% 100%')}[id$="-cap"]{animation:wiggle 3.8s ease-in-out infinite}${part}`;
}

fs.mkdirSync(OUT, { recursive: true });
for (const file of fs.readdirSync(SRC).filter((f) => f.endsWith('.svg'))) {
  let svg = fs.readFileSync(path.join(SRC, file), 'utf8');
  // Everything drawn before the art group is the Figma page and frame backdrop (grey fill, border), not art.
  const art = svg.indexOf('<g id="art"');
  svg = svg.slice(0, art).replace(/<(rect|path)\b[^>]*\/>\n?/g, '') + svg.slice(art);
  // Figma's grain/noise effects (feTurbulence) would be recomputed every animation frame: drop them for speed.
  svg = svg.replace(/ filter="url\(#filter\d+_gn_[^)]*\)"/g, '');
  const crit = file.match(/^critter-([A-H])-(idle|happy|sad|think)\.svg$/);
  const prof = file.match(/^prof-(point|cheer|shocked|think)\.svg$/);
  let css;
  if (crit) css = critterStyle(crit[1], crit[2]);
  else if (prof) {
    // Poses are 79-118 wide: one shared, bottom-aligned canvas keeps him from jumping when the pose changes.
    svg = svg.replace(/width="([\d.]+)" height="([\d.]+)" viewBox="0 0 [\d.]+ [\d.]+"/, (_, w, h) =>
      `width="156" height="184" viewBox="${((w - 156) / 2).toFixed(1)} ${(h - 180).toFixed(1)} 156 184"`);
    css = profStyle(prof[1]);
  } else continue;
  svg = svg.replace(/(<svg[^>]*>)/, `$1<style>${KEYS}${css}</style>`);
  fs.writeFileSync(path.join(OUT, file), svg);
  console.log('wrote', file);
}
