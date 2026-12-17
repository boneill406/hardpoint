# Infantry: soldiers on foot

_Asked for by Brendan 2026-12-17: several kinds of squad, and a prototype. The first version was one unit drawn as five soldiers; Brendan found it odd that they all moved together, so it was rebuilt the same day as individual soldiers. Post-slice work: waves and rooms don't use squads yet. Everything marked **proposed** is Claude's, for Brendan to confirm or change._

**Goal:** enemies that ask for a different answer than a tank does. A squad should make you reach for the machine gun, a blast, or the throttle.

## How soldiers work

Each soldier is a unit of its own, with its own health, gun and mind. A squad only agrees on roughly where to fight, which spots are taken, and who covers whom.

| You do | What happens |
|---|---|
| Fire a shell at them (light or heavy cannon, gauss, railgun) | It goes through, felling every soldier on its line, and still hits the tank behind at full strength |
| Machine-gun them | Two rounds each |
| Land a blast (rocket, grenade, mortar, mine) | Hurts everyone in the radius. Those just outside it are pinned for 1.2 s |
| Burn them | Each one in the fire burns |
| Drive at them | They run out of your way. One you reach dives aside and is pinned for 2 s, unhurt: no moving, no firing |
| Lay a mine or fire an EMP | Nothing: too light for the one, no electronics for the other |
| Pop smoke | They stay put and hold fire |

**What each soldier does**
1. Picks a spot within 3.6 u of the squad's ground, at least 1.3 u from anyone else's, beside cover if there is any.
2. Stands and shoots for about 3 s. Times and walking speeds differ by up to a fifth, so they don't move in step.
3. Ducks behind cover nearby, or else moves at least 1.5 u.
4. Comes back up and shoots again.

**Covering fire:** at most half the squad, rounded up, is moving or hiding at once while the others shoot. Every 12 s, or when it loses sight of you, the squad picks new ground.

```mermaid
stateDiagram-v2
  [*] --> Advance
  Advance --> Engage: at the spot, target in sight
  Engage --> Cover: shot long enough, others covering, cover near
  Engage --> Advance: no cover near, or lost sight
  Cover --> Advance: rested and loaded
  Advance --> Pinned: dived aside, or a near miss
  Engage --> Pinned
  Cover --> Pinned
  Pinned --> Advance: back up
```

## The squads (all built, numbers proposed)

| | **Rifles** | **Rocket team** | **Machine gun** | **Flame squad** |
|---|---|---|---|---|
| Soldiers | 5 rifles | Launcher (red), 2 rifles | Gunner (teal), 3 rifles | Flamer (orange), 3 rifles |
| Special weapon | None | One rocket, 1 s warning, 5 s reload | Bursts, 1 s warning, turns slowly | Short flame, sets you alight |
| How it fights | As above | Fires, then hides until loaded | Stays 9 s in one place | Closes to 3–5 u, fires while walking |
| Your answer | Machine gun, or drive at them | Kill the launcher first; dodge | Go round the gunner | Back off and shoot |
| Damage in 20 s to a tank that sits still | About 25 | About 28 | About 66 | About 50 |

Anyone can fall first, so killing the specialist leaves only rifles.

**Later, if these are fun:** a mortar team, engineers who lay mines or put up barricades, a sniper with a laser line you can see.

## How it is built

```mermaid
flowchart LR
  enemy["EnemyDef<br/>leader + followers"] --> place[placeEnemy]
  place --> v["One Vehicle per soldier"]
  place --> sq["Squad, shared<br/>ground, spots taken, who covers"]
  c["InfantryController<br/>one per soldier"] --> v
  c <--> sq
  v -->|reads| view["InfantryView<br/>one figure"]
```

| Piece | What it does |
|---|---|
| `vehicles/InfantryDef`, `Infantry`, `runOver` | A soldier's kit, pinned time, and the dive aside |
| `ai/Squad`, `SquadAiDef` | What the soldiers of one squad share |
| `ai/soldierSpots`, `controllers/InfantryController`, `ai/InfantryAiDef` | One soldier's spot and decisions |
| `modes/placeEnemy`, `EnemyDef.followers` | Puts a tank or a whole squad in the world. A squad counts as one enemy |
| `defs/infantry`, `ai`, `enemies` | Soldiers, weapons, habits, squads |
| `WeaponDef.throughInfantry` | Shells that pass through soldiers |
| `PhysicsWorld`: `passable` bodies and a `skip` filter on `castCircle` | Only scenery stops soldiers; shots can ignore some of them |
| `render/views/InfantryView`, `infantry/` | The figure |

### Decisions

| # | Decision | Choice | Other options, and why not |
|---|---|---|---|
| I1 | What a soldier is in code | A `Vehicle` def (T-177) | *Its own entity*: a better name, but weapons, AI, damage and spawning would need a second version |
| I2 | One unit or individuals | Individuals with a shared `Squad` (T-178) | *One unit*: cheaper, but they moved as one block |
| I3 | Shells | Go through soldiers (T-180) | *Stop at the first*: soldiers would shield tanks |
| I4 | Driving at them | They get out of the way; pinned, unhurt (T-179) | *Solid*: people would stop a tank. *Crushed*: gory, and better than any gun |
| I5 | Friends in the way | Their own side's shots pass them, and they pass each other (T-181) | *Solid*: squads would jam in gaps and hold fire for each other |
| I6 | Size | Drawn about a fifth bigger than true to scale | True scale is hard to see from this camera |

## Build order

1. ✅ Rifle squad as one unit (replaced)
2. ✅ Individual soldiers: own spots, cover, covering fire, dodging, pinning by near misses
3. ✅ Rocket team, machine gun and flame squad (sandbox only)
4. ⬜ Brendan plays them; numbers and feel settled
5. ⬜ **Into the rooms:** measure each squad's threat (`fightScore.test.ts`), add them to `ROOM_ENCOUNTERS`, long soak
6. ⬜ **Formations** (Brendan: advanced, later): a line when shooting, a file through gaps, a wedge in the open. Would be places offered by the `Squad`, which soldiers may still leave for cover
7. ⬜ **Polish:** grouped drawing, kneeling and reloading movements, sounds with the sound work

## Open questions for Brendan
1. Do they feel like individuals now, or too scattered? (`leash` in `defs/ai.ts`)
2. Is driving at them fun, and is 2 s of pinning right?
3. Can you tell the specialists apart at a glance?
4. Which squads are too weak or too strong?
5. Should the summary count squads or soldiers? Today it counts soldiers.

## Known limits
- Threat numbers in `defs/enemies.ts` are guesses, so no wave or room may use squads yet.
- Each soldier costs about 6 draws, shadows included: a second rifle squad took a scene from 163 to 215. Many squads need grouped drawing first.
