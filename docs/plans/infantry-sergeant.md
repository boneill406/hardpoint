# Plan: the sergeant (Infantry 14)

_Status: **approved** 2026-12-17; to be built as P3 of [`design/soldiers.md`](../design/soldiers.md). From his picks of 2026-12-17: one sergeant per squad, a bit tougher, a different helmet, throws grenades when you sit still or hide behind cover, with the warning sign, and his own entry on the summary._

## What he is
- One man in each squad becomes the sergeant: the rifle squad's leader first. The other squads' leaders are their special weapon, so in those a rifleman takes the role (**D1**).
- He carries a submachine gun, has more health (**9**, against 6), a different helmet (a peaked cap with a band, or a darker helmet with a stripe; picked on a scratch page) and **hand grenades** as a second weapon.
- He's a kind of his own, `sergeant`, so he gets his own summary entry and picture. By threat he goes after the rifleman, before the machine gunner.

## The grenade
- A new `WeaponDef` in `defs/infantry.ts`, `HAND_GRENADE`: lobbed like the grenade launcher (the same `arc` and fuse code, so nothing new in flight or blast), but thrown short (4–9 u) and slower. Splash only: radius ~1.6 u, damage ~10 at the center.
- Limiters: a **windup of 1 s** (the warning sign over him, like the rocket soldier's) and a **reload of 8 s**. One grenade in the air at a time.
- It lands where you are when he lets go: no leading. If you move while it's in the air, it misses. That's the counter (**D2**).

## When he throws (the AI)
A new state on `InfantryController`, active only for a soldier whose def carries a grenade:
- **You're parked:** your tank has moved less than ~1 u in the last 2 s, you're inside his throwing range, and he can see you.
- **You're behind cover:** he can't see you, but the squad's last sighting (the same memory used for smoke) is in throwing range, and the arc clears the cover (`Simulation.lobPreview` already says where a lob comes down).
- Otherwise he fights as a rifleman. While he winds up he stands still, as the rocket soldier does.

## What's new in the sim
- `InfantryDef.kit` gains `'sergeant'`, and `SoldierKit` follows it (the kit stays cosmetic, read only by the figure and the summary).
- `InfantryController` can fire the **secondary** trigger (it fires only the primary today). One new state, `Throw`, plus a "parked" measure of the target.
- A squad def gets its sergeant in `followers` (or as the leader for rifles); `fightScore` threats refit with the soak.
- No new projectile, blast or event types; the warning sign already listens for `ShotTelegraphed`.

## Build order
1. `HAND_GRENADE` + tests: a thrown grenade lands short of a tank's cannon range, its blast drops soldiers and dents tanks.
2. The `Throw` state + tests: throws at a parked tank in range; doesn't throw at one moving; throws over a crate at a tank hiding behind it; never two in the air.
3. The sergeant def and kit, squad defs, the helmet on the figure, the summary rank.
4. Fight-score refit, soaks, docs (GDD, architecture, dev log, trade-offs).

## Decisions (Brendan, 2026-12-17)
- **D1:** every squad has a sergeant: the rifle squad's leader, and a rifleman in the others.
- **D2:** the grenade lands where you were (Brendan left it to me).
- **D3:** your soldier in the sandbox gets grenades too (G).
- **Main gun:** a submachine gun, not a rifle: short range, fast fire (Brendan). Starting numbers in [`design/soldiers.md`](../design/soldiers.md) P3.
