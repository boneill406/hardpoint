# Where Hardpoint could go: a brainstorm

_Draft by Claude, 2026-12-16, at Brendan's request. Nothing here is decided or scheduled; it all sits beyond the slice. It starts from what exists today, [`vision.md`](../vision.md), the [backlog](../milestones.md#post-slice-backlog-unordered-not-committed) and [`weapons.md`](weapons.md). Ideas not raised before are marked **new**._

**Brendan's answers to sections 1–6 (2026-12-16), and what follows from them, are in [`expedition.md`](expedition.md).** Sections 7 on are waiting for him.

**How to read it:** section 1 is the choice everything else hangs on. After that, each topic has its options, what each gains and costs, and my pick. Size is relative: **S** is mostly data, **M** is one new system, **L** is several systems or a lot of content.

## The short version

1. **Pick the end game first: I'd go for a run-based "expedition"** (Robokill's rooms, a build that grows during the run, a boss at the end). It uses the rooms mode, the weapons and the vehicles you already have.
2. **The biggest missing piece is choice during a run.** 22 weapons exist, but a run never offers you one. "Pick 1 of 3" after each fight would change the game more than any new unit.
3. **The cheapest big win is sound.** The game is silent.
4. **Enemies need different jobs, not more hit points.** Artillery, a shield carrier and infantry would each break a habit that works today.
5. **The art direction is worth deciding soon,** because every new model adds to what would have to be redone.
6. **Performance isn't a problem today.** It only becomes one with much bigger floors, wrecks and crowds.

Five questions for you are at the [end](#15-what-i-need-from-you).

## 1. The end game: what is Hardpoint when it's finished?

| Option | What playing it is like | Gains | Costs |
|---|---|---|---|
| **A. Expedition (roguelite)** | 20–30 minute runs through a few generated floors. Your machine grows as you go; you lose it when you die, and unlock new starting options | Replayable without much hand-made content. Uses everything built | Needs balance across many combinations. Losing a build can sting |
| **B. Arcade survival** | Today's waves, endless, with scores. 5–10 minutes | Small and finishable. A clear "one more go" | Little room for building a machine (pillar 4). Can feel thin |
| **C. Campaign** | Hand-made missions with objectives and a persistent garage, like Robokill or Armored Core | Best pacing, strongest sense of a journey | By far the most content to make, for a solo project |
| **D. Tactics puzzle** | Tiny hand-made arenas, one or two shots to kill, like Wii Play Tanks | Purest form of "position is power". Very readable | Throws away most of the weapons and all the building |
| **E. Co-op arena** | Two to four friends against waves | The most fun per minute with friends | Networking is hard, and it's empty when alone |

**My pick: A, with B as a side mode.** It is the closest fit to all four pillars, and the rooms mode is its skeleton. C could grow out of it later, by replacing generated floors with designed ones. The risk with A is balance, so start with few upgrades that matter.

## 2. The shape of a run

Runs last about 2 minutes, which is now the target (it was 3–5 until 2026-12-16).

| Topic | Options | Trade-off | Pick |
|---|---|---|---|
| **Length** | 5, 12 or 25 minutes | Longer runs give a build time to pay off, but losing hurts more and playtests get slower | Start at about 12 (two floors), then stretch |
| **Path** | One line of rooms · free exploration · a branching map like Slay the Spire | A line is easy to pace. Exploration rewards curiosity but makes you drive back through empty rooms. A branching map makes every step a decision, but feels less like a place | Free exploration within a floor, a choice of floor between them |
| **Health between fights** | Repair a share (today) · repair pickups · pay for repair · none | A fixed share is fair and dull. Paying makes damage taken cost you an upgrade, which gives careful play a value | Pay for repair out of the same currency as upgrades |
| **Dying** | Start over · lose the build but keep unlocks · one revive | See section 4 | Keep unlocks |
| **Backtracking (new)** | Drive back · cleared rooms link by a lift · the floor is laid out so you never need to | Driving back is the dullest part of room games | Layout first, with loops (the generator already makes some) |

## 3. Modes

All of these share vehicles, weapons and AI. Only the rules and the spawning differ.

| Mode | What it adds | Why it might not work | Size |
|---|---|---|---|
| **Room clearing** (built, first version) | Exploration, a reason to move on | With today's enemies, every room plays alike | M to make good |
| **Endless waves** | High scores, a test bed for balance | Ends up favoring one safe spot | S |
| **Hold the point (new)** | You must stand somewhere dangerous, which forces use of armor facing and deployables | A single best spot per map | S |
| **Convoy (new)** | Escort a slow truck: it moves the fight through the map | Escort missions annoy people if the truck is stupid or fragile | M |
| **Hunt (new)** | One enemy ace with your own weapons in a map of cover: a duel | Needs the best AI in the game | M |
| **Breakthrough (new)** | Reach the far side; you don't have to kill anything | Rewards ignoring the fight unless something blocks the way | S |
| **Daily floor (new)** | Everyone gets the same seed each day. The simulation already replays from a seed | Only fun with others to compare to, so it needs scores online or shared by hand | S, plus a place for scores |
| **Boss rush** | Spectacle, a clear goal | Needs several bosses first | L |

**My pick:** treat hold, hunt and breakthrough as **kinds of room** inside the expedition, not separate modes. That fixes "every room plays alike" and costs less than a menu full of modes.

## 4. Growing your machine

### During a run
| Option | Gains | Costs |
|---|---|---|
| **Pick 1 of 3 cards** after a fight (already decided in `weapons.md`) | Fast, clear, proven. Can be built with existing weapons | Luck can decide a run; fix with a reroll or a "keep what you have" bonus |
| **Loot on the floor** | The Robokill feeling. You see it, you drive to it | Sorting through junk. Needs an inventory |
| **A shop room** | Planning and saving | Slower. Needs a currency |
| **Take parts from what you kill (new)** | Kill the heavy, take its cannon. Ties the enemies to your build, and makes *which* enemy you kill first matter | Limits weapons to what enemies carry. Needs enemies with interesting weapons |

**My pick:** cards first (they prove the loop for the least work), then add **salvage** as the special reward for elites and bosses.

### Between runs
| Option | Gains | Costs |
|---|---|---|
| **Nothing carries over** | Every win is pure skill | Less pull to come back |
| **Unlock options, not power**: new chassis, starting weapons, cards in the pool | Variety grows, the game doesn't get easier | Needs a long enough list to unlock |
| **Permanent upgrades** | Everyone gets there in the end | You can't tell skill from grind, and balance has to cover both |

**My pick:** options, not power.

### How deep customization goes
| Level | What you change | Trade-off |
|---|---|---|
| 1. **Loadout** (built, in the playground) | A weapon per hardpoint, by size | Simple. Little identity beyond the guns |
| 2. **Parts** | Chassis, engine, turret, armor, weapons; each with a weight | Real builds: a slow fortress or a fast glass cannon. Needs a budget and good numbers in the menu. The backlog's `resolveBuild` was designed for this |
| 3. **Armor by face (new)** | Move plates between front, sides and rear | The purest use of "position is power": you choose where you're weak. Needs armor you can see on the model |
| 4. **Block by block**, like Crossout | Everything | A different game, and an art and balance burden |

**My pick:** 2, with 3 as its star feature. Skip 4.

**What limits a build?** Hardpoint sizes exist. A **mass budget** (heavier means slower) is the most natural next limit, because you feel it while driving. A **power budget** suits energy weapons. Both at once is a lot to explain, so start with mass.

## 5. Places

| Topic | Options | Trade-off | Pick |
|---|---|---|---|
| **How floors are made** | All generated (today) · all hand-made · **hand-made rooms, joined at random** | Generated is endless but samey. Hand-made plays best but runs out. The mix gets most of both | The mix: 15–20 rooms as data, mirrored and shuffled |
| **Room shapes** | One size (today) · mixed sizes · corridors and L-shapes | Mixed sizes make a long-range weapon great in one room and useless in the next, which is what makes a loadout a choice | Mixed, starting with "small" and "double" |
| **Height** | Flat · cosmetic height · real ramps and bridges | Real height breaks the flat simulation (ADR-0005), aiming and the camera | Cosmetic only |
| **Cover** | Crates and pillars · walls that wear down · low walls you shoot over but can't drive over **(new)** | Wearing down keeps fights moving. Low walls split driving cover from shooting cover, at the price of one more thing to read | Low walls, then crate health |
| **Hazards** | Fuel barrels · mud or ice · moving walls · gun turrets · mines already laid | Barrels are the best value: they punish anyone, are easy to read, and reuse the blast code | Barrels, then turrets guarding doors (the sentry exists) |
| **Themes** | Warehouse · desert outpost · snow base · city ruins | Cheap with a color set and a few props. Each also needs one rule of its own, or it's only paint | One theme per floor, each with its own hazard |

**Room kinds for the expedition (new):** fight · ambush (doors shut late) · hold · elite with salvage · repair or shop · armory · boss.

## 6. Enemies

Today: a scout that circles, a light tank that hides and flanks, and a heavy that pins you. They cover "fast", "normal" and "tough". What's missing is enemies that **change what you must do**.

| Unit | Its job | Your answer | Watch out for | Size |
|---|---|---|---|---|
| **Mortar truck (new)** | Shells your cover from across the room, with a marked landing spot | Move, or kill it first | Dull if it hides too well | S–M (the mortar exists) |
| **Shield carrier (new)** | A frontal shield covers those behind it | Flank, lob over, or EMP | Stalemates when two face you in a corridor | M |
| **Infantry and technicals** | Crowds that die to machine guns; some carry rockets | Switch weapon | Many small units cost speed and clutter the view | M–L |
| **Minelayer (new)** | Closes off ground as it flees | Chase it early or lose the room | Annoying if mines are hard to see | S |
| **Repair vehicle (new)** | Heals the others from behind | Forces you to push forward | Must be visible and slow | M |
| **Engineer (new)** | Puts up sentries and barricades | Interrupt it | Can drag fights out | S–M |
| **Sniper tank** | A long charge with a visible line, then a huge hit | Break sight before it fires | Cheap deaths if the line is faint | S (the railgun exists) |
| **Suicide drone (new)** | Rushes you and explodes | Shoot it, or use it on its friends | Cheap if it comes from off screen | S |
| **Elite versions** | A normal unit with one twist: double guns, burning tracks | Same as before, sharper | Lazy if the twist is only health | S |

**My pick, in order:** mortar truck, shield carrier, infantry. Each beats one thing that works too well now: sitting in cover, shooting the front, and one gun for everything.

**Bosses.** (a) *A giant tank with parts you shoot off*, so it's a puzzle about faces. (b) *An enemy walker*, which uses the Mantis work and shows off your future chassis. (c) *An armored train or fortress* that is the room. I'd start with (b): most of it exists.

**A second faction.** Aliens could ignore the rules you learned: hover (no tracks, can strafe), shields that recharge in place of armor faces, plasma. It's the strongest refresh available and the most work. Do it only after the insurgents are fun, as the vision says.

**Smarter groups (new).** Cheaper than new units: give a wave a *plan*, such as "heavy pins, scouts circle, the mortar shells", with roles handed out when it spawns. Trade-off: good teamwork is hard to notice and easy to mistake for unfairness, so show it, for example with a brief marker on whoever is in charge.

## 7. Weapons

There are enough families. The work is in making each worth choosing.

| Topic | Options | Trade-off | Pick |
|---|---|---|---|
| **Plasma is best at everything** (your playtest) | Less damage · ignore faces only partly · drain the reactor faster · make heavies resist it | Plasma that respects faces loses its identity. A faster drain keeps it but limits it | Drain faster first; then let it ignore half the face bonus |
| **Ammo** | None (today) · for heavy weapons only · for all | Ammo makes the big gun a decision, but running dry is no fun | Heavy weapons only, refilled per room, and only in the expedition |
| **Mods that change behavior** | 1–2 per weapon (`weapons.md`) | Each needs testing with everything else | Start with six (below) |
| **Damage types (new)** | None · kinetic, heat and energy against armor, crew and shields | Deepens choices but hides rules in tables, against "readable" | No types. Let *behavior* differ: over, through, around |
| **Combos (new)** | Oil and fire · EMP then heavy hit · smoke and mines | Finding one feels brilliant. Some will break the game | Yes, a few, on purpose |
| **Melee (new)** | Ramming damage · a dozer blade · a walker stomp | Fits "heavy". The hull collisions and their impact strength exist already | Ramming by weight, then a blade as a part |

**First six mods:** explosive cannon shell · cannon shell that passes through crates · incendiary machine gun · mortar that drops three · mines that stick to tanks · sentry that carries your secondary weapon.

**New weapons worth their place:** a **shotgun cannon** (rewards getting behind someone), a **tow cable or harpoon** (drag a tank round to show its rear, the most on-theme idea here), and a **shield projector** for the utility slot. All three are **new**, and the harpoon is the one I'd prototype first.

## 8. Your vehicles

| Chassis | How it plays | State | Trade-off |
|---|---|---|---|
| **Medium tank** | The reference | Done | — |
| **Walker** | Strafes; aims and moves apart | Playable in the playground | Strafing makes flanking easy, so it needs thinner armor or slower turning |
| **Light tank, heavy, scout** | Already drivable in the sandbox | Need balance as player vehicles | You'd share shapes with enemies. Your colors do tell you apart |
| **Hover (new)** | Slides, fast, light | New handling | Drifting on a mouse-aim game may feel loose |
| **Artillery carrier (new)** | Must stop to fire, hits anywhere | Data plus the mortar | Slow to play alone. Better in co-op |

**My pick:** the walker as the first unlock, since it is already the most different. Give each chassis **one signature ability** (walker stomp, scout boost, heavy "dig in" for extra front armor). That makes a chassis a character, for one button.

**Feel ideas, all S:** a short boost on a cooldown (helps escape, but weakens "position is power" if it's too good) · a handbrake turn · hull-down (extra front armor when still) · the horn.

## 9. Difficulty

A handful of wins from about 15 runs, and an AI pilot wins 6 of 40 floors in the rooms mode, nearly always losing to wave 5's enemies.

| Option | Gains | Costs |
|---|---|---|
| **Ease wave 5's two-heavy lineup** | Fixes the known spike | Only that |
| **Named levels** (easy, normal, hard) as enemy data: aim, lead, warning time | Standard and clear. Aim lock during the warning is the knob you already chose | Each level needs testing |
| **Adapts as you play (new)** | Nobody gets stuck | People notice, and feel cheated when they do well |
| **Raise it yourself (new)**: winning unlocks optional handicaps, as in Hades | Keeps winners playing. Cheap content | Needs a base difficulty that's right |

**My pick:** ease the lineup now, add three levels, then handicaps once there's a run worth repeating.

## 10. Art style

Today: clean primitives in two palettes, soft shadows, bloom on hot things.

| Direction | Looks like | Gains | Costs |
|---|---|---|---|
| **A. Polished toy diorama (new)** | Bevels, crisp colors, slight tilt-shift | Suits the camera and the Wii Tanks roots. Primitives look *chosen*. One person can keep it consistent | Less grim. Moves away from "military sci-fi" |
| **B. Stylized military sci-fi** (the vision) | Chunky modeled tanks, painted wear, decals | The fantasy you described. Walkers look great | Needs Blender models or bought assets, and one hand to unify them |
| **C. Low-poly, flat-shaded** | Sharp facets, strong light | Fast to make, runs anywhere | Common. Can look generic |
| **D. Comic outlines** | Ink edges, flat tones | Very readable, distinct | Outlines cost performance and clutter small parts. Explosions need a new look |
| **E. Hologram war-room (new)** | Glowing wireframe terrain, solid tanks | Striking. Hides simple levels. Suits generated floors | Wears out. Fights with bright effects |

**My pick:** B in shape, with A's discipline: few colors, beveled edges, no noise. In practice that means bevels on the hulls, one decal sheet (numbers, stripes, scratches), and a floor texture. The plain floor is the weakest thing on screen.

**How to make the models**
| Way | Trade-off |
|---|---|
| Keep building in code | No tools needed and I can do all of it, but curves and detail are slow going |
| **Blender to glTF** | The right long-term path, and `TankModel` was designed for the swap. You'd learn Blender, or direct and review |
| Buy a pack | Fast, but the parts must match your hardpoints, and they seldom do |
| AI-generated models | Fast to try. Messy geometry, and style drifts between models |

**Small things with a large effect (S–M):** wrecks that stay (also cover, so a rule change) · dirt kicked up by tracks · craters and scorched walls · gates that open · lights on tanks at night · a kill camera for the last enemy · damage you can see, such as a missing skirt.

## 11. Sound (nothing yet)

| Option | Trade-off |
|---|---|
| **Free packs** (Sonniss, Kenney, Freesound) | Good quality, an evening of sorting. Check each license |
| **Made in code** | No files, varies by itself, fine for beeps and servos. Weak for explosions |
| **Recorded or bought** | Distinctive. Costs time or money |

**My pick:** free packs for guns and explosions, code for the interface. Build order: your guns, impacts by surface, explosions, engine pitch tied to speed, then the enemy fire warning. The last one matters most for play: **hearing** a shot coming from off screen is fairer than an arrow.
**Music:** one track in layers that adds drums when the doors lock. It's cheaper than several tracks and follows the action.

## 12. Performance and quality

Measured today in headless Chrome: 60 fps in both modes, about 6 ms of work per frame, of which the simulation is under 1 ms. Drawing is nearly all of the cost, and the count of separate things drawn (about 250 in a fight) is what to watch.

| If you want… | The limit you'd hit | What to do |
|---|---|---|
| 12+ rooms a floor | Walls, gates and crates drawn one by one | Draw identical ones together; skip rooms out of view |
| 20+ enemies | About 14 drawn pieces a tank, then again for shadows | Share meshes between tanks of a kind; simpler far shadows |
| Wrecks and lasting damage | The count grows all run | A cap, oldest fading first |
| Full Retina sharpness back | Pixels, not work | A quality menu: low, medium, high. Let it lower resolution by itself under 55 fps |
| A faster first load | 10 MB of code (2.8 MB sent) | Import only the parts of Babylon in use |

**Not worth it now:** WebGPU (Babylon supports it, but drawing isn't limited by the API here) and moving the simulation to a worker (it takes under 1 ms).
**Quality of play:** settings, key rebinding and save data belong before any public release. A color-blind palette for enemy and warning colors is an S.

## 13. Playing together

| Option | Gains | Costs |
|---|---|---|
| **Same screen** | No networking. The simulation already takes a command per player | One camera must hold two tanks, so rooms must fit a screen. Needs a controller |
| **Two computers on a network** | Full screen each | Needs a small server and work to keep both in step. The fixed-step simulation helps |
| **Online** | Friends anywhere | Hosting, lag, cheating. A project of its own |
| **Ghosts (new)** | Race or watch a friend's run from its recorded commands. Almost free, as runs replay from a seed | Not really together. Breaks when the game's numbers change |

**My pick:** same screen first, and ghosts as a treat. Aim for "works for two" in every room you design now, since fitting it in later is harder.

## 14. A suggested order

Each step is playable on its own, and each answers a question before the next one costs anything.

| Step | Build | Question it answers |
|---|---|---|
| 1 | Sign off the slice: ease wave 5, last fixes | Is the core fun? |
| 2 | Sound, first pass | — (it lifts everything after it) |
| 3 | Pick 1 of 3 between rooms: swaps and tiers of existing weapons | Does building a machine make you want another run? |
| 4 | Mortar truck and shield carrier; room kinds (hold, ambush, elite) | Do rooms now play differently? |
| 5 | Fifteen hand-made rooms, mixed sizes | Is the mix better than pure generation? |
| 6 | Walker boss; salvage its weapon | Is there a finish worth reaching? |
| 7 | Art direction test: one tank and one room, done properly | Is this the look, before making more? |
| 8 | Parts, mass and armor by face; unlocks and save data | Is the garage as fun as the fight? |
| 9 | Second floor theme, then a second chassis, then co-op | — |

**Where I'd stop and reconsider:** after step 3. If choosing upgrades doesn't make you start another run, the expedition is the wrong end game, and arcade survival (B) is a good game that is nearly done.

**What I'd leave out:** block-by-block building, damage-type tables, real height, online play, and more weapon families. Each is a big cost against a pillar or for little return.

## 15. What I need from you

1. **End game:** expedition, arcade, campaign, or something else? (section 1)
2. **Run length** you'd actually sit down for: 5, 12 or 25 minutes? (section 2)
3. **How deep should customization go:** loadout, parts, or parts with armor by face? (section 4)
4. **Art direction:** which of the five, and do you want to learn Blender? (section 10)
5. **What did I miss,** and which one idea here excites you most?
