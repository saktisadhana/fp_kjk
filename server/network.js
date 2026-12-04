const os = require('node:os');
const { isIPv4 } = require('node:net');

function lanAddress(interfaces = os.networkInterfaces(), override = process.env.HOST_IP) {
  if (override) {
    if (!isIPv4(override)) throw new Error('HOST_IP harus alamat IPv4 saja, tanpa http:// atau port.');
    return override;
  }
  const candidates = Object.entries(interfaces).flatMap(([name, addresses]) =>
    (addresses || []).filter((a) => (a.family === 'IPv4' || a.family === 4) && !a.internal && isIPv4(a.address))
      .map((a) => ({ ...a, name })));
  // VirtualBox can have a generic "Ethernet 2" name, so adapter names alone are insufficient.
  const virtual = (a) => /virtual|vmware|vbox|vethernet|wsl|docker|loopback|tailscale|zerotier|vpn|tap|tun\b/i.test(a.name)
    || /^(?:0[8a]:00:27|00:15:5d|00:05:69|00:0c:29|00:50:56):/i.test(a.mac || '');
  const physical = candidates.filter((a) => !virtual(a) && !a.address.startsWith('169.254.'));
  const score = (a) => a.address.startsWith('192.168.137.') ? 0
    : /wi-?fi|wlan|wireless/i.test(a.name) ? 1
    : /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address) ? 2 : 3;
  return physical.sort((a, b) => score(a) - score(b))[0]?.address || '127.0.0.1';
}

module.exports = { lanAddress };
