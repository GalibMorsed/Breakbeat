# Breakbeat — a multiplayer memory game

A team can play during a coffee break with one browser per person. No app, sound, accounts or shared projector required.

## Run

Use Node.js 22 or newer. There are no third-party dependencies.

```sh
npm test
npm start
```

Open http://localhost:3000 in two separate tabs or use phones on the same Wi-Fi with the host computer's LAN IP and port 3000. For remote play use a single Node web service with npm start and HTTPS. The server reads PORT.

## Play

Create a room and share the five-character code. Other players choose Join room. The host starts once everyone is in. Watch the numbered pads flash, then tap them in order within 14 seconds. The last tap submits automatically.

- Quick play gives 2–64 players five rounds, starting with three flashes.
- Tournament gives 5–64 players five qualifying rounds. The best four start from zero for three harder rounds while everyone else watches.
- Each correct position earns 100 points. A perfect sequence earns another 200. Incomplete attempts score zero. Ties use perfect rounds, then join order.

## Design decisions

I chose accuracy over reaction time so slower connections have less influence. Numbers reinforce colour cues. Everyone plays at once to avoid waiting between turns.

- play.html contains the responsive interface. It polls the server, estimates clock offset and animates the sequence locally. Refreshing the same tab restores a session.
- engine.mjs owns phase deadlines, ranking, host permissions and duplicate-answer checks. It accepts a clock value so tests can simulate whole matches without waiting.
- server.mjs exposes one JSON endpoint and stores rooms in memory for a single Node process. Restarting it clears rooms. Rooms expire after two hours without an action. The hosted Sites edition uses the same game engine and client with a separate Cloudflare D1 adapter and version-checked writes.
- game.test.mjs tests permissions, scoring, replay, tournament advancement and 64 simultaneous HTTP clients.

## Trade-offs

Polling simplifies deployment but can miss flashes on slow networks. The game assumes friendly play because a browser can record the watch phase. Exiting retains a player's slot and the host needs the original session to restart. For larger events, use separate rooms and invite each winner into a final room.
