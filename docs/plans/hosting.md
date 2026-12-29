# Plan: hosting the game (co-op over the internet)

_Status: **approved** 2026-12-28 (Brendan: Cloudflare, unlisted with room codes, the other defaults as recommended; `wrangler` approved as a dev dependency with Cloudflare). Steps: 1 ✅ 2 ✅ 3 ✅ 4 ✅ 5 ⬜ 6 ◐ 7 ⬜._

**Goal:** Brendan and Liam play co-op from different houses. Each opens one link, with nothing running on either Mac. Solo play works from the same link.

## Where we are

Co-op today (ADR-0010, ADR-0011) works like this:

- Both Macs load the game from Brendan's dev server.
- The two pages talk through `tools/coopRelay.ts`, a Vite plugin. It rides on the websocket Vite keeps open for hot reload (`import.meta.hot`).
- That has three consequences:
  - The plugin is `apply: 'serve'`, so a production build has no relay and no co-op at all.
  - The other Mac has to reach Brendan's Mac, so it only works on one network.
  - The dev server sends hundreds of unbundled modules, which is slow over the internet.

The co-op protocol itself is not tied to a network: seats, the lobby, the match query, runs and seeds, lockstep inputs, the drift check. Only its transport (the dev server's socket) and its host (Brendan's Mac) need to change.

```mermaid
flowchart LR
  subgraph today["Today"]
    A1["Brendan's page"] -- "Vite HMR socket" --> V["npm run dev<br/>(Brendan's Mac)<br/>serves the game + coopRelay"]
    B1["Liam's page<br/>(same wifi)"] -- "Vite HMR socket" --> V
  end
  subgraph hosted["Hosted"]
    A2["Brendan's page"] -- "WebSocket" --> R["Relay room<br/>(one per room code)"]
    B2["Liam's page<br/>(anywhere)"] -- "WebSocket" --> R
    S["Static site<br/>(the built game)"] -. "loads" .-> A2
    S -. "loads" .-> B2
  end
```

## Decisions

### D1. Where it runs. **Decided: Cloudflare** (static assets plus a Durable Object relay)

| Option | Static game | Relay | Cost for two players | Notes |
|---|---|---|---|---|
| **Cloudflare Workers + Durable Objects** (recommended) | Workers static assets | One Durable Object per room code; WebSockets are built in | Free plan: Durable Objects are included (SQLite-backed, since April 2025), 100k requests a day, and incoming WebSocket messages count at 20 to 1. Our 2 × 60 inputs a second come to about 21.6k "requests" an hour, so **about 4.5 hours of co-op a day free**, or about 9 hours if inputs go out two ticks at a time (step 6). The paid plan is $5 a month if that's ever short. | One platform, one deploy command, one account. A room's object is created near whoever opens it. No server to patch or keep awake. Needs `wrangler` (dev dependency). |
| Fly.io (a small Node machine) | Served by the same Node server | A Node server with the `ws` package | Roughly $2–5 a month for a small machine running all the time | The most like the dev server today, in plain Node. One region, chosen by us. A server to keep updated. Needs `ws` (dependency). |
| Static host (GitHub Pages / Netlify) + a separate relay | Free | Still needs one of the above | Same as the relay | Two things to deploy and keep in step. No gain. |
| Peer to peer (WebRTC) | Any static host | Only for the handshake; the game's traffic goes between the Macs | Free, but some home networks need a TURN server, which costs | Lowest latency. Much more work (handshake, NAT traversal), and harder to debug. Not worth it for two players. |

Cloudflare's pricing should be checked again on the day we sign up ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [free tier](https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier)).

### D2. Who can play it. **Decided: public URL, unlisted, room codes**

- The site is open to anyone with the link, but listed nowhere.
- Co-op needs a room code: four letters, made by the relay when player 1 opens a co-op lobby. Player 2 types it in, or opens a link with it (`?coop=on&room=QXFT`).
- No accounts, and no logins in the relay.
- Alternative: put the whole site behind Cloudflare Access, which allows only your two emails and is free for small teams. That means a login per device; we can add it later if the link spreads.

### D3. Domain. **Decided: the free `*.workers.dev` address to start**

Something like `hardpoint.<account>.workers.dev`. A domain of your own (about $10 a year) can be added at any time without code changes.

### D4. When it deploys. **Decided: by hand, `npm run deploy`**

_Superseded 2026-12-28 by [ADR-0013](../adr/0013-deploy-on-merge.md): every merge to `main` deploys, through Cloudflare's own GitHub connection._

A deploy is a deliberate step: `npm run deploy` builds and uploads. The other option is deploying from GitHub Actions on every green push to main (an API token as a repo secret). That fits later, but every merge would then change what Liam plays mid-evening.

### D5. Network mode over the internet. **Decided: host-scheduled (`?coop=host`) by default when hosted**

- In lockstep, each player waits for the other's input 4 ticks (67 ms) ahead. Any round trip longer than that makes both games stall.
- Host-scheduled (ADR-0011) never stalls player 1. Player 2's game runs behind by the network delay.
- The lobby shows the round trip once both are in (a ping through the relay). If needed later, lockstep's delay can follow it (step 6).

### D6. Saves. **Decided: they stay per site, with no transfer**

- Stars, bought weapons, boosts and settings live in the browser's localStorage, which belongs to one address. So the hosted game starts from zero, separate from `localhost:5173`.
- An export/import button on the Store could carry them over if you want that. It's not in this plan.

## What gets built

The relay's rules move out of the Vite plugin into a pure class, used in three places:

- the Vite plugin (dev and wifi play keep working as now);
- the hosted relay;
- tests (the relay has none today).

```mermaid
flowchart TB
  room["tools/relay/RelayRoom.ts (pure)<br/>seats, keys, lobby, match, runs, seeds"]
  room --> plugin["tools/coopRelay.ts<br/>Vite plugin (dev, wifi)"]
  room --> worker["server/relay.ts<br/>Durable Object (hosted)"]
  room --> tests["tests/tooling/RelayRoom.test.ts"]
  link["src/app/coop/CoopLink.ts"] --> hmr["HmrTransport<br/>(import.meta.hot)"]
  link --> ws["SocketTransport<br/>(browser WebSocket, reconnects)"]
```

## Added 2026-12-28 (Brendan's questions on security)

- **Check partner messages** (before step 3): `checkMessage` drops anything from the other page that is malformed, out of range or oversized, or that picks a card, boost or unlocks for the other seat. ✅
- **Step 3's security:** room codes of 6 characters (Brendan's pick) with limits on new rooms and joins per address; a message size and rate cap per connection; malformed frames close the connection; an origin check on the socket; security headers on the site (a Content-Security-Policy, no framing, `nosniff`, a strict referrer policy).
- **Resume after drops** (after step 3, T-279): numbered messages, each carrying what it has received; each page keeps what the other hasn't confirmed and resends it after a reconnect; a page that rejoins its run gets its seat back without a new run; both games hold while either is away (Brendan's pick), with Lobby offered after 60 s. A reload still starts a new run. ✅ 2026-12-28: also a heartbeat (`SocketTransport`: a ping every 2 s, answered by the relay; silent for 8 s, the connection is given up and made again), since a browser can take minutes to see a wifi link die; and in host mode the host holds when the guest has been silent 1 s (T-282). Checked in two headless pages through a stand-in relay, both ways of playing: page B's link killed silently (host mode) and closed (lockstep) mid-run; both held, B came back into run 1, no new run, no drift.

## Build order

Each step is its own branch, merged on green CI as usual.

1. **Relay as a pure class.**
   - Move the plugin's state and rules into `RelayRoom`. It takes "a client joined, sent this, left" and calls back "send this to that client"; it holds no sockets and never calls Vite.
   - The plugin becomes a thin adapter.
   - Tests: seating and reseating by key, the lobby and ready, setup only from seat 1, launch only with player 2 ready, a run dealt once both are in the match, back to the lobby. Plus the third page being refused (`hp:coop:full`).
  - Done 2026-12-28: `tools/relay/RelayRoom.ts`. The plugin's own 7 tests (`tests/tooling/coopRelay.test.ts`, which this plan missed) pass unchanged through the adapter; `RelayRoom.test.ts` adds 6 direct ones (messages passed to the other page only, malformed input ignored, seeds, leaving, a replaced connection closing).
   - Nothing changes for players.
2. **Transport in `CoopLink`.**
   - `CoopLink` sends and receives through a `CoopTransport`: `HmrTransport` (today's) or `SocketTransport` (a plain browser `WebSocket` to the relay URL).
   - The socket one reconnects with the tab's key after a drop, which the relay already understands (a reloaded page takes its own seat back).
   - Which one is used: the HMR socket when `import.meta.hot` exists (dev), otherwise the URL of the hosted relay built in (`VITE_RELAY_URL`).
   - Done 2026-12-28: `CoopTransport`, `HmrTransport`, `SocketTransport` (reconnecting from 0.5 s, doubling to 8 s), `relayFrame` (JSON `{event, data}`, the hosted relay's too). Checked in two headless pages both ways: through the dev server, and a production build with `VITE_RELAY_URL` to a stand-in websocket server around `RelayRoom` (scratch, not in the repo): lobby, Start, both reloaded into the match, a run dealt, playing. A drop mid-match restarted the run (T-279), until resuming was built (below).
3. **The hosted relay.**
   - `server/relay.ts`: a Worker that serves the built game (`dist/`) and passes `/relay/<code>` to that room's Durable Object.
   - The object holds a `RelayRoom` and uses Cloudflare's WebSocket hibernation, so a quiet lobby costs nothing.
   - A new room code from `/relay/new`.
   - Limits: two players a room, message size capped, a room forgotten after 2 hours with nobody in it.
   - `wrangler.toml`; `npm run relay:dev` runs it locally (`wrangler dev`) for testing before any deploy.
   - Done 2026-12-28 (ADR-0012): `server/relay.ts` (the Worker), `RoomObject` (a room), `LimitObject` (per-address counts), `relayRules` (pure: codes, limits, close codes; tested); `wrangler.jsonc` (not `.toml`); `public/_headers` (security headers); `public/.assetsignore` (source maps stay home: the largest, 28 MB, is over Cloudflare's 25 MB a file). Plain websockets, not hibernation (T-280). Checked on `wrangler dev`: a probe script (scratch) made a room and played lobby → launch → reload → run → messages with two sockets, and was refused every time it tried what a stranger might (no Origin, another site's Origin, GET, a code never made, a malformed code, a third page, a 300 KB frame, a non-frame, 500 frames at once, a 31st join, an 11th room), while the two players stayed connected; the game loaded and played in Chrome under the Content-Security-Policy with no violations.
4. **Room codes in the lobby.**
   - Opening co-op on the hosted site shows Host and Join:
     - Host makes a room and shows its code, with a "copy link" button.
     - Join asks for a code.
   - Dev and wifi play skip this: one room, as now.
   - The match query still carries the match (T-277); the code rides along as `room=`.
   - Done 2026-12-28, as Brendan confirmed: on the hosted site the main menu has **Co-op** (Host, Join). Host asks `POST /relay/new` and reloads into the room's lobby (`?coop=host&room=CODE`), which shows `Room: CODE` with **Copy link** and **Leave**. Join takes a typed code or a pasted link (`readCode`) and checks the room first with `POST /relay/<code>` (426: there; 404: no such room, said on the screen), so a mistyped code doesn't sit on "connecting…". A link to a room that has gone sends the page to the main menu, saying so. The hosted build gets `VITE_RELAY_URL=/relay` from `npm run deploy` and `npm run relay:dev`. Checked on `wrangler dev` in two headless Chrome pages: Host, Join by a pasted lowercase link, Ready, Start, a run; a wrong code; a link to a room that doesn't exist; and a guest's link cut mid-run, back in run 1 through the Durable Object (T-283).
5. **Build checks.**
   - Both pages must run the same build, or lockstep drifts at once.
   - The build stamps a build id (the git commit) into the page, and `hp:coop:join` sends it.
   - The relay refuses a different one with "Your partner is on a different version: reload".
   - Production builds already have source maps.
   - Add an art credits screen (from `art/LICENSES.md`), since CC BY asks for credit wherever the models are shown, and the site would be the first place they're shown publicly.
   - Done 2026-12-28: the id is the commit and build time (`vite.config.ts`, `coop/buildStamp`, T-285); a page on another build than its partner's isn't seated, and both are told whose is older (`hp:coop:version`), so that one reloads; the room keeps the refused page and seats it once the builds match. The main menu has Credits (`app/credits`: the three models and the three engines), kept in step with `art/LICENSES.md` by a test.
6. **Over the internet.**
   - A ping in the lobby, shown as "Liam: 38 ms". ✅ 2026-12-28: "Ping: you 24 ms · player 2 38 ms", each page's round trip to the relay, timed on the heartbeat (T-286).
   - Host-scheduled by default on the hosted site (D5). ✅ with step 4: Host's and Join's links open `?coop=host`.
   - Inputs sent two ticks at a time if the message count matters (D1). Not built yet (2026-12-28): about 4.5 hours a day is free already, and batching would have the guest's game step at 30 Hz; built if the real session shows the limit matters.
   - Then one real session from two houses (P102 onward in the playtest plan):
     - does it play smoothly;
     - how far behind does player 2 feel;
     - does a dropped wifi come back on its own;
     - does Liam's Mac load it in reasonable time.
7. **Deploy.**
   - `npm run deploy` (build, then `wrangler deploy`).
   - The README and CLAUDE.md command tables updated.
   - ADR-0012 (hosted relay), superseding ADR-0010's transport (its lockstep decision stands).
   - Done 2026-12-28: `npm run deploy` and `npm run relay:dev` were in both command tables since step 3, and ADR-0012 since step 3 too. Added: the README's "Putting it online" (first deploy and the subdomain, updates, co-op, rolling back, logs, the free plan's limits). Brendan deployed it the same day.

Steps 1–2 are useful even if we stop there: the relay gets tests, and co-op gets a transport it can switch.

## Asks (before starting)

- **Dependency:** `wrangler` (Cloudflare's CLI, dev only), and `@cloudflare/workers-types` for typing the Worker. If D1 is Fly instead: `ws`.
- **Accounts:**
  - a Cloudflare account (free). You'd create it, and run `wrangler login` once on your Mac, since it opens a browser.
  - No API token is needed unless D4 becomes deploy-from-CI.
- **ADR:** ADR-0012, written in step 7, or in step 3 if you'd rather decide first.

## Risks

| Risk | What we'd see | What we'd do |
|---|---|---|
| Round trips over 67 ms in lockstep | Both games stutter | Host-scheduled (D5), or a larger delay |
| Different builds on the two Macs | "Out of sync" at once | Step 5's build check |
| Free-plan limits reached | The relay refuses connections late in a long session | Inputs two ticks a message, or the $5 plan |
| A room's object far from one player (it lives near whoever made it) | That player's ping is higher | Fine within a country; a location hint if not |
| Liam's first load (about 10 MB of game, plus Jolt) | A slow first start | Cached after the first visit; the loading screen already covers it |

## Not in this plan

Matchmaking or public lobbies; more than two players; accounts or cloud saves; save transfer (D6); spectators; voice chat.

## Rough size

Steps 1–2 are one session. Steps 3–5 are one or two (most of the unknowns are in the Worker and Durable Object setup). Steps 6–7 are short, apart from the real-world test.
