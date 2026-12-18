# Infantry: soldiers on foot

_Asked for by Brendan 2026-12-17: several kinds of squad, and a prototype. The first version was one unit drawn as five soldiers; Brendan found it odd that they all moved together, so it was rebuilt the same day as individual soldiers, and then given tactics: corners, covered routes and two teams. Since step 8 they are in the waves and the rooms. Everything marked **proposed** is Claude's, for Brendan to confirm or change._

**Goal:** enemies that ask for a different answer than a tank does. A squad should make you reach for the machine gun, a blast, or the throttle.

## How soldiers work

Each soldier is a unit of its own, with its own health, gun and mind. A squad only agrees on where each of its two teams fights, which spots are taken, and who covers whom. Friendly fire is on (Brendan).

| You do | What happens |
|---|---|
| Fire a shell at them (light or heavy cannon, gauss, railgun) | It goes through, felling every soldier on its line, and still hits the tank behind at full strength |
| Machine-gun them | Two rounds each |
| Land a blast (rocket, grenade, mortar, mine) | Hurts everyone in the radius. Those just outside it are pinned for 1.2 s |
| Burn them | Each one in the fire burns. They keep out of burning ground and your flamethrower's reach, go a long way round, and dive clear if it lands beside them |
| Shoot the flamer | His fuel goes up: anyone right beside him falls, others nearby burn, a tank is only singed |
| Drive at them | A slow tank they walk away from. From a fast one most jump clear at the last moment (about two in three) and lie there for 2 s, no moving or firing. Anyone you catch dies, also one still lying there; one you only brush past doesn't. You aren't slowed |
| Lay a mine or fire an EMP | Nothing: too light for the one, no electronics for the other |
| Pop smoke | They stay put and hold fire |

**What each soldier does**
1. Makes for a corner near his team's ground, or else near himself. There he stands flat against the cover, just far enough behind its edge to be hidden, gun toward the edge. On the way he goes from cover to cover, dashes of up to 7 u, shooting a turn or two from each. Seen on a longer run, he breaks for the closest cover. His route keeps out of your sight and close to walls where it can.
2. Leans out slowly with his gun up and stops the moment he sees you ("slicing the pie"), so as little of him shows as possible. As you move he shuffles along the cover to keep it so.
3. Shoots in short bursts for about 2 s, then steps back for about 1.6 s and does it again. Times and walking speeds differ by up to a fifth. After four turns he looks for another corner.
4. Ducks at once when he is hit, when his magazine is empty or his gun overheats, or when your gun has been on him for 0.6 s (the gunner 0.9 s), and stays down while you keep it on his corner, up to 2.5 s longer.
5. With a friend in his line of fire he holds fire, then finds another place.
6. With no corner near, he shoots from open ground and shifts at least 1.5 u between turns.

**What the squad does**
- **Two teams.** The base team opens fire. Only then does the flank team move, to ground well round from it, so you can't hide from or face both.
- **They take turns.** Every 20 s, or when it loses sight of you, a team picks new ground, 2 u nearer to you each time (down to 7.5 u), and it waits for the other to be shooting before it goes.
- **Covering fire.** Nobody steps back or moves unless somebody else is shooting, except to save his skin.
- **Friendly tanks mind them.** Their routes go round men they can see, and they brake for one in front; men step out of their way. One a crew can't see may still be run over.
- **Ground is picked by its corners:** a place with room for four to fight from cover beats a nearer one without.

```mermaid
stateDiagram-v2
  [*] --> Advance
  Advance --> Cover: behind his corner
  Cover --> Peek: rested and loaded
  Peek --> Engage: sees you
  Engage --> Cover: shot long enough, someone else shooting
  Engage --> Advance: lost sight, friend in the way, or team moved
  Advance --> Engage: no corner near, shoots from the open
  Engage --> Pinned: dived aside, or a near miss
  Pinned --> Advance: back up
```

## The squads (all built, numbers proposed)

| | **Rifles** | **Rocket team** | **Machine gun** | **Flame squad** |
|---|---|---|---|---|
| Base team | 3 rifles | Launcher (red) | Gunner (teal), 1 rifle | 3 rifles |
| Flank team | 2 rifles | 2 rifles | 2 rifles | Flamer (orange) |
| Special weapon | None | One rocket, 1 s warning, 6 s reload | Your own light machine gun: same rate and heat bar, 30% of the damage, overheats after 3 s of fire, 0.7 s warning (was 22.5% and 2 s; Infantry 13: about twice a rifleman over time) | Short flame, sets you alight |
| Your answer | Machine gun, or drive at them | Kill the launcher first; dodge | Break his line of sight, then get him while his gun cools (2.8 s) | Shoot the flamer early: his fuel does the rest |
| Damage in 20 s to a tank that sits still | 46 | 54 | 88 | 75 |

A rifle fires bursts of three or four at 0.4 a round from a magazine of 20, then takes 2.5 s to change it. They engage from 11 to 16 u and shoot up to 21 u.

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
| `ai/Squad`, `TeamGround`, `SquadAiDef` | What the soldiers of one squad share: each team's ground, and whose turn it is |
| `ai/Corners`, `cornerGround` | Where one can hide and lean out; which ground has most such places |
| `ai/Exposure` | Which cells you can see, so routes avoid them |
| `ai/soldierSpots`, `friendlyLines`, `controllers/InfantryController`, `ai/InfantryAiDef` | One soldier's spot and decisions |
| `FOOT_GRID` | Soldiers' own nav grid: they fit closer to walls than tanks |
| `modes/placeEnemy`, `EnemyDef.followers` | Puts a tank or a whole squad in the world. A squad counts as one enemy |
| `defs/infantry`, `ai`, `enemies` | Soldiers, weapons, habits, squads |
| `WeaponDef.throughInfantry` | Shells that pass through soldiers |
| `PhysicsWorld`: `passable` bodies and a `skip` filter on `castCircle` | Only scenery stops soldiers; shots can ignore some of them |
| `render/views/InfantryView`, `infantry/` | The figure: `soldierBody` (its shapes), `softShapes` (rounded parts), `soldierMotion` (walk, stance, fall; pure, tested) |

### Decisions

| # | Decision | Choice | Other options, and why not |
|---|---|---|---|
| I1 | What a soldier is in code | A `Vehicle` def (T-177) | *Its own entity*: a better name, but weapons, AI, damage and spawning would need a second version |
| I2 | One unit or individuals | Individuals with a shared `Squad` (T-178) | *One unit*: cheaper, but they moved as one block |
| I3 | Shells | Go through soldiers (T-180) | *Stop at the first*: soldiers would shield tanks |
| I4 | Driving at them | Whoever is caught dies, under either side's tanks; with luck he jumps clear first (Brendan, T-179) | *Unhurt* (first version): you expect it to kill. *Always jump*: you would never catch one |
| I5 | Friends in the way | Friendly fire hits them (Brendan), so they keep out of each other's lines; bodies pass each other (T-181) | *Shots pass friends* (first version): flames that spare the man in front look wrong |
| I6 | Size | Drawn about a fifth bigger than true to scale | True scale is hard to see from this camera |

## Build order

1. ✅ Rifle squad as one unit (replaced)
2. ✅ Individual soldiers: own spots, cover, covering fire, dodging, pinning by near misses
3. ✅ Rocket team, machine gun and flame squad (sandbox only)
4. ✅ Tactics: corners, covered routes, two teams, friendly fire, fuel tank
5. ⬜ Brendan plays them; numbers and feel settled
6. ✅ **Into the waves and rooms:** threats measured, lineups and encounters added, at most two squads in a room's fight
7. ⬜ **Formations** (Brendan: advanced, later): a line when shooting, a file through gaps, a wedge in the open. Would be places offered by the `Squad`, which soldiers may still leave for cover
8. ⬜ **Polish:** grouped drawing, kneeling and reloading movements, sounds with the sound work

## Open questions for Brendan
1. Do they look like they have a plan now?
2. Is driving at them fun, and is 2 s of pinning right?
3. Can you tell the specialists apart at a glance?
4. Which squads are too weak or too strong?
5. Should the summary count squads or soldiers? Today it counts soldiers.

## Known limits
- Threats come from a pilot who aims like a person, not from people (T-186).
- On a rooms floor one soldier's route can take 20–30 ms: about one tick in 2,000.
- Each soldier costs 5 draws, plus 5 for shadows: about 100 for two rifle squads. Many squads need grouped drawing first.
