// Question banks for the five rounds, transcribed from 01–05_*.md.
// Each slot has three neutral variants. Three groups play one after another and
// each group gets its own version of every slot, so a later group cannot copy an earlier one: see questionFor().
// Keys (answer, explain) never leave the server before the deadline: see publicQuestion().

const num = (v, d = 1) => Math.abs(v).toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
const signed = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(v, d);
const volt = (mV) => signed(mV / 1000) + ' V';
const o = (id, label) => ({ id, label });

// ---------- Nyquist ----------
const fsOpt = (k) => o('fs' + Math.round(k * 1000), num(k) + ' kS/s');
const aliasOpt = (k) => o('alias' + Math.round(k * 1000), num(k) + ' kHz');
function nyq(comps, opts, key, explain) {
  const label = comps.map((c) => num(c)).join(' dan ') + ' kHz';
  return {
    kind: 'choice',
    prompt: `Sinyal ${label}. Laju sampling terendah yang aman?`,
    options: opts.map(fsOpt),
    answer: fsOpt(key).id,
    explain,
    stim: { type: 'nyquist', comps, options: opts, key },
  };
}
function alias(f, fs, opts, key, explain) {
  return {
    kind: 'choice',
    prompt: `${num(f)} kHz disampling ${num(fs)} kS/s. Terdengar sebagai?`,
    options: opts.map(aliasOpt),
    answer: aliasOpt(key).id,
    explain,
    stim: { type: 'nyquist', comps: [f], fs, alias: true, key },
  };
}

// ---------- Kuantisasi ----------
const lvlOpt = (mV) => o(`level_${mV}mV`, volt(mV));
function quant(range, bits, x, opts, key, explain) {
  return {
    kind: 'choice',
    prompt: `Sampel ${volt(x)}, ${bits} bit, rentang ±${range / 1000} V. Masuk level mana?`,
    options: opts.map(lvlOpt),
    answer: lvlOpt(key).id,
    explain,
    stim: { type: 'quant', min: -range, max: range, bits, x, key },
  };
}
function budget(range, maxErr, opts, key, explain) {
  return {
    kind: 'choice',
    prompt: `Rentang ±${range / 1000} V, error maksimum ${num(maxErr / 1000, 2)} V. Bit paling hemat?`,
    options: opts.map((b) => o('bits' + b, b + ' bit')),
    answer: 'bits' + key,
    explain,
    stim: { type: 'quantBudget', min: -range, max: range, maxErr, bits: opts, key },
  };
}

// ---------- Encoding ----------
function enc(bits, level) {
  const answer = level.toString(2).padStart(bits, '0');
  const weights = Array.from({ length: bits }, (_, i) => 2 ** (bits - 1 - i));
  const on = weights.filter((w, i) => answer[i] === '1');
  return {
    kind: 'bits',
    width: bits,
    prompt: `Tulis level ${level} sebagai ${bits} bit.`,
    answer,
    explain: on.length > 1 ? `${on.join(' + ')} = ${level}, jadi ${answer}.` : on.length ? `Bobot ${on[0]} saja, jadi ${answer}.` : `Level 0: semua bit mati, ${answer}.`,
    stim: { type: 'enc', bits, level },
  };
}

// ---------- µ-law ----------
function mu(prompt, a, b, key, explain, stim) {
  return { kind: 'choice', shuffle: true, prompt, options: [a, b], answer: key, explain, stim: { type: 'mulaw', ...stim } };
}

// ---------- DM ----------
// One staircase per version, all from 0 with Δ = 0.25. ref = height before the tap.
function dmStep(t, ref, prev, extra) {
  const bit = t >= ref ? '1' : '0';
  const next = ref + (bit === '1' ? 0.25 : -0.25);
  const trick = prev !== undefined && t > prev !== (bit === '1');
  return {
    kind: 'choice',
    prompt: `Target ${signed(t)}. Tangga sekarang ${signed(ref)}. Naik atau turun?`,
    options: [o('1', '▲ Naik'), o('0', '▼ Turun')],
    answer: bit,
    explain: `Target ${t >= ref ? 'di atas' : 'di bawah'} tangga: bit ${bit}, tangga jadi ${signed(next)}.` + (trick ? ' Arah target menipu!' : ''),
    stim: { type: 'dm', delta: 0.25, ref, next, target: t, prev, ...extra },
  };
}
function dmSeq(targets, prev) {
  let ref = 0;
  return targets.map((t, i) => {
    const q = dmStep(t, ref, i ? targets[i - 1] : prev, { targets, first: prev, step: i });
    ref = q.stim.next;
    return q;
  });
}
const dmSet1 = dmSeq([-0.8, -1.0, 0.6, 0.9]);
const dmSet2 = dmSeq([0.6, 0.4, 0.1, -0.2]);
const dmSet3 = dmSeq([-0.2, -0.7, -0.6, -0.65], -0.5);
const dmOne = (prev, t, ref) => dmStep(t, ref, prev, { targets: [t], first: prev, step: 0 });

const ROUNDS = [
  {
    id: 'nyq', no: 1, hue: 'nyquist', topic: 'Nyquist', title: 'Kejar Nyquist',
    lead: 'Pilih laju sampling terendah yang aman.',
    prof: {
      intro: 'Lihat frekuensi tertinggi, lalu pilih laju sampling terendah yang masih aman: minimal 2 × frekuensi itu.',
      active: 'Ingat: 2 × komponen tertinggi. Lalu pilih yang paling hemat!',
      manyWrong: 'Wah, {n} orang kena aliasing! Cek lagi: 2 × komponen tertinggi.',
    },
    practice: nyq([1.5], [2, 4, 6], 4, 'Ambang 3 kS/s, jadi 4 kS/s paling hemat.'),
    slots: [
      {
        0: nyq([2], [2, 5, 10], 5, 'Ambang 4 kS/s, jadi 5. Pada 2 kS/s nada terlihat diam.'),
        1: nyq([1], [1.5, 3, 6], 3, 'Ambang 2 kS/s, jadi 3 kS/s.'),
        2: nyq([2, 7], [10, 16, 30], 16, '7 kHz menentukan ambang 14 kS/s, jadi 16.'),
      },
      {
        0: nyq([4], [10, 4, 20], 10, 'Ambang 8 kS/s. 20 aman, tapi dua kali lebih boros.'),
        1: nyq([3], [12, 4, 8], 8, 'Butuh minimal 6 kS/s, jadi 8. Di 4 kS/s, 3 kHz terbaca 1 kHz.'),
        2: alias(5, 8, [3, 5, 13], 3, 'Ambang 10 kS/s tidak terpenuhi: 8 − 5 = 3 kHz.'),
      },
      {
        0: nyq([5], [12, 25, 6], 12, 'Ambang 10 kS/s. 6 kS/s di bawah ambang.'),
        1: nyq([2.5], [4, 12, 6], 6, 'Ambang 5 kS/s, jadi 6. Pilihan 12 menggandakan sampel.'),
        2: nyq([3, 4.5], [8, 10, 12], 10, '4,5 kHz menentukan ambang 9 kS/s, jadi 10.'),
      },
      {
        0: nyq([10], [50, 15, 25], 25, 'Ambang 20 kS/s. 15 kS/s di bawah ambang.'),
        1: nyq([1, 4], [6, 10, 16], 10, '4 kHz menentukan ambang 8 kS/s, jadi 10.'),
        2: alias(6, 8, [2, 6, 14], 2, 'Alias = 8 − 6 = 2 kHz. 14 kHz tidak muncul di bawah 4 kHz.'),
      },
    ],
    backup: {
      0: nyq([6], [8, 15, 30], 15, 'Ambang 12 kS/s, jadi 15.'),
      1: nyq([2, 5], [8, 12, 20], 12, '5 kHz butuh di atas 10 kS/s. Di 8 kS/s, 5 kHz hilang identitas.'),
      2: nyq([2.5, 6], [10, 13, 20], 13, '6 kHz menentukan ambang 12 kS/s, jadi 13.'),
    },
  },
  {
    id: 'kua', no: 2, hue: 'quant', topic: 'Kuantisasi', title: 'Pasang Level',
    lead: 'Cari interval sampel, ambil titik tengahnya.',
    prof: {
      intro: 'Bagi rentang jadi 2ⁿ interval. Sampel disimpan di titik tengah intervalnya.',
      active: 'Cari interval tempat sampel jatuh, lalu ambil titik tengahnya.',
      manyWrong: '{n} orang meleset! Level ada di tengah interval, bukan di batasnya.',
    },
    practice: quant(4000, 2, 2200, [1000, 3000, 2000], 3000, 'Interval [+2, +4), titik tengah +3 V.'),
    slots: [
      {
        0: quant(4000, 2, 2600, [1000, 3000, 2000], 3000, 'Interval [+2, +4), level +3 V, error 0,4 V.'),
        1: quant(4000, 3, 2300, [1500, 2500, 3500], 2500, 'Interval [+2, +3), level +2,5 V, indeks 6.'),
        2: quant(8000, 3, -2600, [-3000, -2000, -1000], -3000, 'Δ = 2 V, interval [−4, −2), level −3 V.'),
      },
      {
        0: quant(4000, 2, 1500, [2000, 1000, 3000], 1000, '+2 V itu batas interval, levelnya +1 V.'),
        1: quant(4000, 3, -1200, [-500, -2500, -1500], -1500, 'Interval [−2, −1), level −1,5 V.'),
        2: quant(4000, 3, -3300, [-3500, -3000, -2500], -3500, 'Interval [−4, −3), level −3,5 V, indeks 0.'),
      },
      {
        0: quant(4000, 2, 3800, [3000, 4000, 2000], 3000, 'Level teratas +3 V, bukan +4 V.'),
        1: quant(4000, 2, 200, [1000, 0, 2000], 1000, 'Empat level: −3, −1, +1, +3 V. Jadi +1 V.'),
        2: quant(8000, 2, -500, [-2000, 0, -1000], -2000, 'Δ = 4 V, level −6, −2, +2, +6. Jadi −2 V.'),
      },
      {
        0: quant(4000, 2, 600, [0, 1000, 2000], 1000, 'Interval [0, +2), level +1 V.'),
        1: budget(4000, 500, [2, 3], 3, '3 bit: Δ = 1 V, batas 0,5 V. 2 bit batasnya 1 V.'),
        2: budget(8000, 500, [3, 4, 5], 4, '4 bit: Δ = 16/16 = 1 V, batas 0,5 V.'),
      },
    ],
    backup: {
      0: quant(4000, 2, 3200, [3000, 2000, 4000], 3000, 'Level teratas +3 V, error 0,2 V.'),
      1: quant(8000, 3, -4900, [-4000, -5000, -6000], -5000, 'Interval [−6, −4), titik tengah −5 V.'),
      2: quant(8000, 4, -5300, [-5500, -5000, -4500], -5500, 'Δ = 1 V, interval [−6, −5), level −5,5 V.'),
    },
  },
  {
    id: 'enc', no: 3, hue: 'encoding', topic: 'Encoding', title: 'Rakit Bit',
    lead: 'Nyalakan bobot yang jumlahnya pas, lalu Kirim.',
    prof: {
      intro: 'Indeks level jadi kata biner. Bobot terbesar di kiri. Level 6 pada 3 bit = 110.',
      active: 'Bobotnya 4, 2, 1. Nyalakan yang jumlahnya pas!',
      manyWrong: '{n} kata meleset! Jumlahkan bobot yang menyala, harus sama dengan level.',
    },
    practice: enc(3, 6),
    slots: [
      { 0: enc(2, 3), 1: enc(3, 1), 2: enc(4, 9) },
      { 0: enc(2, 0), 1: enc(3, 2), 2: enc(4, 6) },
      { 0: enc(2, 2), 1: enc(3, 4), 2: enc(4, 13) },
      { 0: enc(2, 1), 1: enc(3, 3), 2: enc(4, 10) },
    ],
    backup: { 0: enc(2, 2), 1: enc(3, 5), 2: enc(4, 7) },
  },
  {
    id: 'mul', no: 4, hue: 'mulaw', topic: 'µ-law', title: 'Cari Detail',
    lead: 'Level rapat di dekat nol, jarang di dekat puncak.',
    prof: {
      intro: 'µ-law menumpuk level dekat nol. Bisikan jadi teliti, teriakan jadi kasar.',
      active: 'Lihat bar pink: makin lebar, makin kasar.',
      manyWrong: '{n} orang terkecoh! Jumlah level tetap, jadi ada yang dikorbankan.',
    },
    practice: mu('µ = 0 artinya?', o('linear', 'Tanpa companding'), o('maks', 'Kompresi paling kuat'), 'linear', 'µ = 0 berarti pemetaan lurus, celah sama rata.', { mu: 0 }),
    slots: [
      {
        0: mu('Bisikan lewat µ=255. Hasilnya?', o('teliti', 'Teliti, level rapat'), o('kasar', 'Kasar, level jarang'), 'teliti', 'Celah pertama 0,005, jauh lebih rapat dari 0,14.', { mu: 255, focus: 'pelan' }),
        1: mu('µ makin besar. Dampaknya bagi sinyal keras?', o('kasar', 'Makin kasar, noise membesar'), o('teliti', 'Makin teliti, level rapat'), 'kasar', 'Celah dekat puncak melebar dari 0,14 jadi 0,55.', { mu: 255, focus: 'keras' }),
        2: mu('Celah pertama 0,041. Pengaturannya?', o('mu10', 'µ = 10'), o('mu255', 'µ = 255'), 'mu10', 'Celah pertama µ=255 itu 0,005, tanpa companding 0,14.', { mu: 10, focus: 'pelan' }),
      },
      {
        0: mu('Teriakan lewat µ=255. Hasilnya?', o('kasar', 'Kasar, level jarang'), o('teliti', 'Teliti, level rapat'), 'kasar', 'Celah dekat puncak 0,55, hampir 4× dari 0,14.', { mu: 255, focus: 'keras' }),
        1: mu('µ makin besar. Dampaknya bagi sinyal pelan?', o('teliti', 'Makin teliti, level rapat'), o('kasar', 'Makin kasar, noise membesar'), 'teliti', 'Celah pertama menyempit dari 0,14 jadi 0,005.', { mu: 255, focus: 'pelan' }),
        2: mu('Mana yang punya level di bawah 0,02?', o('mu10', 'µ = 10'), o('mu255', 'µ = 255'), 'mu255', 'µ=255: level 0,005 dan 0,015. µ=10 baru 0,041.', { mu: 255, focus: 'pelan' }),
      },
      {
        0: mu('Level ditumpuk dekat nol. Siapa yang untung?', o('pelan', 'Sinyal pelan'), o('keras', 'Sinyal keras'), 'pelan', 'Bar sinyal pelan memendek, bar sinyal keras memanjang.', { mu: 255, focus: 'pelan' }),
        1: mu('Tanpa companding, jarak level pelan dan keras?', o('sama', 'Sama rata'), o('rapat', 'Lebih rapat di sinyal pelan'), 'sama', 'Kuantisasi seragam: jarak 1/7 ≈ 0,14 di semua amplitudo.', { mu: 0 }),
        2: mu('µ=10 diganti µ=255. Celah pertama mengecil?', o('kurang10', 'Kurang dari 10×'), o('lebih25', 'Lebih dari 25×'), 'kurang10', '0,041 ÷ 0,005 ≈ 8,6. Lebih dari 25× itu dari tanpa companding.', { mu: 255, focus: 'pelan' }),
      },
      {
        0: mu('Bit tetap 4. Bisa teliti di semua amplitudo?', o('tidak', 'Tidak, ada yang dikorbankan'), o('bisa', 'Bisa, tinggal naikkan µ'), 'tidak', 'Level tetap. Rapat dekat nol dibayar celah 0,55 dekat puncak.', { mu: 255, focus: 'keras' }),
        1: mu('Telepon memakai µ=255. Kenapa?', o('pelan', 'Suara bicara banyak yang pelan'), o('keras', 'Supaya suara keras lebih jernih'), 'pelan', 'Level dipindah ke dekat nol, harganya dibayar sinyal keras.', { mu: 255, focus: 'pelan' }),
        2: mu('µ=255: celah dekat puncak 0,55. Dibanding 0,14?', o('kasar4', 'Hampir 4× lebih kasar'), o('teliti4', 'Hampir 4× lebih teliti'), 'kasar4', '0,55 ÷ 0,14 ≈ 3,8. Celah lebar, noise lebih besar.', { mu: 255, focus: 'keras' }),
      },
    ],
    backup: {
      0: mu('Mau bisikan jernih. Pilih?', o('mubesar', 'Pakai µ besar'), o('linear', 'Tanpa companding'), 'mubesar', 'Celah pertama µ=255 0,005, tanpa companding 0,14.', { mu: 255, focus: 'pelan' }),
      1: mu('Mana yang lebih teliti untuk bisikan?', o('mu10', 'µ = 10'), o('mu255', 'µ = 255'), 'mu255', 'Jarak level pertama µ=255 0,005, µ=10 masih 0,041.', { mu: 255, focus: 'pelan' }),
      2: mu('Celah pertama 0,14. Pengaturannya?', o('linear', 'Tanpa companding'), o('mu10', 'µ = 10'), 'linear', '1/7 ≈ 0,14, sedangkan µ=10 memberi 0,041.', { mu: 0 }),
    },
  },
  {
    id: 'dm', no: 5, hue: 'dm', topic: 'Delta Modulation', title: 'Kejar Kurva',
    lead: 'Satu bit per langkah: naik atau turun Δ.',
    prof: {
      intro: 'Bit 1 naik Δ, bit 0 turun Δ. Bandingkan target dengan tangga sekarang.',
      active: 'Bandingkan target dengan tangga sekarang, bukan target sebelumnya!',
      manyWrong: '{n} orang ikut arah target. Lihat tangganya, bukan arah kurva!',
    },
    practice: dmOne(undefined, 0.5, 0),
    slots: [0, 1, 2, 3].map((i) => ({ 0: dmSet1[i], 1: dmSet2[i], 2: dmSet3[i] })),
    backup: {
      0: dmOne(undefined, -0.9, 0),
      1: dmOne(0.8, 0.65, 0.5),
      2: dmOne(-0.9, -0.4, -0.25),
    },
  },
];

// Tie-break questions (positions 1–3 only): numeric error in mV, closest wins.
const TIEBREAK = [
  { prompt: 'Sampel +2,3 V, 3 bit, rentang ±4 V. Berapa error kuantisasinya (mV)?', answer: 200, explain: 'Level +2,5 V, error 0,2 V = 200 mV.', stim: { type: 'quant', min: -4000, max: 4000, bits: 3, x: 2300 } },
  { prompt: 'Sampel +2,6 V, 2 bit, rentang ±4 V. Berapa error kuantisasinya (mV)?', answer: 400, explain: 'Level +3 V, error 0,4 V = 400 mV.', stim: { type: 'quant', min: -4000, max: 4000, bits: 2, x: 2600 } },
  { prompt: 'Sampel −1,2 V, 3 bit, rentang ±4 V. Berapa error kuantisasinya (mV)?', answer: 300, explain: 'Level −1,5 V, error 0,3 V = 300 mV.', stim: { type: 'quant', min: -4000, max: 4000, bits: 3, x: -1200 } },
];

// Group 1, 2 or 3 -> the version it plays. Versions rotate across slots, so every group gets a mix of the
// easier and harder items instead of one group getting all the hard ones. Delta Modulation keeps one staircase per
// group, because each step starts where the previous one ended. slot -1 is the backup question.
const GROUPS = [1, 2, 3];
// Questions played per round. Four fills a 10-minute slot: each group meets every version once, plus one
// more at the version slot 0 gave it (a different question, same difficulty).
const PER_ROUND = 4;
function questionFor(round, slot, group) {
  const g = group - 1;
  const v = round.id === 'dm' ? g : (g + round.no + Math.max(0, slot)) % GROUPS.length;
  return slot < 0 ? round.backup[v] : round.slots[slot][v];
}

// Strip keys. Shuffled options use the order the server stored for this question.
function publicQuestion(q, order) {
  const out = { kind: q.kind, prompt: q.prompt, stim: { ...q.stim, key: undefined, next: undefined } };
  if (q.kind === 'bits') out.width = q.width;
  if (q.options) out.options = order ? order.map((i) => q.options[i]) : q.options;
  return out;
}

function isValidValue(q, value) {
  if (typeof value !== 'string') return false;
  if (q.kind === 'bits') return value.length === q.width && /^[01]+$/.test(value);
  return q.options.some((opt) => opt.id === value);
}

const labelOf = (q, value) => (q.kind === 'bits' ? value : q.options.find((x) => x.id === value)?.label ?? value);

module.exports = { ROUNDS, TIEBREAK, GROUPS, PER_ROUND, questionFor, publicQuestion, isValidValue, labelOf, volt, signed, num };
