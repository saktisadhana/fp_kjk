const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
const context = { window: {} };
vm.runInNewContext(source('js/graphs.js'), context);
const { enc } = context.window.Graphs;
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

test('encoding rectangles and label anchors stay inside every supported viewBox', () => {
  for (const w of [360, 420, 600, 760]) {
    for (const h of [220, 260, 270, 360]) {
      for (const bits of [2, 3, 4]) {
        for (let level = 0; level < 2 ** bits; level++) {
          for (const answer of [null, level.toString(2).padStart(bits, '0')]) {
            const svg = enc({ bits, level }, { w, h, bits: answer });
            const label = `${w}×${h}, ${bits} bits, level ${level}, answer ${answer}`;
            assert.match(svg, new RegExp(`viewBox="0 0 ${w} ${h}"`));
            const rectangles = [...svg.matchAll(/<rect\b[^>]*>/g)];
            assert.equal(rectangles.length, 2 ** bits + bits, label);
            for (const [tag] of rectangles) {
              const a = attrs(tag), x = +a.x, y = +a.y, width = +a.width, height = +a.height;
              const stroke = +a['stroke-width'] / 2;
              assert.ok(width > 0 && height > 0, `${label}: positive rectangle dimensions`);
              assert.ok(x - stroke >= 0 && y - stroke >= 0 && x + width + stroke <= w && y + height + stroke <= h,
                `${label}: rectangle outside viewBox: ${tag}`);
            }
            for (const [, tag, value] of svg.matchAll(/(<text\b[^>]*>)([^<]*)<\/text>/g)) {
              const a = attrs(tag);
              assert.ok(+a.x >= 0 && +a.x <= w && +a.y >= 0 && +a.y <= h, `${label}: label anchor outside viewBox: ${value}`);
              // A conservative text envelope catches edge-hugging labels without pretending
              // to measure font glyphs; the browser suite separately verifies getBBox().
              const font = +(a.style?.match(/font-size:([\d.]+)/)?.[1] || (a.class === 'g-axis' ? 15 : 17));
              const span = value.length * font * 0.7;
              const left = +a.x - (a['text-anchor'] === 'end' ? span : a['text-anchor'] === 'middle' ? span / 2 : 0);
              assert.ok(left >= 0 && left + span <= w && +a.y - font >= 0 && +a.y + font * 0.25 <= h,
                `${label}: estimated label envelope outside viewBox: ${value}`);
            }
          }
        }
      }
    }
  }
});

test('responsive encoding preserves the highlighted level, answer bits and descending weights', () => {
  const stim = { bits: 4, level: 10 };
  for (const w of [360, 420, 600, 760]) {
    const first = enc(stim, { w, bits: '1010' });
    assert.equal(first, enc(stim, { w, bits: '1010' }), 'rendering is deterministic');
    assert.deepEqual(stim, { bits: 4, level: 10 }, 'rendering never mutates the stimulus');
    const rects = [...first.matchAll(/<rect\b[^>]*>/g)].map(([tag]) => attrs(tag));
    assert.equal(rects[10].fill, '#f2b632', 'level ten remains highlighted');
    assert.deepEqual(rects.slice(16).map((a) => a.fill), ['#f2b632', 'white', '#f2b632', 'white']);
    const labels = [...first.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.deepEqual(labels.slice(-9), ['1', '8', '0', '4', '1', '2', '0', '1', 'bobot']);
    assert.ok(labels.includes('level 10'));
    assert.equal([...enc(stim, { w }).matchAll(/>\?<\/text>/g)].length, 4, 'question mode reveals no answer');
  }
});

function hostHtml(snapshot) {
  const nodes = new Map(), events = {};
  const node = () => ({ innerHTML: '', textContent: '', dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, append() {}, setAttribute() {}, addEventListener() {}, firstChild: {}, lastChild: {} });
  const get = (selector) => { if (!nodes.has(selector)) nodes.set(selector, node()); return nodes.get(selector); };
  const document = { querySelector: get, querySelectorAll: () => [], createElement: node, addEventListener() {}, body: { dataset: {} } };
  const SA = { esc: String, PLAYER: {}, connect: () => ({ on: (event, callback) => { events[event] = callback; } }), bunting: () => '', prof: () => '', setHtml: (el, html) => { el.innerHTML = html; }, countdownText() {} };
  vm.runInNewContext(source('js/host.js'), { SA, Graphs: context.window.Graphs, document, location: { pathname: '/host' }, innerWidth: 1440, innerHeight: 810, addEventListener() {}, clearInterval() {}, clearTimeout() {}, setTimeout() {} });
  events['session.snapshot']({ heatId: 'geometry-test', revision: 1, roundIdx: 0, rounds: [], players: [], round: { id: 'enc', title: 'Encoding', lead: 'Tulis bit', prof: { intro: '' } }, ...snapshot });
  return nodes.get('#screen').innerHTML;
}

test('intro score guide keeps all four scores with concise copy and board insets', () => {
  const html = hostHtml({ phase: 'demo' });
  assert.match(html, /25, 18, 11, 5/);
  assert.match(html, /Benar tercepat: ke-1, 2, 3, sisanya/);
  const css = source('css/host.css');
  const board = css.match(/\.score-guide \.board\s*\{([^}]+)\}/)[1];
  assert.match(board, /padding:\s*12px 24px/, 'score copy needs a genuine inner gutter');
  assert.match(board, /text-align:\s*center/);
  assert.match(css.match(/\.score-guide \.pt\s*\{([^}]+)\}/)[1], /line-height:\s*1\.25/);
});

test('answer bursts keep bank labels in a balanced, padded inner region', () => {
  const { ROUNDS, labelOf } = require('../server/bank');
  const questions = ROUNDS.flatMap((round) => [round.practice, ...round.slots.flatMap(Object.values), ...Object.values(round.backup)]);
  for (const q of questions) {
    const label = labelOf(q, q.answer);
    const html = hostHtml({ phase: 'reveal', reveal: [{ slot: 0, q: { ...q, answerLabel: label }, perPlayer: [], wrong: 0 }] });
    const burst = html.match(/<div class="burst pop"[^>]*>(.*?)<\/div>/s)[1];
    const text = burst.match(/<b style="font-size:([\d.]+)px">([^<]*)<\/b>/);
    assert.equal(text[2], label, 'the full answer label is preserved');
    if (label.length > 20) assert.ok(+text[1] <= 26, `${label}: long labels need a smaller display size`);
  }
  const rule = source('css/host.css').match(/\.burst b\s*\{([^}]+)\}/)[1];
  assert.match(rule, /max-width:\s*58%/, 'keep text away from the star points at the actual 290px burst size');
  assert.match(rule, /padding:\s*8px 0/);
  assert.match(rule, /text-wrap:\s*balance/);
  assert.match(rule, /line-height:\s*1\.12/);
  assert.match(rule, /overflow-wrap:\s*anywhere/);
});
