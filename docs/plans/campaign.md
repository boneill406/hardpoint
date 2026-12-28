# Campaign: rooms of waves, cards and unlocks

_Asked for by Brendan 2026-12-27, for co-op first. Post-slice (backlog): a new mode, `?mode=campaign`; the slice, waves and rooms modes are unchanged. Status: **approved** 2026-12-27 ("approved, go ahead with the sketcher first"); steps 1–3 done._

Brendan: "a multiplayer rooms mode where each room is the larger arena, and in each room you get more allies (carries through to the next room too), and also each room has 5 waves … the further you get from start the harder the enemies are" and "you have the starter room, and then the next room is a waves mode. every 5 waves a new room opens, and you have to conquer all the rooms (up to 10 rooms maybe)? … a lot bigger battlefields". He picked: **both, as two modes**; progression: **both** (cards during a run, then unlocks between runs); the room sketcher: **resize + rectangle shapes**, red lines only a warning.

## How a run goes

```mermaid
stateDiagram-v2
  [*] --> start: the start room, no fight
  start --> waves: you drive into a room next to one you hold
  waves --> waves: wave cleared (breather, 20% repair)
  waves --> conquered: its 5th wave cleared
  conquered --> cards: each player picks 1 of 3 cards
  cards --> start: new allies join; doors to its neighbors open
  conquered --> victory: it was the last room
  waves --> defeat: every player tank gone
```

## Decisions

| # | Decision | Proposal | Why, and the other options |
|---|---|---|---|
| D1 | One mode, two door rules | `CampaignMode` with `doors: 'shut' \| 'open'`. **Room after room** (`shut`, `?mode=campaign`): a room's doors shut while you fight it, as in rooms mode. **Growing battlefield** (`open`, `?mode=campaign&doors=open`): rooms you've conquered stay open, so allies and enemies can roam all of it, and enemies come in by the new room's gates | Both are the same map of rooms; only whether the conquered ones stay part of the fight differs. Two separate modes would duplicate everything |
| D2 | The map | `generateFloor`, as rooms mode: up to 10 rooms on a 4 × 4 grid, grown from the start room, some with a second way round. Rooms of **52 × 44**, between the co-op arena (60 × 52) and rooms mode's (40 × 34) | 10 rooms of 60 × 52 is 3 × rooms mode's floor: the nav grid and its rebuilds grow with it. I'd measure 52 × 44 first and go up to 60 × 52 if it holds 60 fps |
| D3 | Waves per room | 5, generated like endless waves (`generateFight`, P63): each room's target score rises with its distance from the start, and within a room each wave is harder than the last. Co-op 1.5 × (`crowd`) | Hand-written lineups per room: too many for 10 rooms |
| D4 | Which room next | Any room next to one you hold; the room map shows them. You drive into it to start its waves | A fixed order: less choice, and the map's branches would mean nothing |
| D5 | Allies | Start with tier 1 (as now); each room conquered adds a draw of more power (`drawAllies`, the room's depth as its tier) and repairs the survivors. They follow you between rooms (`Rally`) | Respawning lost units for free: no reason to keep them alive |
| D6 | Players destroyed | Back at the next breather (as now); the run is lost when every player tank is gone at once | |
| D7 | Cards (during a run) | After each room, each player picks 1 of 3 (seeded, so both Macs agree; picks go over the wire as actions). First cards: +20% armor, −15% reload, +25% MG cooling, a weapon for the run (one of the arsenal's), +1 mine, call in a squad, allies' armor +25%. Data in `defs/cards.ts`; weapon effects through `tuneWeapon` | Salvage (weapons dropped by enemies): later, per the expedition notes |
| D8 | Unlocks (between runs) | Each run earns **stars** (rooms conquered, kills); stars unlock weapons for good, kept in localStorage on each Mac. Unlocked weapons appear in the loadout/picker outside the playground; cards only offer unlocked weapons. Options, not power (expedition) | Parts found in play (expedition idea): later, when floors have side rooms worth finding |
| D9 | Sketcher | Rooms resizable by dragging an edge; L, T and plus shapes by adding or cutting rectangles; walls follow the outline; gates placed on any wall; the red dotted lines stay but only warn. The game reads its new export (size, outline, gates) for `?map=` and later as campaign rooms | Free polygons: angled walls need care in the nav grid and camera bounds |

## Build order
1. ✅ **Sketcher** (the artifact): resize, rectangle shapes, gates and doors anywhere along a wall, warnings only, new export ("Hardpoint room v2"); the game reads it with `arena/arenaFromSketch` (T-267), so a drawn room becomes a `waveMaps` entry or a campaign room.
2. ✅ **`CampaignMode`**, doors shut: floor, 5 waves per room by depth, allies by room, room map, `?mode=campaign`, co-op; soak run of whole campaigns (`tests/soak/campaign.test.ts`). A room shuts once every player is in it; allies still outside are brought in (T-268).
3. ✅ **Growing battlefield**: `?doors=open` (`CampaignOptions.doors`): a room's waves start as soon as a player is well inside, nobody is waited for or brought in, and the rooms you hold stay open to it; enemies come by the new room's gates. The camera already frames the whole floor, so its bounds needed nothing.
4. ✅ **Cards**: 16 in `defs/cards.ts`, each player drawing 3 of their own after each room held (Brendan: "random (but proportionate to your progress) and players' cards are independent of each other"): the bigger ones only from a later room (`fromRoom`: a heavy cannon from the fifth, an EMP or a light tank from the fourth), the shares growing with each room held (+10% armor after the first, +30% at most), and only cards that would do something for what you drive and carry now (picked weapons included). Picks are tick actions (`pickCard`), so they cross the co-op wire as they are; keys 1–3 or a click (pad: not yet, T-273).
5. ✅ **Unlocks**: stars (a room taken, five waves cleared, 25 kills, +3 for a win; campaign and wave runs, Brendan's pick) saved on each Mac (`app/unlocks`, localStorage); the title is a menu (Start, Unlocks) and the summary has Unlocks; 20 weapons at 2–8 stars (`defs/unlocks`; 4–25 since the [menus plan](menus.md)'s step 3), the slice's three from the start. Once anything is bought, the loadout screen (solo) and the picker (L, co-op too) offer the unlocked weapons outside the playground. In co-op each player's weapon cards follow their own unlocks (Brendan's pick): each page sends its list as a tick action on the run's first tick (`unlocks`), so both machines know both.

Each step merges on its own, with tests, a dev-log entry and trade-offs; you can play after each.

## Risks
- **Performance on Liam's Mac**: bigger rooms and more allies. Each step is measured with the in-game fps line; `?res=1&shadows=off` first.
- **Co-op determinism**: card picks and unlocks must reach both Macs before they act; the start-of-run `hello` will compare unlocks the way it compares options.
