# CLAUDE.md — Hardpoint

Browser-based 3D arcade tank combat game (working title **Hardpoint**). Inspirations: Wii Play Tanks, Robokill, Halo's Mantis. Current goal: the **vertical slice**, wave survival in one arena.

Solo hobby project by Brendan (software engineer). He wants Claude to do most of the implementation **with clear explanations of what was built and why**, so he understands the codebase. He learns from a mix of reading and doing; diagrams help.

## Documentation (source of truth)
- `docs/vision.md`: pillars and scope guardrails
- `docs/gdd.md`: slice design, tuning values, acceptance criteria
- `docs/architecture.md`: layers, classes, folder layout, frame flow
- `docs/milestones.md`: milestones and task IDs
- `docs/adr/`: architecture decisions (ADR-0001 to 0011)
- `docs/lessons-learned.md`: why the prototype failed (don't repeat it)
- `docs/dev-log.md`: per-task log of what was built, issues and resolutions; open follow-ups; known environment issues
- `docs/tradeoffs.md`: register of every deliberate trade-off (`T-nn`), with what was given up and when to revisit
- `docs/plans/`: approved plan per milestone (decisions, build order, task status). Read the current one before starting a task
- `docs/design/`: design drafts beyond the slice (`weapons.md`: weapon families, upgrades, weapon HUD; `weapon-balance.md`: every weapon measured, and the rebalance with its numbers before and after; `expansion.md`: brainstorm of where the game could go; `expedition.md`: what Brendan has decided from it, with proposals; `props.md`: props and hazards to pick from; `side-view.md`: the side-view war mode, to prototype; `enemy-variety.md`: enemy weapons by wave and fog of war, proposed; `soldiers.md`: the brief for the next soldier pass: bugs, AI, sergeant, hits with height, weapons, behaviors, deaths, gore, models, gamepad, wrecks)
- `docs/pending.md`: playtests, decisions and downloads parked while Brendan is away from testing; ask him about them

@docs/architecture.md

Read `gdd.md` and the relevant milestone before starting a task. When a decision changes, update the docs in the same change. Never edit an accepted ADR's decision; write a new ADR that supersedes it.

## Stack
TypeScript (strict) · Vite · Babylon.js (rendering, VFX, audio) · Rapier 2D (physics, simulation only; ADR-0005) · Jolt Physics (render layer only: corpses with `?ragdoll=on`, and wrecks' thrown parts; ADR-0008, ADR-0009) · Vitest · ESLint + Prettier · npm · GitHub Actions.

## Commands
_(Update this list if they change; README.md has the same table.)_
- `npm run dev`: dev server; `npm run preview`: serve the production build
- Co-op on two Macs (ADR-0010): `npm run dev -- --host`, then both open its Network address and choose Multiplayer (or `?coop=on`)
- Hosted (ADR-0012): `npm run relay:dev` builds and runs the hosted game and relay locally (`wrangler dev`, no account); `npm run deploy` builds and publishes it to Cloudflare (after `npx wrangler login` once); `npm run deploy:ci` (lint, tests, then deploy) is what Cloudflare runs on each push to `main` once connected (ADR-0013), so a merge changes the live game; co-op there: main menu → Multiplayer → Host, Copy link
- `npm run build`: production build
- `npm test`: Vitest (single run); `npm run test:watch` re-runs on save
- `npm run soak`: whole runs of the slice played by AI pilots with no graphics, checked every tick (160 runs, and 20 on the wave maps, ~4 min; `SOAK_SEEDS=`, `SOAK_FROM=`, `MAP_SOAK=all`); a few of them also run in `npm test`
- `npm run soak:arsenal`: the same with every weapon on every vehicle that can carry it (288 runs, ~5 min; `ARSENAL_SEEDS=`)
- `npm run lint` / `npm run typecheck` / `npm run format` (`format:check` in CI; Prettier skips `*.md`)

## Hard architecture rules
1. **`src/sim/` is pure TypeScript.** It must not import from `src/render/`, `src/input/`, `src/ui/`, `src/app/`, `@babylonjs/*`, or browser APIs (`window`, `document`). ESLint enforces this; never disable that rule.
2. **No `Math.random()` or `Date.now()` in `src/sim/`.** Use the simulation's `Rng` and tick count.
3. **The simulation changes only through `Simulation.tick(commands)`.** Rendering, input and UI never write simulation state.
4. **The render layer is read-only.** It reads (interpolated) state and reacts to sim events. Gameplay logic never goes on Babylon scene objects, behaviors or observables.
5. **Collision shapes come from the simulation**, never from mesh bounds.
6. **Fixed 60 Hz timestep** for the simulation; rendering interpolates.
7. **Composition over inheritance.** Inheritance max one level (`Entity → Vehicle | Projectile | Prop | Hazard`; ADR-0006). Variation via interfaces (`Locomotion`, `Controller`, `FireLimiter`, `PhysicsWorld`, `GameMode`).
8. **Content is data.** New vehicle or weapon variants are new defs in `src/sim/defs/`, not new classes, unless new behavior is required. Tuning numbers live in defs, never inline.

## Code conventions
- One exported class per file; file named after the class (`TrackedLocomotion.ts`). Named exports only.
- No barrel files: import each module directly (`../core/Rng`), not via a folder `index.ts`. The M0-2 placeholder `index.ts` files are deleted when a folder gets its first real module.
- Interfaces have no `I` prefix (`Locomotion`, not `ILocomotion`).
- No `any`. Prefer `readonly` and explicit return types on public methods.
- Units: distance in units (`u`), time in seconds, angles in radians. Sim uses ground-plane `Vec2` (x, z) + heading. Heading 0 = +z, positive turns toward +x (clockwise from above); see `architecture.md` §9. Conversion to Babylon coordinates happens only in `src/render/coords.ts`.
- Short JSDoc on public classes and methods explaining *why*, not *what*.
- Keep functions small; avoid clever one-liners.

## Testing
- Every simulation feature gets Vitest tests in `tests/` mirroring `src/sim/`.
- Test names describe behavior: `"cannon hit 10° off front deals front-armor damage"`.
- Tests use fixed seeds; no real timers.
- Rendering code isn't unit-tested; verify it by running the game.

## Workflow
1. **Plan first.** For each task, state the plan (files, classes, tests) and wait for approval before writing code. Save approved milestone plans in `docs/plans/` and keep their task status current.
2. **Ask before:** adding a dependency, changing an interface listed above, or deviating from the GDD/architecture.
3. **Flag scope creep.** If something isn't in the current milestone or the GDD, say so and propose adding it to the post-slice backlog instead.
4. Work on a branch per task (`m2-3-collision`). Small commits; messages start with the task ID (`M2-3: oriented hull collision`). **Merging:** push the branch, wait for green CI, fast-forward `main` and push it, then delete the branch on GitHub and locally (`git push origin --delete <branch>`, `git branch -d <branch>`). Branches that won't be merged (spikes, abandoned work): tag the last commit (`spike/<name>`) before deleting.
   **Version number:** each branch that changes the game or the site raises `package.json`'s version once, before merging (`npm version patch|minor --no-git-tag-version`): patch (1.0.1) for a fix or tuning, minor (1.1.0) for a new feature, major only when Brendan says so. Docs, tests and tooling alone don't raise it. The main menu shows it.
5. **Definition of done:** lint, typecheck, tests and build pass; docs updated if behavior or decisions changed; acceptance items for the task demonstrated; `docs/dev-log.md` entry added (and its follow-up / environment lists updated); new trade-offs recorded in `docs/tradeoffs.md` and cited by ID in the entry.
6. **Finish with an explanation:** what was built, how it fits the architecture, any trade-offs, and anything Brendan should try in the game. Be concise; no filler or praise.
