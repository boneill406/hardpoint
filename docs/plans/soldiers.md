# Plan: the soldier pass (P1 onward)

_The work in [`design/soldiers.md`](../design/soldiers.md), step by step: decisions, build order and status. Each step is planned here before it is built. Started 2026-12-17._

| Step | What | Status |
|---|---|---|
| P1.1 | First-person shots from the barrel, along the gun | **Done** 2026-12-17 |
| P1.2 | Floating bodies | **Done** 2026-12-17 |
| P2 | AI: fire and movement, contact, arrival, roles | Planned below, waiting on approval |
| P3 | The sergeant | Approved: [`infantry-sergeant.md`](infantry-sergeant.md) |
| P4 | Hits with height | ADR first |
| P5–P11 | See the brief | Not started |

## P1.1: shots from the barrel (done)
**What was wrong:** the sim fired every soldier's shots from his middle (`muzzles: [{ right: 0 }]`, a 0.42 u barrel), while his gun is drawn at his right shoulder and longer. In first person your eyes are on that middle, so shots, flame and the aim line came out below the crosshair at the bottom of the screen while the gun sat off to the right, pointing past it. The player's rocket was also drawn 0.2 u below its tube, at the rifleman's height.

**Decisions**
- **D1. One table says where each gun is held, and both sides read it:** `HOLDS` in `defs/infantry.ts` (right of his middle, reach to the muzzle's tip, height). The sim fires from there (`carried(kit)`: barrel length and muzzle offset); `soldierBody` draws the gun there. A test checks every kit's drawn tip against it. Chosen over drawing the gun on his centerline: a gun held at the shoulder is how people hold one, it doesn't hide the crosshair in first person, and P4 (hits with height) needs the sim to know where shots really start (T-191).
- **D2. A soldier's gun turns in to meet his aim**, as the walker's arms do: his hardpoint has `convergeFrom` (0.8 u). `WeaponMount.swingToward` now turns the line of a weapon's *muzzles* onto the aim point (their average offset, so the walker's twin and triple guns are unchanged). The figure's arms turn with the swing.
- **D3. In first person the gun points where its shots will fly:** the held gun yaws with the swing and tips toward the flight height at the aim distance (`pitchToward`, eased by `stepPitch`); its muzzle pose follows, so tracers, flashes, flame and the aim line start at the tip you see.
- **D4. In chase and first person with only straight-firing guns, the aim point is what's under the crosshair** (the first hit along the look, up to the crosshair's 26 u), not a fixed 12 u. Guns held to one side meet on what you aim at; the walker's arms too. Never nearer than twice the turret's `minAimDistance`, so the turret always follows the look.
- **D5. A shoulder rocket's exhaust comes out of the back of its tube** (`MuzzlePose.backblast`), not at the muzzle: fired in first person it whited out the screen. The first-person tube sits lower (`HELD_LIFT` −0.17), in the corner of the view.

## P1.2: floating bodies (done)
**What was wrong** (found by playing every fall headless and measuring where each body comes to rest): every body did rest with its lowest point on the floor, but in many falls the lowest point was a hand, so the body floated on one arm (Brendan's 7:57 PM screenshot). Two causes:
1. **Mirrored falls.** Half the falls are mirror images of a hand-made one, with left and right joint angles swapped. That assumes his arms are mirror images, and they aren't: each holds the gun its own way (right hand at the grip, left reaching across to the fore-grip). So the mirrored left arm put its hand under him: 1,688 of 7,680 sampled falls rested 10–18 cm up on it.
2. **The dropped gun counted as floor.** When he dies his gun is hidden and thrown down, but `LooseBody` still measured the floor with it, so limbs could swing as low as a gun pointing down.

**Decisions**
- **D6. A dead man's arms never hold him up** (`layOut.limpArms`): an arm reaching below the rest of him is turned at the shoulder until it lies on the same floor. Lying on his side he still lies on his shoulder, which no turn lifts. A coarse search over shoulder turns, then the existing fine one (`rest`); a step-by-step search stalled on the rocket grip's bent arm. Kneeling falls are better for it too: their knees now touch the floor instead of hanging on a hand (T-190).
- **D7. The gun is left out of the floor** in `LooseBody`.
- **Tests:** every cause, both grips, standing, walking and face down, front and back, seeds 0–11 (6–11 are the mirrored ones): he rests within 2 cm of the floor, on something other than a forearm or hand.
