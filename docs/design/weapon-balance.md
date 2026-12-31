# Weapon rebalance — in discussion

_Started 2026-12-31. Brendan: "all the weapons need to be rebalanced and re-thought out so let's discuss that." Nothing here is decided and no number has changed. Families and slots: [`weapons.md`](weapons.md)._

## Where they stand (1.12.0)

Measured by firing each real weapon at its best trigger rhythm, every shot hitting, flight time left out. Damage per second is over a 40 s fight, reloads and cooling included, before armor. The laser is at 6 u or closer.

| Weapon | Stars | Mount | Damage per second | Light tank, front (s) | Heavy tank, side (s) |
|---|---|---|---|---|---|
| Plasma caster | 15 | large | 19.5 | 0.5 | 2.3 |
| Autocannon | 9 | medium | 25.8 | 3.0 | 3.7 |
| Laser | 22 | large | 19.1 | 2.8 | 4.0 |
| Flame projector | 17 | large | 26.8 | 1.7 | 4.1 |
| Chain gun | 12 | medium | 20.0 | 3.1 | 4.3 |
| Gauss gun | 20 | medium | 25.9 | 3.6 | 4.3 |
| Light cannon | free | medium | 28.1 | 2.7 | 4.5 |
| Flamethrower | 14 | medium | 24.7 | 2.2 | 4.6 |
| Heavy machine gun | 6 | medium | 24.0 | 3.1 | 4.7 |
| Heavy cannon | 15 | large | 22.0 | 2.5 | 5.0 |
| Missile pod | 14 | medium | 21.0 | 4.0 | 5.1 |
| Grenade launcher | 5 | small | 21.6 | 2.5 | 5.5 |
| Swarm launcher | 18 | large | 15.8 | 6.0 | 6.4 |
| Machine gun | free | small | 11.9 | 4.6 | 9.7 |
| Heavy rocket | 12 | large | 9.6 | 5.0 | 10.0 |
| Railgun | 25 | large | 14.0 | 5.9 | 10.6 |
| Mortar | 11 | large | 8.4 | 10.0 | 15.0 |
| Light missile pod | 8 | small | 7.2 | 12.7 | 18.0 |

## What is wrong

1. **The free light cannon has the best damage per second**, and it is also exact, fast and breaks crates.
2. **The slow, heavy weapons pay least.** The railgun costs most and takes more than twice as long as the free gun.
3. **The middle is one lump:** eleven guns kill a heavy from the side in 3.7–5.5 s, from free to 22 stars.
4. **Plasma stands alone:** any face, 2.3 s, so where you hit stops mattering (pillar 1).
5. **Small mounts:** the grenade launcher does nearly twice the machine gun's damage; the light missile pod does less than the machine gun.

## Proposed rule

The light cannon stays as it is and is the yardstick. A weapon that is harder to use pays more **at its own job**, and is worse than the light cannon at something else.

| Job | Weapons | What it should be able to do |
|---|---|---|
| All-round | Light cannon, autocannon, heavy machine gun | About today's numbers |
| One big hit | Heavy cannon, railgun, heavy rocket | Railgun: a light tank from the front in one shot. Heavy cannon and rocket: a heavy from the side in two |
| Close in | Flamethrower, flame projector | About half again the light cannon's damage |
| Over cover | Mortar, grenade launcher | Mortar: a light tank in two shells, wherever it hides. Grenades: a little less than now |
| Groups | Missile pod, swarm launcher, gauss gun | Less than the light cannon on one target, clearly more on two or three |
| Steady aim | Laser, chain gun | Beat the light cannon only while kept on the target |
| Answers armor | Plasma caster | Best against a heavy's front, ordinary against everything else |

First numbers to try, if the rule is agreed: railgun 70 → 110, heavy cannon 55 → 75, heavy rocket 48 → 75, mortar 42 → 70.

**Watch out:** the enemies' guns are the player's, tuned down (`defs/enemyWeapons`), so the heavy cannon's rise needs their tuning lowered to leave them as they are. Prices are set again afterwards.
