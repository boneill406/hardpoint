# Props and hazards (brainstorm)

_2026-12-17. A draft for Brendan to pick from; nothing here is decided or built unless it says so. Beyond the slice: it belongs to rooms and expeditions ([`expedition.md`](expedition.md) §4, whose obstacle table this extends)._

**The test for a prop:** does it stop a different mix of things than what we have? Today everything stops driving, shots and sight alike, and only differs in whether it breaks. Anything that passes the test changes fights. Anything that doesn't is a new look for an old prop, which is still worth having, because looks are cheap.

Size: **S** reuses code that exists, **M** needs one new rule, **L** needs a new system or AI work.

## 1. New looks for what we have

Same rules as the pillar or the crate, so only a model and a footprint.

| Prop | Behaves like | Where it fits |
|---|---|---|
| Boulders, in three sizes | Pillar | Desert |
| Shipping container | Long pillar | Depot. Makes lanes |
| Concrete block, bunker corner | Pillar | Hardpoint |
| Burned-out truck or tank | Pillar | Everywhere: the lost column |
| Pallets, supply stack, market stall | Crate | Depot, village |

## 2. Obstacles that play differently

| Prop | Stops driving | Stops shots | Hides you | Breaks | What it does to a fight | Size |
|---|---|---|---|---|---|---|
| **Sandbags, low wall** | Tanks | No | No | Cannon, or a heavy tank driving through | You can shoot each other but not reach each other. Soldiers kneel behind it | M |
| **Bush, tall scrub** | No | No | Yes | Driven flat, burns | An ambush spot for both sides | M |
| **Tree** | Yes | The trunk only | Barely | Cannon, ramming, fire | Falls away from the hit and stays as a log: cover you make | M |
| **Wire fence** | Soldiers | No | No | Any vehicle | Tanks make the doors. Keeps squads off you until then | M |
| **Mud-brick wall** | Yes | Yes | Yes | Piece by piece | The room opens up as you fight | M |
| **Wreck of a tank you killed** | Yes | Yes | Yes | Several hits | Where you kill things matters | M |
| **Tank traps** | Vehicles | No | No | No | Soldiers pass, you don't | S |
| **Trench** | Vehicles | No | Soldiers in it | No | A gun line you can't run over; mortars and fire clear it | L |

## 3. Hazards

| Hazard | What happens | Counterplay | Size |
|---|---|---|---|
| **Fuel barrel** | A shot sets it off: a blast, then burning ground. Barrels set each other off | Lure them next to it; don't park there | S |
| **Mines already laid** | The mines we have, owned by the enemy, visible | Shoot them, or lead a chaser over | S |
| **Gas canister** | Hit, it flies off at random and then bursts | Funny, and nobody is safe | M |
| **Ammo dump** | A big barrel: smokes for 2 s, then a large blast | The warning is time to leave | S |
| **Oil slick** | Little grip; burns if lit | Drift through it, or light it under them | M |
| **Mud, shallow water** | Slow; water also puts out fire | Go round, or fight from the far side | M |
| **Guard turret** | The sentry we have, on the enemy's side, by a door | Come at it from outside its view | S |
| **Dust storm** | Everyone sees less, in waves | Close in while it blows | M |
| **Artillery** | A circle on the ground, then a shell | Keep moving; drag enemies into it | M |
| **Pylon, generator** | Shot, it stuns tanks nearby like the EMP | Save it for the heavy tank | S |

## 4. Not worth it yet

- **Moving walls, crushers:** look like a factory, which isn't our setting, and the path grid would be rebuilt all the time.
- **Cliffs, bridges, ramps:** the simulation is flat (ADR-0005).
- **Pure decoration you can't drive through:** it looks like cover and isn't, or blocks for no reason. Decoration should be flat, or crushed without slowing you.

## 5. What the code needs

- **One table of rules per kind.** Today a `Prop` has `destructible` and a height. It would get a def: stops vehicles, stops soldiers, stops shots, hides, what breaks it, what it does when it goes. New props are then data.
- **Already there:** blasts and chains (mines), burning ground (napalm), blocking sight but not shots (smoke), health on a prop (barricade), bodies that let some things through (soldiers), the stun (EMP), sentries.
- **The AI has to understand each one,** and this is the real cost. It must not hide behind sandbags that don't hide it, must keep away from barrels, and should know a bush it can drive through isn't a wall.

## 6. Proposed first batch

1. **The table of rules** (nothing changes in play)
2. **Fuel barrels**
3. **Sandbags**
4. **Bushes**
5. **Boulders and wrecks**, as looks only

Three new rules that nothing built has, plus enough scenery for a first desert room. All of it would go in the sandbox and rooms mode; the wave arena stays as it is.

**Then:** trees that fall, wrecks of tanks you killed, mines and turrets in rooms.

## 7. Questions for Brendan

1. Is the first batch right, or is something in §2 or §3 more exciting?
2. Can enemies hide in bushes too, or only you? (Proposed: both, and firing gives you away for 2 s.)
3. Should enemies avoid barrels perfectly? (Proposed: no. They keep off when idle and forget in a fight, or you never get to use one.)
