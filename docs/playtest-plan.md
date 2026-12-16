# Playtest plan: range, mounts and recoil (P41, P42)

_For Brendan, 2026-12-16. About ten runs. Stop whenever it stops being fun, and say so: that's a result too. Keep the summary screen of each run; the seed on it lets a run be repeated._

**Two rules:** change one thing at a time, and write one sentence straight after each run, before looking at the numbers.

## Before you start
- Reload the page, and play in Chrome.
- `?seed=N` repeats the same gates and enemies, so two loadouts can be compared fairly.
- L opens the weapon list. Grayed-out weapons say why they don't fit.

## 1. Enemy range (3 runs, default weapons)
Open `?seed=101`, then `?seed=102`, then `?seed=103`.

| Watch for | If yes |
|---|---|
| Hit by something you couldn't see | Range is too long, or it needs a warning at the screen edge |
| You use cover while crossing the arena, not just in a fight | It's working |
| The heavy feels like a threat from afar, the light tank like one up close | The 26 / 20 split is right |
| You sit at the back and trade shots | Range is too long for the heavy |

## 2. The sidekick (3 runs, `?arsenal=on&seed=101`)
Light cannon every time. Second weapon: **machine gun**, then **light missile pod**, then **grenade launcher**.

- When did you reach for it? If never, it's too weak. If more than the cannon, it's too strong.
- Which would you pick for a real run? If it's the same answer every time, the other two need a job.

## 3. The recoil limit (10 minutes, no need to win)
| Open | Try | Ask yourself |
|---|---|---|
| `?mode=sandbox&arsenal=on&chassis=scout` | Look through the list, then use the missile pod and the grenade launcher | Did you want something it wouldn't let you have? Did "too much recoil" make sense without explaining? |
| `?arsenal=on&chassis=walker` | Two chain guns, then gauss gun and missile pod | Does it feel different from the tank, or like a tank with legs? Do you miss the big guns? |

**The limit has failed if** it blocks something you think should work, or you have to look up why.

## 4. Plasma (2 runs, `?arsenal=on&seed=101`)
The same run with the **plasma caster**, then the **railgun**; machine gun as second weapon. If plasma is still clearly easier, it gets toned down next.

## 5. One run just for fun (`?mode=rooms&arsenal=on`)
Any loadout. Afterward: **did you want to start another one?** That's the question that matters most.

## What to send back
For each part, one line and the screenshot is plenty:

> Part 2, pod: used it to finish scouts, forgot it against the heavy. Prefer the machine gun.
