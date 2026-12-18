# Plan: the sergeant (Infantry 14)

_Status: **done** 2026-12-18 (as built below); approved 2026-12-17, built as P3 of [`design/soldiers.md`](../design/soldiers.md). From his picks of 2026-12-17: one sergeant per squad, a bit tougher, a different helmet, throws grenades when you sit still or hide behind cover, with the warning sign, and his own entry on the summary._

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

## As built (2026-12-18)
- **Defs:** `SERGEANT` (health 9, `kit: 'sergeant'`) with `SUBMACHINE_GUN` (0.35 a round, 14/s, 30 rounds, 2.5 s to reload, 11° spread, 18 u at most) and `HAND_GRENADE` (lobbed 4–9 u in 0.9 s, rolls a little, 1.6 s fuse, splash 10 over 1.6 u, 1 s windup, 8 s reload) in `defs/infantry.ts`. Every soldier has a `pocket` hardpoint on the utility trigger; only the sergeant and you carry anything in it. `SERGEANT_AI` is the rifleman's with a 17 u reach, longer bursts and a `grenade` block (`InfantryAiDef.grenade`).
- **Squads:** he leads the rifles; takes a flanker's place in the rocket team, a rifleman's in the gun squad and the flame squad.
- **When he throws:** `ai/Grenadier` decides; `InfantryController` has a `throw` state. A target in sight that has stayed within 1 u of one place for 2 s, or, out of sight, where any of the squad saw it in the last 4 s (`Squad.lastSighting`). Only 4–9 u away, if the throw gets within 1.2 u of the point (`SimQueries.lobLanding`, the same rules as a real lob, so cover it can't clear rules it out), with no man of his side within 2.4 u of where it lands, and the grenade loaded (`VehicleView.utilityReload`). Not while dashing for cover or past his nerve. He stands, aims at you while he sees you (so it lands where you are when he lets go), holds the trigger through the windup, and returns to what he was doing. Hit or under your gun past his nerve, he gives it up (the sign goes away).
- **You:** G (or E) throws `PLAYER_GRENADE`: no warning, 24 splash over 1.8 u, one every 4 s; tap for the 1.6 s fuse, hold to cook. Key 5 picks the submachine gun.
- **Look:** a peaked cap (dark olive, red band, visor) instead of a helmet, and a submachine gun with its magazine straight down (`soldierBody`); the grenade leaves his hand at its arc's height with no puff (`InfantryView.muzzlePose`, `Renderer.shotFired`). The summary ranks him after the rifleman.
- **Not done:** no throwing animation (he stands with his gun up while winding up). The threat numbers were checked with the fight-score soak, not refit (dev log).
