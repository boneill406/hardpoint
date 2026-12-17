# Infantry: squads on foot

_Asked for by Brendan 2026-12-17: one-unit squads approved, several kinds wanted (rockets, machine gun, flamethrower), and a first prototype. Post-slice work: the waves and the rooms don't use squads yet. Everything marked **proposed** is Claude's, for Brendan to confirm or change._

**Goal:** enemies that ask for a different answer than a tank does. Today the cannon is the right answer to everything. A squad should make you reach for the machine gun, a blast, or the throttle.

## How a squad works

A squad is one unit with one mind, drawn as several soldiers who share its health.

| You do | What happens |
|---|---|
| Hit it with a shell | One soldier falls, however big the shell |
| Machine-gun it | One soldier falls every 3 rounds: five are gone in about 1.3 s |
| Land a blast on it (rocket, grenade, mortar, mine) | Everyone in the radius takes it |
| Burn it | Everyone burns |
| Drive at it | They leap aside and lie pinned for 2 s: no moving, no firing. You aren't slowed and nobody is hurt |
| Lay a mine or fire an EMP | Nothing: a soldier is too light for the one and has no electronics for the other |
| Pop smoke | It stays put and holds fire |

- Fewer soldiers means less fire: each has his own gun, and it falls silent with him.
- The space a squad fills shrinks as soldiers fall, so you can't hit where nobody is left.
- Nothing gory: a hit soldier drops, lies there for a second and fades.

## The squads (proposed)

Each needs a different answer, otherwise it is only a new picture.

| | **Rifles** (built) | **Machine gun** | **Rocket team** | **Flame squad** |
|---|---|---|---|---|
| Soldiers | 5 | 4: gunner, loader, 2 rifles | 3: launcher, loader, rifle | 4: flamer, 3 rifles |
| Threat | Chip damage that adds up if ignored | Steady fire down one lane | One big rocket, about 20 armor | Burns you up close |
| How it fights | Walks to a spot by cover, shoots for 4 s, moves on | Sets up for 1.5 s, then covers about 60° in front of it. Has to pack up to turn | Keeps back behind cover, kneels with 1 s of warning, fires, hides for 6 s | Waits round a corner, then rushes you |
| Your answer | Machine gun, or drive through | Go round it, or lob over its cover | Move when the sign shows. Killing one while it aims stops the shot | Keep your distance, shoot it on the way in |
| What it teaches | Use your second gun | Flanking | Dodging | Backing up |
| Work | Done | S–M: set-up state, facing limit | S–M: kneel, hide between shots | S: the flamethrower exists; a rush like the Humvee's |

**Later, if these are fun:** a mortar team (shares work with the mortar truck), engineers who lay mines or put up barricades, a sniper with a laser line you can see.

### Choices within them
- **Who carries the special weapon.** The squad's leader is always the last to fall, so a rocket team stays dangerous until it is gone. The other way, the carrier can fall first and the rest only have rifles: more realistic, but luck decides. _Proposed: last to fall, and drawn in a different color so you can see what it is._
- **Pinning by near misses.** A blast close by could pin a squad too, which makes grenades and mortars better at stopping a machine gun. _Proposed: add it with the machine gun squad._
- **Damage from driving over them.** _Proposed: none._ You get 2 s of silence instead. With damage, driving over everything would beat the machine gun.

## How it is built

A squad is a `Vehicle` with an `infantry` block in its def, not a new kind of entity. Weapons, damage, spawning, AI sight, health bars and stats then work with no code of their own.

```mermaid
flowchart LR
  def["RIFLE_SQUAD def<br/>legs, rifles, 5 soldiers"] --> v[Vehicle]
  v --> inf["Infantry<br/>who is standing, pinned?"]
  ai["InfantryController<br/>walk, stand, shoot"] --> v
  v -->|reads| view["InfantryView<br/>5 soldiers in formation"]
```

| Piece | What it does |
|---|---|
| `vehicles/InfantryDef`, `Infantry` | Soldiers' places, how many are standing, the circle they fill, pinned time |
| `vehicles/runOver` | Is a vehicle driving into them, and which way do they leap |
| `controllers/InfantryController`, `ai/InfantryAiDef` | Walk to a spot, stand and shoot, move on. Shares spot choice, paths, aim and smoke with the tanks |
| `defs/infantry` | The squad and its rifles |
| `PhysicsWorld`: new `passable` option on a vehicle body | Walls, cover and other squads stop it. Vehicles and barrels pass through. Shots hit it |
| `render/views/InfantryView`, `infantry/` | The figures: they trail their place in the formation, swing their legs, drop, fall |

### Decisions

| # | Decision | Choice | Other options, and why not |
|---|---|---|---|
| I1 | What a squad is in code | A `Vehicle` def (T-177) | *Its own entity*: a better name, but weapons, AI, damage and spawning would all need a second version |
| I2 | What shots hit | One circle round the soldiers still standing (T-178) | *A circle per soldier*: exact, but five bodies to keep together, and a shell flies through the gaps |
| I3 | Big shells | A direct hit takes one soldier at most | *Full damage*: one cannon shell would clear a squad, so the machine gun would still have no job |
| I4 | Driving through them | They leap aside, pinned, unhurt (T-179) | *Solid*: five people would stop a tank. *Crushed*: gory, and better than any gun |
| I5 | Size | Soldiers drawn about a fifth bigger than true to scale | True scale is hard to see from this camera |

## Build order

1. ✅ **Rifle squad** (prototype, sandbox only: `?mode=sandbox&infantry=1..3`)
2. ⬜ Brendan plays it; numbers and feel settled
3. ⬜ **Rocket team**: the one that changes how you fight, so it comes before the machine gun
4. ⬜ **Machine gun squad**, with pinning by near misses
5. ⬜ **Flame squad**
6. ⬜ **Into the rooms:** measure each squad's threat (`fightScore.test.ts`), add them to `ROOM_ENCOUNTERS`, long soak. They suit the hand-made rooms best, behind low walls
7. ⬜ **Polish:** grouped drawing so many squads stay cheap, leaping and reloading movements, sounds with the sound work

Each step can be played before the next starts.

## Open questions for Brendan
1. Are these the right four, in this order?
2. Is driving through them fun, and is 2 s of pinning right?
3. Can you tell the soldiers apart from the ground and the crates at a glance?
4. Is the rifle squad too weak, too strong, or right? Alone it should be harmless, two with a tank should not.
5. Should the summary count squads or soldiers?

## Known limits of the prototype
- The threat numbers (`RIFLES` in `defs/enemies.ts`) are a guess, so no wave or room may use squads yet.
- Squads pick spots by cover but stand where they can see you, so they don't hide while waiting.
- A squad costs 15 draws, plus 15 for shadows: about a tank. Fine for three or four.
