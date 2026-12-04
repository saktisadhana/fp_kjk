# Connection verification

## Fix

The old address selector advertised VirtualBox `192.168.56.1` ahead of physical Wi-Fi `10.4.73.62`. `server/network.js` now skips recognized virtual/VPN interfaces and VirtualBox/Hyper-V/VMware MAC prefixes, prefers hotspot/Wi-Fi, and validates an explicit IPv4 `HOST_IP`. Player and operator QR addresses use the same selected address for the lifetime of the server. A loopback-only startup prints a warning rather than implying phones can connect.

## Executed results

- `npm test`: 21 passed, zero failed, including four new network-selection regressions.
- `npm run test:connection`: `CONNECTION OK` through physical Wi-Fi IPv4 `10.4.73.62`, using an isolated server/database and a temporary port. HTTP/static assets, QR address, LAN host restrictions, WebSocket, polling fallback, player join, same-seat reconnect and set synchronization passed.
- `npm run e2e`: `E2E OK`, including five rounds, scoring, recovery and operator pairing/revoke.
- The previous port-3000 process was checked: empty lobby, zero players, still announcing the VirtualBox address. It was restarted with the new code; no database was deleted.
- Live port 3000 readback: `/join`, `/screen`, `/remote` return HTTP 200 over `10.4.73.62`; public snapshot is lobby, zero players, join URL `http://10.4.73.62:3000/join`, matching Wi-Fi.

## Current addresses

- Laptop host: http://localhost:3000/host
- Player phone: http://10.4.73.62:3000/join
- Read-only screen: http://10.4.73.62:3000/screen
- Operator phone: pair using the Remote HP QR from laptop controls.

The IP can change when joining another network. Restart after changing Wi-Fi/hotspot; use the new printed address.

## Limits

The LAN tests connect from this laptop to its own Wi-Fi address. No second physical phone was available to verify Windows inbound firewall rules or campus AP/client isolation. Firewall settings were not changed. README documents how to test from a real phone and recover via a trusted private hotspot if the router blocks peer traffic.
