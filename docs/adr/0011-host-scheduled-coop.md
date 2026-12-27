# ADR-0011: Host-scheduled co-op, a second way to play ADR-0010's co-op

- **Status:** Accepted
- **Date:** 2026-12-26
- **Supersedes:** nothing. ADR-0010 stands; this adds a mode beside it.

## Context
Brendan, the night of the first co-op game: "could you create selectable multiplayer modes, so that if it doesnt work out in lockstep for some reason i can try it with me as the host?" In lockstep a late input stalls both games (ADR-0010's consequences). A host-authoritative client (snapshots of the world) is still the several-session job ADR-0010 describes.

## Decision
- **`?coop=host`** beside `?coop=on` (lockstep), picked per page in the URL or the dev panel; each page says which it plays when a run starts (`hello`), and a mismatch is shown on screen.
- **Player 1's page hosts** (the first page to join the relay). It ticks at its own pace and never waits: each tick it runs its own command with the guest's latest one (and the guest's panel actions, once), and sends the guest the inputs of every tick it ran (`ticks`).
- **The guest's page replays them.** It sends its command every frame and runs exactly the ticks the host sent, at its frame's pace, faster while more than 2 are waiting (at most 10 a frame), so it catches up after a hiccup.
- **Same simulation on both, as in lockstep:** same seed, same inputs, so the same game; the drift check (`worldPrint` every 30 ticks) still guards it. Only who decides each tick's inputs changes.
- Both modes now send this machine's own input through JSON before using it (`onWire`), as ADR-0010 intended: JSON drops the sign of zero.

## Alternatives considered
- **Host-authoritative snapshots (ADR-0001's plan).** Would also survive drift, but needs a client world rebuilt from snapshots; not one evening's work.
- **Lockstep with a longer input delay.** Hides more jitter but makes both players' controls later, and still stalls both on a longer hiccup.

## Consequences
- ➕ The host's game never stalls on the network; the guest's lags instead, and catches up.
- ➕ No input delay for the host.
- ➖ The guest's controls are late by the round trip plus up to a frame, more than lockstep's fixed 67 ms on a slow link.
- ➖ The guest's game runs behind the host's by about the one-way delay; pauses and checkpoint choices land when the host runs them.
- ➖ Drift is no better handled than in lockstep.
