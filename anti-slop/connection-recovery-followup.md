# Phone connection recovery

Observed live state: the physical Wi-Fi IPv4 was `10.85.216.47`, but the running port-3000 server advertised `http://10.4.73.62:3000/join`. LAN HTTP and both WebSocket/polling worked through the new address. This was a stale advertised address, not evidence of a slow gameplay handler.

The lobby was read back as empty immediately before stopping only the identified `node server/index.js` process. Restarted the existing server from the current source with automatic address selection; retained the SQLite database. No firewall rules or network profiles were changed. The current source already polls for changed LAN addresses; restarting loaded that code into the previously stale process.

A second bug was reproduced: the host/projector render-cache key ignored changes to `joinUrl`, so a new server snapshot could leave the old QR and URL in the lobby DOM. Added a regression for host and screen; observed the expected stale-URL failure, then included the lobby join URL in the cache key. The test now passes.

Verified:
- Live readback: `joinUrl=http://10.85.216.47:3000/join`, correct QR target, empty lobby, WebSocket connection/snapshot 40 ms.
- Actual Edge browser host page renders `10.85.216.47:3000/join`.
- Actual Edge mobile/touch-emulated page loads the LAN join form in 233 ms. No test player joined the classroom session.
- `npm run test`: 28 tests pass.
- `npm run test:connection`: LAN HTTP/assets, QR address, permissions, polling, WebSocket join, same-seat reconnect and set synchronization pass on a disposable server/database.

Timing measurements are from the laptop, including access through its LAN IP, not a second physical phone. Physical-phone access and AP/client isolation still require the user's confirmation. Refresh the laptop page once to load the new host script; use the current QR, not the previous IP. Addresses may change on a later network switch.
