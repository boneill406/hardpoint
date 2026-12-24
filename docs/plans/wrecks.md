# Plan: tank and Humvee wrecks, and how they die (P11b)

_Proposed by Claude 2026-12-22; **approved by Brendan 2026-12-23** as written, with the answers below. From his answers in [`soldiers.md`](soldiers.md) P11b: wrecks are **cover**, and how tanks die is built **with them**, in the render-only physics world the corpses use (Jolt Physics since ragdoll R1b, ADR-0008). His brief: "the destruction to the tank when destroyed should be proportional to the weapon that destroyed them"; the turret and other parts come off in some deaths (explosions, for example), not always._

| Step | What | Status |
|---|---|---|
| W1 | Wrecks as cover (sim): a destroyed tank or Humvee leaves a `wreck` prop on its footprint that blocks movement, shots and sight; the nav grids route round it; hits wear it down; at most 12 | Done 2026-12-23 (drawn as a charred box until W2) |
| W2 | The wreck's look: the vehicle's own model, charred (one material), smoking and burning for a while | Done 2026-12-23 (baked into one mesh, its parts' colors in the vertices; sinks when it burns out) |
| W3a | Deaths by weapon, as the wreck lies: three degrees, picked from the killing hit; dents, buckled plates and patchy burns; turret askew, off its ring or thrown beside the hull; tracks slipped or thrown (road wheels bare; the track by them if it died in place, laid out behind as far as it rolled on if moving); debris; a Humvee on its side or roof; explosions and fires sized by degree | Done 2026-12-23 (baked at death into the wreck's one mesh; no motion yet) |
| W3b | The same deaths in motion, in the Jolt world: the turret thrown tumbling, the hull jolting and settling, chunks bouncing off crates and walls, ending where W3a lays them | Done 2026-12-23 (the wreck's mesh skinned: the hull hops, each thrown part a box in Jolt thrown to come down where W3a lays it, resting where Jolt puts it; links stay on the floor; Jolt loads at every start, ADR-0009) |
| W4 | A wreck shot apart: chunks and a scorch, the cover gone | Done 2026-12-23 (a small bang, a scorch, and 48 pieces of charred metal: bent plates, plates, lumps and bits, lying for good; nothing of the wreck is left standing) |
| W5 | Playtest fixes (Brendan, 2026-12-23): a Humvee rolls over only sometimes, likelier the harder it was hit ("every time you destroy a humvee it ends up on its side"); a turret left on swings from where it pointed to where the wreck's lies instead of snapping there ("the turret jerks to a new position on the wreckage") | Done 2026-12-23 |

## How hard a vehicle dies (W3)
_Brendan on W2 (2026-12-23): "it just looks like the normal tank, but black. doesn't look mangled at all"; then, on the first W3a pictures, "lots of rectangles in the wreckage. what about the treads coming off". So W3 was split: W3a lays every wreck out as its death left it (and a knocked-out one is mangled too, if least), W3b adds the motion._

`deathDegree(death, health)` (render, pure, tested) scores the killing hit (`WreckOf.death`, kept by the sim at full force: the round that finishes a tank on 1 health still counts as what it was): its damage over the vehicle's full health, plus 0.3 for a weapon that explodes (splash, mines). The vehicle's id seeds the details (which way the turret flies, which hatches blow), so two kills of the same degree differ.

| Degree | Score | Typical killers | What happens |
|---|---|---|---|
| Knocked out | under 0.15 | machine guns, rifles, chain gun, the laser, fire, swarm rockets | It stops dead. A small burst inside, hatches pop open and smoke, a small fire that burns a while. The turret stays, a little off where it pointed. Humvee: stops, smoke from under the hood |
| Brewed up | 0.15 to 0.5 | light cannon, autocannon, gauss gun, missile pods, grenades | A fireball out of the hatches. The turret jumps and lands askew on the hull (off its ring 1 time in 5); a track may come off; a few chunks (skirts, tools, hatch lids). Burns longer. Humvee: doors and hood blown open, wheels splayed, burning |
| Blown apart | 0.5 and over | heavy cannon, railgun, heavy rocket, mortar, plasma caster, mines, soldiers' rockets | The full explosion: the turret thrown off tumbling, landing up to about 3 u away; the hull jolts up and settles; both tracks off; many chunks bouncing off crates and walls. Humvee: thrown onto its side or roof |

For example: a machine gun round on a light tank scores 2/60 = 0.03 (knocked out); the light cannon on a light tank 25/60 = 0.42 (brewed up), on the heavy 25/120 = 0.21 (brewed up); the heavy cannon on a light tank 0.92 (blown apart); the light cannon on a Humvee 25/30 = 0.83 (blown apart).

## Wrecks as cover (W1, sim)
- When a tank or Humvee is destroyed, the sim adds a `Prop` of kind `wreck` in the same tick, on the hull's footprint and heading, recording which vehicle it was (so it is drawn as that one). Sentries, soldiers and the walker (playground) leave none.
- It blocks movement, shots and sight like a crate, and is crate height, so lobs fly over it. The nav grids already rebuild when props come and go; soldiers and AI tanks take cover behind wrecks with no code of their own.
- Its health is half the vehicle's (light tank 30, player's 50, heavy 60, Humvee 15), worn by every hit as a barricade's is (no armor faces). At 0 it is shot apart (W4) and removed.
- At most 12 at once: a 13th takes the oldest away (it burns out and sinks).
- Gates: a wreck in a gate's spots blocks the gate as a barricade does, and one blocking a gate burns out after 10 s, so no gate is shut for good.
- A soldier caught where a wreck appears is pushed out by the physics, as by a barricade. In the sandbox your own wreck stays and you come back at the start.
- `?wrecks=off` (dev panel) to compare: vehicles vanish as they do today.

## Tests
- **Sim:** a destroyed tank leaves a wreck on its footprint (size, heading); the wreck stops a shot and a tank; paths go round it; hits wear it down and at 0 it is gone; past 12 the oldest goes; a gate a wreck blocks spawns elsewhere, and a wreck in the only free gate burns out; the same seed gives the same wrecks; the soak runs pass with wrecks (stuck, overlap, ran-past).
- **Render:** `deathDegree` puts each weapon against each vehicle in its degree; each degree's pieces come to rest on the floor or a wreck, inside nothing; the settled hull lines up with the sim's wreck within 1 cm.

## Cost
- W3b: Jolt loads at every start (955 KB gzipped; until W3b only with `?ragdoll=on`; ADR-0009), in the background: until it is loaded, a vehicle dies as in W3a.
- W3a: a wreck bakes in 10–30 ms when its vehicle dies (4–11k vertices, its plates split to 0.2 u so they can dent), once.
- A wreck is one mesh (W2: the model baked, its parts' colors in the vertices): 12 wrecks are 12 draw calls and their shadows. A thrown turret, tracks and debris are baked into it too (W3a).
- ADR-0008 (Jolt for corpses) covers the engine; W3 extends it to wrecks' deaths, so it needs a note there, not a new ADR.

## Decisions (Brendan, 2026-12-23)
- **D1, how long wrecks stay:** the whole run, at most 12; a 13th takes the oldest away (it burns out and sinks).
- **D2, shot apart:** by any weapon, over several hits (health half the vehicle's, worn as a barricade's is).
- **D3, a turret blown off** (left to Claude): decoration where it lands; tanks drive through it. Only the hull is cover.
- **D4, a Humvee blown apart** (left to Claude): thrown onto its side or roof.

**Not in this plan:** tanks pushing corpses aside in the render world (R2, or with question 3); crews climbing out of wrecks (an expedition idea); wrecks placed by the map generator (the props pass).
