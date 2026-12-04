// Everything the server reads from the environment, checked once at startup.
const path = require('node:path');

const yes = (v) => /^(1|true|yes)$/i.test(String(v || '').trim());

function loadConfig(env = process.env) {
  const publicUrl = String(env.PUBLIC_URL || '').trim().replace(/\/+$/, '') || null;
  if (publicUrl) {
    let u;
    try { u = new URL(publicUrl); } catch { u = null; }
    if (!u || !['http:', 'https:'].includes(u.protocol)) {
      throw new Error('PUBLIC_URL harus alamat lengkap dengan http:// atau https://, misalnya https://arena.kampus.ac.id');
    }
  }
  const base = String(env.BASE_PATH || '').trim().replace(/^\/+|\/+$/g, '');
  const operatorToken = String(env.OPERATOR_TOKEN || '').trim() || null;
  const trustProxy = yes(env.TRUST_PROXY);
  // Behind a proxy every request looks like localhost, so the loopback operator would be everyone.
  if (trustProxy && !operatorToken) throw new Error('TRUST_PROXY=1 butuh OPERATOR_TOKEN: di belakang proxy semua orang terlihat seperti localhost.');
  if (trustProxy && !publicUrl) throw new Error('TRUST_PROXY=1 butuh PUBLIC_URL, supaya QR tidak menunjuk ke IP LAN atau localhost.');
  return {
    port: Number(env.PORT || 3000),
    host: String(env.HOST || '0.0.0.0'),
    publicUrl,
    basePath: base ? '/' + base : '',
    dataDir: env.DATA_DIR || path.join(__dirname, '..', 'data'),
    operatorToken,
    trustProxy,
  };
}

module.exports = { loadConfig };
