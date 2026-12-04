const test = require('node:test');
const assert = require('node:assert/strict');
const { sameSecret, isLocal, hostRole, originAllowed, secret } = require('../server/auth');

test('sameSecret compares bytes and never throws', () => {
  assert.equal(sameSecret('k', 'k'), true);
  assert.equal(sameSecret('é', 'ab'), false); // same char count, different byte length
  assert.equal(sameSecret(undefined, 'k'), false);
  assert.equal(sameSecret('k', null), false);
});

test('isLocal ignores proxied loopback', () => {
  assert.equal(isLocal('127.0.0.1', {}), true);
  assert.equal(isLocal('127.0.0.1', { 'x-forwarded-for': '1.2.3.4' }), false);
  assert.equal(isLocal('::1', { forwarded: 'for=1.2.3.4' }), false);
  assert.equal(isLocal('10.0.0.5', {}), false);
});

test('hostRole', () => {
  const tok = { operatorToken: 'k' }, none = { operatorToken: null };
  const r = (auth, cfg, headers = {}, address = '127.0.0.1') => hostRole({ auth, address, headers }, cfg);
  assert.equal(r({ role: 'host', key: 'k' }, tok, {}, '10.0.0.5'), 'host');
  assert.equal(r({ role: 'host', key: 'x' }, tok), 'denied');
  assert.equal(r({ role: 'host' }, tok), 'denied');
  assert.equal(r({ role: 'host' }, none), 'host');
  assert.equal(r({ role: 'host' }, none, { 'x-forwarded-for': '1.2.3.4' }), 'screen');
  assert.equal(r({ role: 'screen' }, tok), 'screen');
});

test('originAllowed', () => {
  assert.equal(originAllowed({ host: 'x.id', origin: 'https://x.id' }), true);
  assert.equal(originAllowed({ host: 'x.id', origin: 'https://evil.id' }), false);
  assert.equal(originAllowed({ host: 'x.id' }), true);
  assert.equal(originAllowed({ host: 'x.id', origin: 'null' }), false);
});

test('secret is 32 hex chars', () => assert.match(secret(), /^[0-9a-f]{32}$/));
