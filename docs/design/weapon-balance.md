# Weapon rebalance

_Started 2026-12-31. Brendan: "all the weapons need to be rebalanced and re-thought out so let's discuss that." Agreed in outline the same day (below); steps 1 and 2 are built. Families and slots: [`weapons.md`](weapons.md)._

## What Brendan said (2026-12-31)

- **The rule below: yes.**
- **More light weapons**, and the heavy machine gun moved to the machine gun's size.
- Railgun and mortar: not worth picking. Missiles: not so far. Heavy cannon: should do more. Laser: cool, should do more damage. Autocannon: good, maybe a little overpowered. Flame projector: fun and looks great, but hard to use as a lob.
- **Lobs:** hard to see where they land, and hard to set the distance in time against moving targets.

**Order he agreed to:** 1. lob aiming (built, 1.13.0); 2. new numbers, the mortar's left until he has played the lob aiming; 3. three light weapons; 4. prices.

**Step 2 as built (1.14.0, 2026-12-31).** Measured the same way as the table below; seconds to destroy.

| Weapon | Change | Damage per second | Light tank, front (s) | Heavy tank, side (s) |
|---|---|---|---|---|
| Light cannon | None: the yardstick | 28.1 | 2.7 | 4.5 |
| Railgun | 70 → 110 | 22.0 (14.0) | 1.2 (5.9) | 5.9 (10.6) |
| Heavy cannon | 55 → 75 | 30.0 (22.0) | 2.5 | 2.5 (5.0) |
| Heavy rocket | 48 → 75, blast the same | 15.0 (9.6) | 5.0 | 5.0 (10.0) |
| Missile pod | 14 → 19, blast 10 → 13 | 28.5 (21.0) | 1.1 (4.0) | 4.3 (5.1) |
| Swarm launcher | 5 → 7, blast 2 → 3 | 22.1 (15.8) | 0.6 (6.0) | 6.1 (6.4) |
| Light missile pod | 9 → 18, blast 7 → 12 | 14.4 (7.2) | 5.3 (12.7) | 7.9 (18.0) |
| Flamethrower | 30 → 45 a second | 33.3 (24.7) | 1.6 (2.2) | 2.6 (4.6) |
| Flame projector | 22 → 36 a second | 32.2 (26.8) | 1.4 (1.7) | 2.8 (4.1) |
| Laser | Full strength to 15 u (was 6) | 19.1, now to 15 u | 2.8 | 4.0 |
| Autocannon | Reload 2 → 2.5 s | 21.6 (25.8) | 3.5 (3.0) | 4.2 (3.7) |
| Plasma caster | 30 every 0.5 s → 26 every 1.2 s, 25 reactor (was 30) | 18.8 (19.5) | 2.4 (0.5) | 4.8 (2.3) |
| Heavy machine gun | Medium → small mount; 5 a round, 5 a second, 18 to overheat | 16.9 (24.0) | 3.6 (3.1) | 5.6 (4.7) |

- **Enemies are as strong as before:** the heavy tank's gun and the flame soldier's are retuned against the new numbers, and a test pins them.
- **The playground's walker** has a chain gun on its right arm now, since the heavy machine gun became a small gun.
- **Look at next:** a whole rack of swarm or missiles now destroys a light tank from the front in one go. The laser still only matches the light cannon; 48 a second would put it ahead while it stays on the target. Gauss, chain gun, grenades and mortar are unchanged.

**Light weapons for step 3, proposed:** scatter gun (wide blast, close), light laser (shares the reactor), 20 mm cannon (bursts of three).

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

## The rule

The light cannon stays as it is and is the yardstick. A weapon that is harder to use pays more **at its own job**, and is worse than the light cannon at something else.

| Job | Weapons | What it should be able to do |
|---|---|---|
| All-round | Light cannon, autocannon | About today's numbers |
| One big hit | Heavy cannon, railgun, heavy rocket | Railgun: a light tank from the front in one shot. Heavy cannon and rocket: a heavy from the side in two |
| Close in | Flamethrower, flame projector | About half again the light cannon's damage |
| Over cover | Mortar, grenade launcher | Mortar: a light tank in two shells, wherever it hides. Grenades: a little less than now |
| Groups | Missile pod, swarm launcher, gauss gun | Less than the light cannon on one target, clearly more on two or three |
| Steady aim | Laser, chain gun | Beat the light cannon only while kept on the target |
| Answers armor | Plasma caster | Best against a heavy's front, ordinary against everything else |

**Watch out:** the enemies' guns are the player's, tuned down (`defs/enemyWeapons`), so the heavy cannon's rise needs their tuning lowered to leave them as they are. Prices are set again afterwards.
