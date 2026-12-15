# Plan: wrapping up the walker spike

_Approved by Brendan 2026-12-13. Branch `spike/walker` (88 commits, 2026-12-09 to 2026-12-13; `main` hasn't moved since, so the merge is a fast-forward)._

## Decisions (Brendan's picks)
| # | Decision | Why |
|---|---|---|
| D1 | **Merge everything to `main`, behind a playground switch** (`?arsenal=on`, dev panel): the weapon picker (L), the walker chassis and the deployables beyond mines are reachable only with it on | Nothing is lost or goes stale; the default game stays the slice; ADR-0007 records it |
| D2 | **Slice main gun: the light cannon** (25 damage, 0.9 s reload), replacing the GDD's cannon (50, 1.5 s) | What Brendan has been playing; the M7 balance pass checks the waves against it |
| D3 | **Mines join the slice**: the player tank's rear utility hardpoint carries the mine layer on E / pad X (3 charges, 30 s each) | A GDD change: the slice gets a third trigger |
| D4 | **The walker prototype is finished after the merge**, on its own branch from `main` (`spike/walker-legs`): the mech model (spike step 2) and procedural legs (step 3), then a playtest and a keep-or-drop decision | The spike's question (does a walker feel different?) needs the legs; a fresh branch keeps the merge clean |

## Inventory
| Group | Contents | Lands as |
|---|---|---|
| General fixes | American spelling sweep; Safari stale paint (no CSS filters, opacity fades or blurred shadows on moving overlays); tread decals don't write depth | Slice |
| Sim building blocks | `Hazard` (ADR-0006: `FirePatch`, `Mine`, `Smoke`), splash and blasts, lobbed shots over cover, `Lifetime`, `StaticLocomotion`, `Prop` health and owner, refused presses (`mayFire`, `DeployBlocked`), the new limiters (charge, magazine, spin, semi, release, volley, prime, reactor, stock), the reactor | Slice code, used by slice content where it applies (mines, splash) |
| Slice weapons | Light cannon (main), MG (coax), mine layer (utility) | Slice (D2, D3) |
| Other weapons | Heavy cannon, autocannon, heavy MG, chain gun, missile pod, heavy rocket, swarm launcher, grenade launcher, mortar, gauss gun, railgun, flamethrower, flame projector, laser, plasma caster | Playground |
| Other deployables | EMP, smoke, sentry, barricade | Playground |
| Walker | `LeggedLocomotion`, twin-stick input, `?chassis=walker`, placeholder view | Playground; finished on `spike/walker-legs` (D4) |
| Debug | Weapon picker, sandbox respawn (`?respawn=`), respawning dummies | Picker: playground; respawn and dummies: sandbox debug options as now |

## Steps
| Step | What | Status |
|---|---|---|
| 1 | This plan; ADR-0007 (post-slice content on `main` behind the playground switch) | Done |
| 2 | `?arsenal=on` debug param (dev panel); picker, `?chassis=walker` and non-slice utility picks need it; tests for the gating | Done (the picker is built only with it on; the parser falls back to the tank for the walker, with a warning) |
| 3 | GDD: light cannon (§ weapons, tuning table), utility trigger with mines (controls, HUD pips); architecture and README up to date; `spike-walker.md` closed out | Done (the light cannon loses the one-shot rear kill: flagged in GDD §5 for M7 balance) |
| 4 | All checks; push; green CI; fast-forward `main`; tag `spike/walker` at the tip, delete the branch (local and GitHub) | Done 2026-12-13 (`d86ddc5`) |
| 5 | On `main`: playtest fixes from 2026-12-13 (`plans/playtest-fixes.md`) (`pending.md`): heat bar warms sooner, crate planks, deployable summary stats, pad aim (crosshair, aim line, range), damage stages + brief bar, smooth heat glow | |
| 6 | `spike/walker-legs`: mech model, procedural legs, playtest, keep or drop (D4) | |
| 7 | Back to the slice: ~~sound~~ (moved post-slice, 2026-12-14), M6 readability pass, M7 | |
