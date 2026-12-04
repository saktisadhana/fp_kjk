const test = require('node:test');
const assert = require('node:assert/strict');
const { lanAddress } = require('../server/network');
const nic = (address, mac = '10:91:d1:b7:f0:16') => ({ address, family: 'IPv4', internal: false, mac });

test('LAN address prefers physical Wi-Fi to VirtualBox and WSL', () => {
  const interfaces = { 'vEthernet (WSL)': [nic('172.24.112.1', '00:15:5d:bd:bc:1f')], 'Ethernet 2': [nic('192.168.56.1', '0a:00:27:00:00:1a')], 'Wi-Fi': [nic('10.4.73.62')] };
  assert.equal(lanAddress(interfaces, ''), '10.4.73.62');
});
test('physical hotspot takes priority and HOST_IP remains an explicit override', () => {
  const interfaces = { 'Wi-Fi': [nic('10.4.73.62')], 'Local Area Connection* 2': [nic('192.168.137.1')] };
  assert.equal(lanAddress(interfaces, ''), '192.168.137.1');
  assert.equal(lanAddress(interfaces, '10.2.3.4'), '10.2.3.4');
  assert.equal(lanAddress(interfaces, '127.0.0.1'), '127.0.0.1');
  assert.throws(() => lanAddress(interfaces, 'https://wrong:3000'), /HOST_IP/);
});
test('loopback fallback avoids publishing a virtual-only address', () => {
  assert.equal(lanAddress({ 'vEthernet (WSL)': [nic('172.24.112.1')] }, ''), '127.0.0.1');
  assert.equal(lanAddress({}, ''), '127.0.0.1');
});
test('wired physical LAN and IPv4 numeric-family records are supported', () => {
  assert.equal(lanAddress({ Ethernet: [{ ...nic('192.168.1.5'), family: 4 }] }, ''), '192.168.1.5');
});
