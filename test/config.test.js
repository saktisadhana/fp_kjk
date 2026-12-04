const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../server/config');

test('defaults', () => {
  const c = loadConfig({});
  assert.equal(c.port, 3000);
  assert.equal(c.host, '0.0.0.0');
  assert.equal(c.publicUrl, null);
  assert.equal(c.basePath, '');
  assert.equal(c.operatorToken, null);
  assert.equal(c.trustProxy, false);
});

test('normalises PUBLIC_URL and BASE_PATH', () => {
  const c = loadConfig({ PUBLIC_URL: 'https://x.id/', BASE_PATH: 'arena/' });
  assert.equal(c.publicUrl, 'https://x.id');
  assert.equal(c.basePath, '/arena');
  assert.equal(loadConfig({ BASE_PATH: '/' }).basePath, '');
});

test('trims OPERATOR_TOKEN', () => {
  assert.equal(loadConfig({ OPERATOR_TOKEN: 'abc\n' }).operatorToken, 'abc');
  assert.equal(loadConfig({ OPERATOR_TOKEN: '  ' }).operatorToken, null);
});

test('rejects bad PUBLIC_URL', () => {
  assert.throws(() => loadConfig({ PUBLIC_URL: 'arena.kampus.ac.id' }), /PUBLIC_URL/);
});

test('TRUST_PROXY needs token', () => {
  assert.throws(() => loadConfig({ TRUST_PROXY: '1', PUBLIC_URL: 'https://x.id' }), /OPERATOR_TOKEN/);
});

test('TRUST_PROXY needs PUBLIC_URL', () => {
  assert.throws(() => loadConfig({ TRUST_PROXY: '1', OPERATOR_TOKEN: 'k' }), /PUBLIC_URL/);
});

test('TRUST_PROXY ok', () => {
  assert.equal(loadConfig({ TRUST_PROXY: '1', OPERATOR_TOKEN: 'k', PUBLIC_URL: 'https://x.id' }).trustProxy, true);
});
