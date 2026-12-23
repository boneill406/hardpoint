# Plan: tank and Humvee wrecks, and how they die (P11b)

_Proposed by Claude 2026-12-22; **approved by Brendan 2026-12-23** as written, with the answers below. From his answers in [`soldiers.md`](soldiers.md) P11b: wrecks are **cover**, and how tanks die is built **with them**, in the render-only physics world the corpses use (Jolt Physics since ragdoll R1b, ADR-0008). His brief: "the destruction to the tank when destroyed should be proportional to the weapon that destroyed them"; the turret and other parts come off in some deaths (explosions, for example), not always._

| Step | What | Status |
|---|---|---|
| W1 | Wrecks as cover (sim): a destroyed tank or Humvee leaves a `wreck` prop on its footprint that blocks movement, shots and sight; the nav grids route round it; hits wear it down; at most 12 | Done 2026-12-23 (drawn as a charred box until W2) |
| W2 | The wreck's look: the vehicle's own model, charred (one material), smoking and burning for a while | Done 2026-12-23 (baked into one mesh, its parts' colors in the vertices; sinks when it burns out) |
| W3 | Deaths by weapon: three degrees, picked from the killing hit; turret, hatches, tracks, wheels and chunks in the Jolt world; the hull settles where the sim's wreck is | Proposed |
| W4 | A wreck shot apart: chunks and a scorch, the cover gone | Proposed |

## How hard a vehicle dies (W3)
`deathDegree(hit, vehicle)` (render, pure, tested) scores the killing hit: its damage over the vehicle's full health, plus 0.3 for a weapon that explodes (splash, mines). The vehicle's id seeds the details (which way the turret flies, which hatches blow), so two kills of the same degree differ.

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
- Jolt loads at every start (955 KB gzipped; today only with `?ragdoll=on`), in the background: until it is loaded, a vehicle dies with today's explosion and its wreck just appears.
- A wreck is one mesh (W2: the model baked, its parts' colors in the vertices): 12 wrecks are 12 draw calls and their shadows. Until W3 the turret is baked in too.
- ADR-0008 (Jolt for corpses) covers the engine; W3 extends it to wrecks' deaths, so it needs a note there, not a new ADR.

## Decisions (Brendan, 2026-12-23)
- **D1, how long wrecks stay:** the whole run, at most 12; a 13th takes the oldest away (it burns out and sinks).
- **D2, shot apart:** by any weapon, over several hits (health half the vehicle's, worn as a barricade's is).
- **D3, a turret blown off** (left to Claude): decoration where it lands; tanks drive through it. Only the hull is cover.
- **D4, a Humvee blown apart** (left to Claude): thrown onto its side or roof.

**Not in this plan:** tanks pushing corpses aside in the render world (R2, or with question 3); crews climbing out of wrecks (an expedition idea); wrecks placed by the map generator (the props pass).
