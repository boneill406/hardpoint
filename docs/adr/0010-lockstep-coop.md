# ADR-0010: Lockstep co-op over a home network, through the dev server

- **Status:** Accepted; its transport (the dev server's relay) superseded by [ADR-0012](0012-hosted-relay-cloudflare.md) for play across the internet
- **Date:** 2026-12-26
- **Supersedes:** ADR-0001's rule 5 (future network model: host-authoritative). Its rules 1–4 stand.

## Context
Brendan wanted to play with his brother, each on his own Mac on the same wifi, the same night (his brother left the next day). Both Macs run Chrome. ADR-0001 planned host-authoritative co-op: the host runs the simulation and streams snapshots. But the render layer reads the live simulation objects (vehicles, weapons' heat, soldiers, wrecks), so a client would need a copy of the world rebuilt from snapshots, plus the events for effects: several sessions of work. Its picture would also depend on wifi jitter: stutter, or more delay to hide it.

## Decision
- **Lockstep.** Both machines run the same simulation from the same seed. Only inputs cross the network: each machine's command (and playtest-panel actions) for tick t is sent while it runs tick t − 4 (`INPUT_DELAY`, 67 ms), and a tick runs only once both players' inputs are in (`app/coop/Lockstep`). The first 4 ticks run idle. A machine waits (draws, doesn't tick) rather than guess, and catches up at most 6 ticks a frame.
- **Drift check.** Every 30 ticks both machines fingerprint their worlds (`worldPrint`: every entity's id, place, heading and health, hashed exactly) and compare; a difference shows "Out of sync" rather than letting the games silently go apart.
- **Same numbers in.** Commands cross as JSON (`app/coop/wire`); the local one goes through the same encoding, so both simulations get identical inputs (JSON drops only the sign of zero). Enemies in panel actions go as spawn-button indexes; refits don't go (the playground is off in co-op).
- **Relay in the dev server.** A Vite plugin (`tools/coopRelay`) pairs the first two pages that open `?coop=on`, deals each run's seed and number, and passes messages over the websocket Vite already keeps open for hot reload. No new dependency and no server of our own; dev only (`npm run dev -- --host`).
- **The sim knows two players.** `WaveSurvivalMode` takes `partners`: each player has a tank, side by side at the start; one destroyed comes back at the next breather at full armor; the run is lost when every tank is gone at once. Enemies already target the nearest hostile, and spawn gates keep their distance from every player.
- **Scope:** wave runs in the player's tank only; no hit-stop (it would hold one machine's game); leaving the window doesn't pause; pausing pauses both; restart deals a new run to both.

## Alternatives considered
- **Host-authoritative (ADR-0001's plan).** Sturdier against drift and the only way to play over the internet with cheating in mind, but the biggest job, and worse to look at on the client. Kept as the way forward if lockstep's determinism fails or play goes beyond a home network.
- **Couch co-op on one screen.** The least work, but Brendan wanted two Macs.
- **WebRTC peer to peer.** Still needs a signaling server; the dev server's websocket is already there and plenty on a home network.
- **Rapier's deterministic build.** Not swapped in: Rapier's WASM, the same file on both machines, computes the same, and V8's `Math` functions are its own code, so the same Chrome gives the same results. The drift check is the guard; if it fires, swap the build first.

## Consequences
- ➕ Each Mac draws at full frame rate with its own interpolation; nothing to reconcile, no rubber-banding.
- ➕ Tiny messages (one command a tick each way).
- ➖ Every input is 67 ms late, yours too. A wifi hiccup longer than that stalls both games for a moment.
- ➖ Any nondeterminism in the sim (reading the clock, a `Map` of objects keyed by something machine-specific, a different browser's `Math`) breaks co-op; ADR-0001's rules 1–3 now carry more weight. Use the same Chrome version on both Macs.
- ➖ Dev server only; no co-op in a production build.

## Revisit when
The drift check fires in play, co-op needs more than wave runs, or play goes beyond one home network.
