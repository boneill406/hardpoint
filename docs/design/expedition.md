# The expedition: what the game grows into

_Started 2026-12-16 from Brendan's answers to [`expansion.md`](expansion.md), sections 1–6. "Decided" is his; everything under "Proposal" is Claude's, for him to change. None of it starts before the slice is signed off._

## Decided

| Topic | Decision |
|---|---|
| End game | The **expedition** is the main mode. Wave survival stays as a side mode. Co-op eventually. Team battles with bots as teammates: liked, not a priority |
| Length | About 12 minutes to start |
| Floors | Each floor is a checkpoint, with a boss room. The last floor has the final boss. Dying sends you back to the start of that floor, not of the run |
| Path | A main path you must clear, plus side rooms that are worth finding |
| Health | Repairs are paid for with the same currency as upgrades. Enemies and crates sometimes drop repair kits |
| Dying | You keep unlocks. Your build goes back to what it was at the start of the floor |
| Room kinds | Hold, hunt and breakthrough are kinds of room, not separate modes. No daily floor or boss rush for now |
| During a run | Cards first. Salvage later, without Robokill's clutter of worse weapons |
| Between runs | Unlock options, not power |
| Customization | Parts, and armor placed by face. Reactor weapons and armor come later |
| Rooms | A mix of sizes, shapes and kinds, designed on purpose, with more obstacles and hazards, all tied to a theme |
| Enemies | More kinds. First: mortar truck, infantry squad, ace medium tank, and a wheeled rocket carrier (Brendan's idea). The shield carrier wasn't picked |
| Retrying a floor | Free at first |

Still open: **the setting** (none of the first three won him over; since 2026-12-26 he leans to a toy war of plastic army men, to decide after playtesting, see `pending.md`) and backtracking.

## 1. Setting

_Not decided. Brendan, 2026-12-16: none of these yet, keep brainstorming. The other sections use the lost column only as an example._

**What it has to be (Brendan, 2026-12-16):**
- The player belongs to a **proper military**. No scavengers.
- The enemy can be another proper military, insurgents, aliens and so on.
- Not too historical, and not cheesy sci-fi.

**First proposal: the lost column.** A relief column was sent to take back a mountain fortress, the Hardpoint, from the insurgents. It went silent. You are the one machine sent after it.

| Floor | Place | What it's made of | Its own hazard |
|---|---|---|---|
| 1 | **The approach:** desert road and a village | Boulders, scrub, mud walls, the first wrecks of the column | Mines on the road |
| 2 | **The depot:** the insurgents' supply yard | Containers, crates, trucks, fences | Fuel barrels |
| 3 | **The Hardpoint:** bunkers and gun lines | Concrete, barricades, trenches | Turrets guarding doors |

Why this one:
- **Everything in a room has a reason to be there.** Wrecks are the column's, crates are supplies, barricades are the enemy's.
- **Salvage makes sense:** you rebuild your machine from your own side's dead.
- **The boss is the answer to the mystery:** the column was destroyed by a captured prototype walker, whose parts you have been finding. Beat it and the walker is yours.

It is told by places and one or two lines on screen per floor, not cutscenes.

| Other option | For it | Against it |
|---|---|---|
| **Retake your own base**, overrun in the night | Doors, crates and gates all fit; close to Robokill | Indoors throughout, so few natural obstacles, and floors look alike |
| **A weapons proving ground** whose machines run wild | Excuses any hazard, and aliens later | "It's a test" makes nothing matter |

## 2. A floor

```mermaid
flowchart LR
  S[Start] --> A[Fight] --> B[Fight] --> C[Elite] --> D[Fight] --> X[Boss] --> N[Next floor]
  A --- s1[Shop]
  B --- s2[Trap]
  C --- s3[Cache]
```

**Proposal:** three floors of about 4 minutes: 4–5 rooms on the main path, 2–4 side rooms, then a boss. Six of today's rooms take Brendan about 2 minutes.

**Reasons to explore**
- **Shop:** one on every floor, always off the main path.
- **Cache:** a guarded bonus room with a card or a part.
- **Trap:** an ambush that pays double. It always has a tell, such as fresh tracks or a door that's already open, because every threat should be visible (pillar 2).
- **Parts of something bigger** (Brendan's idea): three parts unlock a vehicle or weapon for good. Each floor has a chance of one on the main path, and side rooms are extra chances. Each floor without one raises the next floor's chance, so bad luck ends. This could *be* the unlock system between runs: found in play, not bought in a menu.

**Backtracking:** side rooms are one door off the main path, so there's little to drive back through. If it still drags, clicking a cleared room on the map could take you there.

**Retrying a floor:** **free at first** (decided). You already lose the floor's cards, money and about 4 minutes. Any fee makes the second try harder than the one you just lost, and that snowballs. If free turns out to have no tension, take a **share** (about 25%) rather than a flat fee, since a share can never leave you unable to pay.

A retry should build a **new layout**, so you can't just learn the floor by heart.

## 3. Cards

**How it works**
1. Clear a main-path room and three cards appear. The game waits while you choose.
2. Take one, or skip for scrap (the currency). Pay scrap to draw three new ones.
3. Each card shows its picture, the slot it uses, one line on what it does, and the numbers that change next to what you have now.

| Kind | Example |
|---|---|
| **Upgrade** | Cannon reloads 15% faster |
| **Mod** (changes how a weapon works; two per weapon at most) | Shells pass through crates |
| **Swap** | Light missile pod in place of the machine gun |
| **Hull** | Thicker left and right plates, slower turning |
| **Utility** | One more mine; smoke instead of mines |

**Rules that keep it fair and tidy**
- Only cards your vehicle can use, and never one you already have.
- At most one swap in each three, so you aren't pushed off a weapon you like.
- About 4 a floor, 12 a run. More than that and no single card matters.

**Cards, loot and shop side by side**

| | Choice | Clutter | Excitement | Work |
|---|---|---|---|---|
| **Cards** | Always between three good things | None | Steady | Smallest |
| **Loot on the floor** | Often "is this worse?" | Robokill's problem | Highest when it's good | An inventory |
| **Shop** | Planning and saving | None | Low | Small, once there's a currency |
| **Salvage, one at a time** | Take it or scrap it, on the spot | None: nothing is stored | High | Small, after cards |

So: cards, then the shop, then salvage from elites and bosses only. A salvaged weapon is always something the cards don't offer, so it's never just a worse gun.

**Where parts and armor fit:** you set them between floors and before a run, from what you've unlocked. Cards change the run; parts are the machine you bring.

## 4. Rooms

**Why today's rooms feel random:** cover is strewn and then mirrored. Symmetry makes it tidy, but no piece is there for a reason. A designed room asks one question.

| Layout | The question it asks | Size |
|---|---|---|
| **Crossroads** | Four open lanes, cover in the middle: which side do you show? | Standard |
| **Long yard** | They see you from the far end: how do you close in? | 2 cells long |
| **Two lanes** | A wall down the middle with gaps: which side, and when do you switch? | Standard |
| **Courtyard** | A ring round a solid block: chase, or double back? | Standard |
| **Alley** | Narrow and bending: no room to turn, so your front matters | Narrow |
| **Nest** | The enemy starts dug in: how do you crack it? | Standard |
| **Graveyard** | Dense wrecks, short sight lines: who finds whom? | Large |

**By rules**

| Kind | You win by | Note |
|---|---|---|
| Fight | Destroying everyone | Today's rooms |
| Ambush | The same, but the doors shut late and they come from behind | Needs a tell |
| Hold | Staying in a marked area for 40 s | Makes armor facing and deployables matter |
| Hunt | Beating one ace with your kind of tank | Where an enemy medium tank belongs |
| Breakthrough | Reaching the far door | Nothing has to die |
| Elite | Beating one special enemy | Drops salvage |

**Obstacles.** What matters is what each one stops, so every object should be a different mix:

| Obstacle | Stops driving | Stops shots | Hides you | Breaks |
|---|---|---|---|---|
| Crate (built) | Yes | Yes | Yes | One cannon hit |
| Wall, pillar (built) | Yes | Yes | Yes | No |
| Boulder | Yes | Yes | Yes | No. The outdoor pillar |
| Wreck | Yes | Yes | Yes | After several hits |
| Low wall, sandbags | Yes | **No** | No | Cannon |
| Bush, tall scrub | No | No | **Yes** | Driven flat |
| Tree | Yes | Barely | No | Cannon, or ramming |
| Fuel barrel | Yes | Until hit | No | **Explodes** |
| Mud | Slows you | No | No | No |

Low walls, bushes and barrels add the most, because nothing built does what they do. The longer list, with hazards and a proposed first batch: [`props.md`](props.md).

**How rooms would be made:** drawn as text, so both of us can edit them. This one is a 32 × 26 u crossroads at 2 u a character (`#` wall, `B` boulder, `c` crate, `~` bush, `D` door, `G` gate):

```
#######DD#######
#..............#
#..B...c....B..#
#..............#
G...~......~...G
#......BB......#
D......BB......D
G...~......~...G
#..............#
#..B....c...B..#
#..............#
#..............#
#######DD#######
```

About 15 of these, mirrored and turned, placed by kind. The difficulty score (P63) can then be measured per room too, so an open yard counts as harder than a crossroads with the same enemies.

## 5. Enemies

**Infantry** (individual soldiers in squads, Brendan 2026-12-17; planned in [`../plans/infantry.md`](../plans/infantry.md))

| Way to build it | Gains | Costs |
|---|---|---|
| Each soldier on their own | They scatter, hide and flank | 20 small units to steer and draw; hard to see |
| **A squad as one unit** (suggested) | One mind, one body to steer, 4–6 figures drawn in formation; figures fall as its health drops | Soldiers can't split up |
| Crews that climb out of wrecks | A nice moment | Only works on top of one of the others |

How a squad would play:
- **Rifles** do almost nothing to you. A **rocket team** is the real threat: it kneels, shows the usual warning sign, then fires.
- **The machine gun shreds them** and the cannon wastes its shell. That gives the second weapon a job of its own, which playtests said it lacks.
- **They hide behind low cover,** and you can drive at them: they dive out of the way and are pinned for a moment. Nothing gory, to suit the tone.

**The others, in order**

| Order | Enemy | Habit it breaks | Size |
|---|---|---|---|
| 1 | **Mortar truck** | Sitting behind one crate | S–M: the mortar exists |
| 2 | **Infantry squad** | One gun for everything | M |
| 3 | **Rocket Humvee** (Brendan) | Treating every scout alike: this one stops to fire, with a warning | S: the scout and the light missile pod exist |
| 4 | **Ace**, a medium tank like yours | Nobody fights as well as you do | S–M |
| 5 | **Stryker** with a bigger rocket launcher (Brendan) | Staying at long range | M: a new body, and an AI that fights from wheels |
| Not picked | **Shield carrier** | Shooting whatever is in front | M |
| Final boss | **The walker** | Everything | L: its body and legs exist |

A new enemy gets its two difficulty numbers by measuring it, so the room generator can use it from day one.

## What to build first

After the slice is signed off, one step at a time, each playable:
1. **Six drawn rooms** for floor 1, with boulders, low walls, bushes and wrecks. Does a designed room beat a random one?
2. **Ten cards** between rooms. Do you want another run to try another build?
3. **Mortar truck and infantry squad.**
4. **Floors:** main path, side rooms, shop, checkpoint, the first boss.

Steps 1 and 2 test the two riskiest guesses, so they come before the structure around them.
