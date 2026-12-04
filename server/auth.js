// Who gets host controls. Pure functions so every rule has a unit test.
const crypto = require('node:crypto');

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

// timingSafeEqual throws on unequal byte lengths, so compare buffers, not string lengths ("é" is 2 bytes).
function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// A proxy on the same box makes every visitor look like loopback; its forwarding header gives it away.
// Spoofing that header can only take loopback away, never grant it.
const isLocal = (address, headers = {}) =>
  LOOPBACK.includes(address) && !headers['x-forwarded-for'] && !headers.forwarded;

function hostRole({ auth = {}, address, headers }, cfg) {
  if (auth.role !== 'host') return 'screen';
  if (cfg.operatorToken) return sameSecret(auth.key, cfg.operatorToken) ? 'host' : 'denied';
  return isLocal(address, headers) ? 'host' : 'screen';
}

// Blocks a page on another site from opening a socket to us. Node clients send no Origin.
function originAllowed(headers = {}) {
  if (!headers.origin) return true;
  try { return new URL(headers.origin).host === headers.host; } catch { return false; }
}

const secret = () => crypto.randomBytes(16).toString('hex');

module.exports = { sameSecret, isLocal, hostRole, originAllowed, secret };
