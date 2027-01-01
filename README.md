# Hardpoint

[![CI](https://github.com/boneill406/hardpoint/actions/workflows/ci.yml/badge.svg)](https://github.com/boneill406/hardpoint/actions/workflows/ci.yml)

A browser-based 3D arcade tank combat game where **where you stand matters as much as what you shoot**. Inspired by Wii Play Tanks, Robokill and Halo's Mantis. _Hardpoint_ is a working title.

**Status:** building the vertical slice: one tracked tank, a cannon and a machine gun, five waves of enemy tanks in a single arena. M0 (scaffold), M1 (simulation core) and M2 (driving) are complete: `npm run dev` lets you drive the player tank around the arena with keyboard or Xbox pad, with real collision and tank-vs-tank shoving. Shooting arrives in M3. See [milestones](docs/milestones.md).

## Quick start

Requires **Node.js 22.12 or later** (CI uses the version in [`.nvmrc`](.nvmrc), currently 26) and npm.

```sh
npm ci          # install the exact versions in package-lock.json
npm run dev     # start the dev server, then open the printed URL (?touch=on for the phone version)
# drive: WASD or arrows, aim with the mouse; or an Xbox pad (press a button first)
# debug: append ?fps=20 (cap frame rate), ?interp=off (no interpolation), ?pad=direct|triggers (pad scheme), ?grid=on (floor grid), ?cam=proto (prototype camera)
```

You should see the arena floor from the game's high-angle camera. The browser console logs `Physics ready: Rapier 2D`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run dev -- --host` | The same, open to your network: co-op on two Macs, both on its Network address with `?coop=on` (lockstep, ADR-0010) or `?coop=host` (the first page in hosts, ADR-0011) |
| `npm run build` | Typecheck, then production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run relay:dev` | Build, then run the hosted game and its co-op relay locally on Cloudflare's runtime (`wrangler dev`, http://localhost:8787; no account needed) |
| `npm run deploy` | Build, then publish the game and relay to Cloudflare (ADR-0012); run `npx wrangler login` once first. Co-op there: main menu → Multiplayer → Host, then Copy link for the other player |
| `npm run deploy:ci` | Lint and tests, then `npm run deploy`: what Cloudflare runs on every push to `main` (ADR-0013) |
| `npm test` | Run the Vitest suite once |
| `npm run soak` | Whole runs of the slice played by AI pilots, checked every tick, on generated cover and on each wave map (~4 min) |
| `npm run soak:arsenal` | The same with every weapon on every vehicle that can carry it (288 runs, ~5 min) |
| `npm run test:watch` | Rerun tests on every save |
| `npm run lint` | ESLint, including the architecture boundary rules |
| `npm run typecheck` | TypeScript, no output |
| `npm run format` / `format:check` | Prettier: rewrite / check only (Markdown is skipped) |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint, format check, typecheck, tests and build on every push and pull request.

## Putting it online

The game and its co-op relay run on Cloudflare's free plan ([ADR-0012](docs/adr/0012-hosted-relay-cloudflare.md), [hosting plan](docs/plans/hosting.md)). Once Cloudflare is connected to GitHub (below), every merge to `main` deploys ([ADR-0013](docs/adr/0013-deploy-on-merge.md)); no Cloudflare token is kept in GitHub.

**First time**
1. `npm install`, then `npx wrangler login` (opens the browser to sign in to Cloudflare; once per Mac).
2. `npm run deploy`. It asks to register a workers.dev subdomain for the account: answer yes, pick a name, and yes again. The game is then at `https://hardpoint.<subdomain>.workers.dev` (the Worker is named `hardpoint` in `wrangler.jsonc`). A new subdomain can take a few minutes to answer.

**Deploy on every merge** (once, in the Cloudflare dashboard)
1. **Workers & Pages → hardpoint → Settings → Builds → Connect**, then pick `boneill406/hardpoint`.
2. Production branch `main`, with **Enable Preview Builds** off.
3. Build command empty; deploy command `npm run deploy:ci`.
4. After connecting: **Settings → Build → Build watch paths**, include `*`, exclude `docs/*` (they aren't on the connect form).
5. Push a small change outside `docs/`, then check the build log: it should use the Node version in `.nvmrc`, and pass lint and tests before it deploys.

**Which version is live:** the main menu shows it: `Version 1.0.1 (9041268) · Dec 28, 7:45 PM · latest`: the version number from `package.json`, the commit, and when it was built. "Latest" means the site is serving that build; a page left open says to reload once a newer one is out. To check it against GitHub, compare the commit with the newest on `main` (a merge that only touches `docs/` doesn't deploy, so it won't show here).

**Each update:** merge to `main`. Cloudflare runs lint, tests and the build, and publishes only if all pass; the result is under the Worker's **Deployments**. Don't merge while someone is playing co-op (T-287). To deploy by hand instead: `git pull`, then `npm run deploy`. Pages already open keep the old build: a co-op page on it is told "A newer version of Hardpoint is out: reload this page", and a reload gets the new one.

**Co-op there:** main menu → Multiplayer → Host, then Copy link and send it. The other player opens it (or Join and the code), clicks Ready, and you Start. The lobby shows each page's ping to the relay.

**If something goes wrong**
- `npx wrangler deployments list` shows past deploys; `npx wrangler rollback` puts the one before back. Then revert the change on `main` too, or the next merge deploys it again.
- `npx wrangler tail` streams the Worker's logs while you play.
- Try it locally first with `npm run relay:dev` (Cloudflare's runtime on http://localhost:8787, no account).

**Free-plan limits:** Durable Objects allow about 100k requests a day, and co-op's inputs come to about 21.6k an hour, so roughly 4.5 hours of co-op a day ([hosting plan](docs/plans/hosting.md), D1). Usage is on the Cloudflare dashboard under Workers & Pages. Past the limit the relay refuses connections until the next day; the $5 a month plan lifts it.

## Architecture in one minute

```
input ──PlayerIntent──▶ src/sim  (pure TypeScript, fixed 60 Hz) ──state + events──▶ render (Babylon.js), ui
```

- **Gameplay lives in `src/sim/`** and never imports Babylon, browser APIs or the other layers. It changes only through `Simulation.tick(commands)`, uses a seeded `Rng` instead of `Math.random()`, and gets collision from Rapier 2D.
- **Rendering is read-only:** it interpolates simulation state and reacts to simulation events (explosions, sounds, HUD).
- **Lint enforces the boundary,** and a test guards the lint rules themselves, so CI fails if they are broken or weakened.

Why: the prototype mixed gameplay into the renderer and became untestable (see [lessons learned](docs/lessons-learned.md)). This split also keeps co-op possible later.

```
src/
  sim/      game rules, physics adapter, AI, defs (content as data)
  render/   Babylon scene, views, camera, VFX, audio
  input/    keyboard/mouse and Xbox controller → PlayerIntent
  ui/       HTML HUD and menus
  app/      main.ts: wiring and the frame loop
tests/      mirrors src/sim/; tests/tooling/ guards the lint config
```

## Tech stack

TypeScript (strict) · Vite · [Babylon.js](https://www.babylonjs.com/) (rendering, effects, audio) · [Rapier 2D](https://rapier.rs/) (physics, simulation only) · [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) (render only: falling corpses with `?ragdoll=on`, and the parts wrecks throw) · Vitest · ESLint + Prettier · GitHub Actions.

## Documentation

| Doc | Read it for |
|---|---|
| [Vision](docs/vision.md) | Pillars and scope guardrails |
| [Game design (GDD)](docs/gdd.md) | The slice: controls, tuning values, acceptance criteria |
| [Architecture](docs/architecture.md) | Layers, classes, folder layout, one frame step by step |
| [Milestones](docs/milestones.md) | M0–M7 tasks and the post-slice backlog |
| [ADRs](docs/adr/README.md) | Major decisions and why (stack, sim/render split, Rapier 2D…) |
| [Trade-offs](docs/tradeoffs.md) | Every deliberate trade-off (`T-nn`) and when to revisit it |
| [Dev log](docs/dev-log.md) | Per-task notes, issues, open follow-ups, environment quirks |
| [Lessons learned](docs/lessons-learned.md) | What went wrong in the prototype |
| [CLAUDE.md](CLAUDE.md) | Coding rules and workflow (also read by Claude Code) |

## Workflow

One branch per milestone task (`m2-3-collision`), commits prefixed with the task ID (`M2-3: …`), fast-forward merged after green CI, then deleted. A task is done when lint, typecheck, tests and build pass, docs are updated, and its dev-log entry is written. Details in [CLAUDE.md](CLAUDE.md).
