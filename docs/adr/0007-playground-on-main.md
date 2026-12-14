# ADR-0007: Post-slice content on `main`, behind a playground switch

- **Status:** Accepted
- **Date:** 2026-12-13
- **Relates to:** `vision.md` scope guardrails, CLAUDE.md workflow 4 (spikes that won't be merged are tagged and deleted), ADR-0006

## Context
The walker spike (`spike/walker`, 2026-12-09 to 2026-12-13) grew from a walker prototype into a weapons playground: 88 commits, about 18,500 lines, with fifteen weapons beyond the slice's, five deployables, a reactor, a debug weapon picker and the start of a walker chassis. Alongside them it made general fixes (spelling, Safari stale paint, tread decals) and added sim building blocks (`Hazard`, splash, lobbed shots, more limiters) that the slice can use.

The slice (GDD) is not signed off yet (M6 and M7 remain). Leaving the spike unmerged means the fixes never reach `main` and the content goes stale as `main` moves. Merging it as is would make the slice's default game much bigger than the GDD, which is the scope drift `lessons-learned.md` warns about.

## Decision
**Merge the whole spike into `main` and put everything beyond the slice behind one switch, `?arsenal=on`** (the dev panel's "Playground" toggle, `debugParams.ts`):
- **Off (the default) the game is the slice:** the player tank's fixed loadout, no weapon picker, the tank only. The parser falls back to the tank for `?chassis=walker` and warns.
- **On:** the weapon picker (L) fits any weapon or deployable mid-run, and `?chassis=walker` works.
- The slice itself takes two things from the spike (Brendan, 2026-12-13; GDD updated): the **light cannon** as the main gun and the **mine layer** on a new utility trigger (E / pad X).
- The content's code (defs, limiters, hazards, views) stays in the normal folders and is tested like any other code: there is no separate playground build.
- ADR-0006 (`Hazard`) is confirmed with this merge.

## Alternatives considered
- **Copy only the slice-relevant parts to `main`, tag the rest.** Keeps `main` lean, but the 88 commits interleave fixes, building blocks and content, so it would be a rewrite, and the tagged weapons would stop compiling as `main` moves.
- **Merge everything with no switch.** Quickest, but the slice's default experience would no longer match the GDD or its balance.
- **Keep the spike branch running and rebase it.** Postpones the decision, keeps the drift.

## Consequences
- ➕ Nothing is lost; fixes and building blocks reach the slice; playground content keeps compiling and passing tests as `main` changes.
- ➕ The default game matches the GDD; the switch is one place to check.
- ➖ `main` carries code the slice doesn't use, and changes to shared systems (limiters, `Simulation`, views) must keep it working.
- ➖ Playground content is less polished than the slice and can look broken to someone who turns the switch on.

## Revisit when
The slice is signed off (M7) and post-slice milestones begin: playground content then graduates into milestones one family at a time, or is dropped (deleted, with a tag).
