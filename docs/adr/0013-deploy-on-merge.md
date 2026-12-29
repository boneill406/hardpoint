# ADR-0013: Every merge to `main` deploys the hosted game

- **Status:** Accepted
- **Date:** 2026-12-28
- **Supersedes:** ADR-0012's "Deploys by hand" bullet only. Everything else in it stands.

## Context
ADR-0012 had Brendan deploy from his Mac (`npm run deploy`), for two reasons: no Cloudflare token would live in GitHub, and a merge wouldn't change what Liam plays mid-evening ([hosting plan](../plans/hosting.md), D4). The site is up, and a deploy by hand is a step to forget: `main` and the live game drift apart.

## Decision
- **Cloudflare's Workers Builds** watches `boneill406/hardpoint` and builds and deploys each push to `main`. Cloudflare holds the GitHub connection, so there is still no Cloudflare token in GitHub.
- **Its deploy command is `npm run deploy:ci`:** lint, then tests, then `npm run deploy` (typecheck, build, publish). Any failure stops before publishing. The checks are in our script, not in Cloudflare's settings, so they are reviewed and versioned with the code.
- **Builds for other branches are off,** and changes only under `docs/` don't build (build watch paths).
- **GitHub Actions is unchanged** and still gates the merge. `npm run deploy` and `npx wrangler rollback` still work from Brendan's Mac.

## Alternatives considered
- **A deploy job in GitHub Actions, after the checks (`needs: check`).** One pipeline in one place, and gated on exactly the CI run. It needs a Cloudflare API token as a repository secret.
- **Keep deploying by hand.** Full control over when players get an update, and a step to remember.
- **Deploy on a tag or a release.** Keeps the choice of when, but is still a step by hand.

## Consequences
- ➕ The live game is `main`, with nothing to remember.
- ➕ No new secret.
- ➖ A merge during a co-op session can interrupt it: pages keep the build they loaded, but a page that reloads gets the new one and isn't seated with a partner on the old one until both reload (T-285), and a deploy may drop the relay's connections. Don't merge while someone is playing (T-287).
- ➖ Lint and tests run twice for each merge, on GitHub and on Cloudflare.
- ➖ Part of the setup (branch, watch paths, deploy command) lives in Cloudflare's dashboard, not in the repo; the README lists it.

## Revisit when
Merges interrupt real sessions, or the free plan's build minutes run short.
