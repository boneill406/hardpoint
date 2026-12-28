# ADR-0012: The game and its co-op relay hosted on Cloudflare

- **Status:** Accepted
- **Date:** 2026-12-28
- **Supersedes:** ADR-0010's transport only (the relay inside the dev server, and with it "a home network"). Its lockstep, and ADR-0011's host-scheduled mode, stand.

## Context
Brendan and Liam want to play co-op from different houses, from one link, with nothing running on either Mac ([hosting plan](../plans/hosting.md)). Co-op so far needs both browsers to reach Brendan's dev server, whose Vite plugin is the relay; a production build has no relay at all. The co-op protocol itself (seats, lobby, match, runs, inputs) does not care where the relay runs.

## Decision
- **Cloudflare Workers** (Brendan's pick, D1): one Worker serves the built game as static files and the relay under `/relay/` (`server/relay.ts`, `wrangler.jsonc`).
- **A room is a Durable Object** named by its code (`server/RoomObject.ts`), holding the same `RelayRoom` the dev server's plugin runs (hosting plan step 1). `POST /relay/new` makes one and answers its code; a websocket to `/relay/<code>` joins it. A code nobody made finds nothing.
- **Plain websockets (`accept()`), not hibernation** (T-280): the room's state stays in memory while anyone is connected. A room with no game messages for 2 hours is closed, and one empty for 10 minutes forgotten; pages don't reconnect to a room that closed (close codes 4000–4999).
- **Open to anyone with the link, unlisted; co-op by room code** (D2): 6 characters from 29 that can't be misread (about 594 million). Each address may make 10 rooms an hour and try 30 joins a minute (`server/LimitObject.ts`, a Durable Object per address); a page may send 400 frames a second of at most 256 KB, and anything else that isn't a frame closes its socket. `/relay/` answers only the game's own pages (the Origin header).
- **Security headers** on every file (`public/_headers`): a Content-Security-Policy (our own scripts and sockets only, WebAssembly allowed, no framing), `nosniff`, no referrer. Source maps aren't uploaded (`public/.assetsignore`).
- **Deploys by hand** from Brendan's Mac (`npm run deploy`, D4), so no Cloudflare token lives in GitHub. `npm run relay:dev` runs it all locally without an account.
- The page's side: `CoopLink` over a `SocketTransport` when not on the dev server (hosting plan step 2); every message from the other page is checked (`checkMessage`).

## Alternatives considered
- **Fly.io, a small Node server with `ws`.** The most like the dev server; a few dollars a month, a server to keep updated, one region.
- **A static host and a separate relay.** Two things to deploy and keep in step.
- **WebRTC, peer to peer.** Lowest latency, but handshakes, NAT traversal and sometimes a paid TURN server.
- **Hibernation.** Cheaper for idle rooms, but the room's state would have to be saved and restored around every sleep; the free plan's 13,000 GB-s a day is about 29 hours of open rooms, and idle rooms close.

## Consequences
- ➕ One link; nothing to run. Free on Cloudflare's free plan for about 4½ hours of co-op a day (incoming websocket messages are billed 20 to 1 against 100,000 requests a day); past it the relay refuses until midnight UTC, and nothing is ever charged.
- ➕ The dev server's relay and the hosted one share their rules, tested once.
- ➖ Anyone who finds the address can load the game, and could spend the day's free requests (T-281).
- ➖ A dropped connection mid-match still restarts the run (T-279), until resuming is built.
- ➖ `wrangler` and its local runtime are a large dev dependency.

## Revisit when
The free plan runs out in real play, the game is shared beyond the two of us, or the name and a domain are settled.
