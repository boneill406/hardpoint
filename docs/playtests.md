# Playtests

_Notes from full runs of the slice (M7-1). Newest first._

## 2026-12-15 · Brendan, four runs, default weapons

Keyboard and mouse, M1 MacBook Air, Chrome except run 4.

| Run | Result | Time | Light cannon | Machine gun | Mines (damage, kills) | Damage taken | Lowest fps | Worst frame | Seed |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Won | 1:47 | 22 / 26 (85%) | 160 / 210 (76%) | 5 (136, 1) | 63 | 60 | 17.8 ms | 1219827259 |
| 2 | Won | 1:56 | 23 / 30 (77%) | 159 / 218 (73%) | 5 (148, 1) | 105 | 60 | 17.8 ms | 960945076 |
| 3, machine gun only | Won | 2:02 | not fired | 278 / 387 (72%) | 5 (202, 0) | 59.4 | 60 | 17.8 ms | 1951112447 |
| 4, Safari | Won | 1:44 | 27 / 33 (82%) | 141 / 195 (72%) | 4 (132, 1) | 59.4 | 50 | 67.0 ms | 1477236512 |

**Brendan:** too easy on every wave. With the machine gun alone, most enemies died from the front before they could fire. Repetitive: vary things a bit, slice or not.

**What the numbers say**
- Runs last about 2 minutes; the GDD wants 3–5.
- The machine gun out-damages the cannon (36 a second against 28) and needs no flanking: one heat bar (30 rounds) does 58.5 to a front, and an insurgent has 60.
- Insurgents never shoot while driving. They go to a spot 8–12 u away, stop, aim and wind up for 0.5 s, which is enough time to kill them.
- They aim where you are, not where you're going (`aimLead` 0), so steady driving dodges most shots.
- Every enemy is the same tank, so each wave is the same fight with more of them.
- Speed: the first three runs never dropped below 60. Safari dips to 50, with one 67 ms frame.
