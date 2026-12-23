# Plan: the soldier pass (P1 onward)

_The work in [`design/soldiers.md`](../design/soldiers.md), step by step: decisions, build order and status. Each step is planned here before it is built. Started 2026-12-17._

| Step | What | Status |
|---|---|---|
| P1.1 | First-person shots from the barrel, along the gun | **Done** 2026-12-17 |
| P1.2 | Floating bodies | **Done** 2026-12-17 |
| P1.3 | From Brendan's screenshots: the rocket tube in view, the rocket out of its mouth, no corpse propped on his arms | **Done** 2026-12-18 |
| P2a | Contact: never run past a tank in sight | **Done** 2026-12-18 (as built, below) |
| P2b | Arrival: out of the gate spread out, into cover | Done 2026-12-18 (as built, below) |
| P2c | Bounding: one team moves while the other fires | Done 2026-12-18 (as built, below) |
| P3 | The sergeant | **Done** 2026-12-18 ([`infantry-sergeant.md`](infantry-sergeant.md), as built there) |
| P11a | Lasting remains: bodies, casings, crate debris and scorch marks stay on the field | **Done** 2026-12-18 (plan below) |
| P11b | Tank wrecks and how tanks die | Decided 2026-12-22 (below); to plan after the soldier models |
| P2d | Roles: rifles, gun team, rockets, flamers as data | Approved 2026-12-18; pushed down by Brendan after P3 and P11 |
| P4 | Hits with height | ADR first |
| P9, then P7 | Soldier models (a free rigged model), guns in code, then ragdolls | Approved 2026-12-18: [`soldier-models.md`](soldier-models.md) |
| P5–P10 | See the brief (P7 and P9 above) | Not started |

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

## P2: fire and movement (approved 2026-12-18)
**What's wrong, from the code** (Brendan's three AI faults: running past, mown down, no teamwork):
1. **Running past.** A team's ground is picked once, 11–16 u from you, and preferably on another side from the other team's (the `flank` penalty is worth a 26 u walk). On the way nobody but the flamer fires (`fireOnMove`), and seeing you only sends a man to a corner that is within a 7 u dash *and* nearer than his spot (`caughtInTheOpen`, `takeCover`). In the open there is none, so he runs on, past your tank, to ground on the far side.
2. **Mown down.** A squad arrives in a 0.7 u knot round its leader (`placeEnemy`), and its first move is a walk to its ground. Nobody takes cover or fires until he gets there.
3. **No teamwork.** The teams take turns only at *choosing* ground (`Squad.covered`). Once it's chosen, every man walks his own way at once, and he may move or hide whenever anyone in the squad is shooting (`mayLeave`), his own team included.

**Four steps,** each on its own branch, played and approved before the next. They go in the order Brendan hit the faults, and each one helps on its own.

```mermaid
stateDiagram-v2
  [*] --> Arriving: out of the gate, spread out
  Arriving --> Bounding: nearest cover toward the team's ground
  Bounding --> Contact: hit, shot at, or a tank in sight in range
  Contact --> Fighting: nearest cover in a dash, else kneel and fire where he is
  Fighting --> Bounding: his team's turn (the other team is firing)
  Bounding --> Fighting: at the next cover, the other team's turn
```

### P2a. Contact: never run past
- **D1. A squad is in contact** once any of its men is hit, is under your gun (`underAim`, as now for ducking), or sees a vehicle of yours within his range. Contact is the squad's (`Squad.contact`), so all its men know at once. It lasts until nobody has seen you for `contact.forget` (5 s to tune).
- **D2. In contact a team fights from where it is.** `TeamGround` picks again straight away, from places within `contact.reach` (6 u to tune) of the team's middle that see you. Cover still counts for a lot; the flank penalty counts for nothing. A team already on ground within reach keeps it. That alone ends running past: the far-side ground stops being a choice.
- **D3. A man on the move when contact starts** goes to the nearest cover within a dash (the existing corner search), or failing that stops and fires from where he stands. Standing still he already kneels (`soldierMotion`), so nothing new to draw.
- **Tests:** a squad walking across open ground with a tank in sight and in range stops and fires within 1 s; one shot from behind while walking away turns and fights within 1.5 s; in contact, every man's spot is within reach plus his leash of where his team was.
- **Soak rule `ran-past`:** from the tick a soldier first sees a vehicle of yours within his range, he may walk at most 10 u before his first shot or reaching cover.
- **As built (2026-12-18), where it differs:**
  - D3 stops a man whenever he first sees you in his range while walking somewhere he chose without seeing you there, not only as contact starts: contact from your turret pointing at a squad 30 u off would otherwise let them plan a walk in and never stop.
  - A team in contact whose ground is more than its reach plus a leash from it looks for near ground every 0.5 s until it finds some (not once per contact), and a man whose team's ground has moved more than a leash since he chose his place chooses again. A squad that arrived in sight picked far-side ground in the tick before contact registered, and its men walked on to places near it, past your tank.
  - The team stays at the distance it is from you (closer only when pressing in, never further than its reach); with the rings pulling it in, contact ground slid 4 u toward you.
  - `ran-past` counts only walking done in sight of you and in range: a man going after you once you have driven off isn't running past.
  - Tests: "shot from behind while walking away" became "under your gun from beyond their range": your gun on them is already contact, before any shot lands.
  - Flanking is gone in contact until P2d brings it back; the old "two teams from different sides" test now checks that nobody gets past your tank.
  - A man who gives up his place for a squadmate in his line of fire, and finds no other by his team's ground, looks near himself; failing that, with you in sight and range, he stays where he is. He used to "go and look for you", which with you in sight meant walking 20 u straight at your tank without a shot.
  - Squadmates push each other apart only so hard (`ELBOW_PUSH`): in a knot, the pushes from three of them outweighed a man's own way, and he was shoved 8 u off his path toward your tank.
  - Left for P2b: a squad arriving in sight still walks up to 10 u in the open to a corner by its team's ground (one soak report in 16 runs).

### P2b. Arrival: spread out, into cover
- **D4. A squad comes out of its gate abreast,** 1.6 u apart, the back rank staggered (`placeEnemy`), each place checked open on the foot grid, instead of a 0.7 u knot. One burst can't take them all.
- **D5. Each man's first move is a bound:** the nearest cover within a dash on the way to his team's ground (`nextBound`), not the whole walk. If you are in sight, P2a's contact applies at once.
- **Tests:** on arrival no two men are within 1.2 u; with a tank in sight, each is in cover or firing within 3 s.
- **As built (2026-12-18), where it differs:**
  - Places are checked by `openGround` (clear of walls, props and tank hulls), not the foot grid: modes have no grid, and giving them one changes `ModeContext` (T-195).
  - The ranks go forward from the gate slot into the arena (3 wide, then 2 in the gaps), not back from it: the slot is 2.5 u from the wall. Each squad keeps to its own lane at the gate, or its outer men stood under the light tank that comes out beside it.
  - D5 as a rule for anyone who sees you in his range, not just a first move (T-194): cover within a dash, run flat out (some men walked 20% slower, and missed 3 s), or a place a step away by his team, or where he stands. In the open, a whole squad walked 6 u sideways to ground chosen the tick before it saw you, without a shot.
  - Changing places because your gun is on him, a man never picks a place still under it, and with nothing a step away looks by his team's ground as before. The rocket team's leader, his flankers beside him, found no step and "moved" to where he stood, again and again: his 1 s windup was cancelled at 1 s every time.
  - The test tank aims off to one side: a man under your gun steps out of its way rather than shoot (the existing `nerve`).
  - Soak fixes: a new place's lane must be clear of where his mates stand, not just where they mean to go (two machine gunners swapping sides blocked each other for 20 s); sliding along a parked tank headed nearly straight at it, he slides toward his goal's side (what was left of his way flipped sides each tick, and held him there 10 s).

### P2c. Bounding: one team moves while the other fires
- **D6. Teams take turns to move, not just to choose ground.** A team leaves cover only while at least one man of the *other* team is in place and firing, or when the other team is all dead. `Squad.mayLeave` becomes per team. A move is one bound of at most a dash to the next cover toward the ground; then it's the other team's turn.
- **D7. The moving team fires on the run** when it sees you (`fireOnMove` for rifles and machine gunners), with wider spread: `InfantryDef.movingSpread` (×2.5 to tune) applied by the sim to a soldier moving faster than a walk. Shots stay where the sim fires them, so nothing changes in render.
- **Question for Brendan:** should your own soldier get the same penalty when he runs and guns? Recommended: yes, one rule for everyone. It makes stopping to aim matter in first person too.
- **Tests:** while one team moves, at least one man of the other is in place firing (or none is left alive); a running soldier's shots spread 2.5 times as wide as a standing one's (fixed seed, measured over many shots).
- **As built (2026-12-18), where it differs:**
  - `mayLeave` stays for ducking back behind a corner (anyone else shooting will do); a new `Squad.mayMove` gates every move from a place (engage, peek, cover): the other team must have someone shooting (engage or peek, seeing you) and nobody on the move, or be all dead; if both teams want to go, the one that went last waits. Hit, under your gun, or his corner lost or burning, he still goes at once.
  - A man out at his corner who sees nothing from it now ducks back and waits for cover instead of moving on (two men set off unguarded that way in the test).
  - "Faster than a walk" is 1.2 u/s, about where the drawn run starts (`InfantryDef.movingSpread`). Your soldier pays the same (the recommended default; Brendan's question left open, so it's one number to change).
  - Rocket soldiers don't fire on the run.
  - Squads cost about twice their old scores in the fight-score soak (rifles 37 against 19, gunners 66 against 25), so their damage per second was refit now rather than in P2d; CI's quick check failed on it.

### P2d. Roles as data
The four personalities (brief §2) as numbers in `SquadAiDef` / `InfantryAiDef`, no new behavior classes:
- **Rifles: flank and swarm.** In contact they press in by bounds (`press` already exists: step 2 u, down to 7.5 u). The flank team goes wide (the flank penalty counts again once the base team is firing).
- **Gun team: digs in.** The gunner's team picks ground with a long view and holds it (`holdTime` long, no press, no bounding once set). Its riflemen are the flank team and do the moving.
- **Rockets: hang back, ambush.** Rings 16–20 u. Hidden until you are in range, and preferably side-on or rear-on to them (`ambush` in `InfantryAiDef`: hold fire while your front faces him and you are beyond half range). After each rocket, move to another corner.
- **Flamers: rush.** The flamer moves only out of your sight or through smoke, at a sprint from cover to cover (`sprint` pace). The rifles cover him. Once he is in range he walks at you flame on, as now.
- **Balance:** refit the squads' `threat` with the fight-score soak (`FIGHT_TRIES=40`) at the end. Squads that fire on the way will cost more, which is the point (brief §2).
- **Tests:** rockets' ground is further out than rifles'; the gunner stays put over 20 s with you in sight; the flamer is never in your sight in the open for more than 1 s until he's in range.

### Cost and risk
- All sim, inside the existing controllers and `Squad` / `TeamGround`. New fields are data in `defs/ai.ts` and `defs/infantry.ts`.
- **Risk: P2a and P2c change how every squad moves,** so the squad soak (`INFANTRY_SEEDS=40`) and rooms soak run after each. The frame budget is watched with three squads (`?mode=sandbox&infantry=3`). Contact re-picks ground at most once per team per contact, not every tick.
- **Not in P2:** suppression (P6.1), morale (P6.2), the sergeant's grenades (P3). Each builds on contact and bounding.


## P11: lasting remains (Brendan, 2026-12-18)
Brendan moved this ahead of P2d: "bodies and remains that stay on the field ... maybe that can also include shell casings and debris from destroying things (crates now, other destructibles later)". He was away, so P11a was built on these decisions, all render-only numbers that are easy to change; P11b waits for him.

### P11a. What stays (built)
- **D1, bodies:** the dead lie where they fell for the rest of the run. Past 40 on the field, the one down longest fades over 0.8 s (`BODIES` in `deaths.ts`, `FallenSoldiers`). A new run, restart or the title clears them. 40 is about four waves of squads; each body is one skinned mesh.
- **D2, casings and crate debris:** never fade on their own; their pools grow (casings: 600 MG, 60 cannon, 160 autocannon; crate pieces: 1200, fifteen crates' worth, the slice arena has 14). When a pool is full the oldest is reused and simply goes. One lying still costs nothing per frame, and the GPU buffers go up only when something moved.
- **D3, scorch marks:** stay; 32 of them, the oldest reused.
- **Not in it:** tread marks still fade (they are tracks, not remains); other destructibles get the same treatment when they come (their debris goes through `CrateChunks` or one like it).

### P11b. Tank wrecks (questions for Brendan)
From the brief (§3 P11): a destroyed tank leaves a burnt hull. Two questions before planning it:
1. **Is a wreck cover?** A sim `Prop` with a body: it blocks shots and movement, and the nav grid routes round it, so a field of wrecks changes the fight. Or a decal: a charred hull drawn on the floor, nothing in the sim.
2. **How tanks die:** the brief agreed in principle on the render-only Rapier 3D world the corpses use: turret blown off and tumbling, hull jolting and settling, chunks bouncing off crates. Build that with the wrecks, or the wrecks first?

**Brendan's answers (2026-12-22):** wrecks are **cover**: a sim `Prop` that blocks shots and movement, with the nav grid routing round it. How tanks die is built **with the wrecks**, in one pass, in the render-only physics world the corpses use (Jolt since ragdoll R1b, ADR-0008). Planned after soldier models M3 and the ragdoll: [`wrecks.md`](wrecks.md).
