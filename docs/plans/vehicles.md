# Vehicles (garage plan step 5)

_Status: built 2026-12-29 (1.8.0). Brendan pre-approved the garage's steps while away, so the numbers and prices below are Claude's first guesses, to tune by play. Part of the [garage plan](garage.md)._

## What you get
| Vehicle | Price | Armor | Speed | Guns | For and against |
|---|---|---|---|---|---|
| Medium tank | yours | 100 | 7 u/s | large, small | Carries anything |
| Scout | 15 ★ | 75, thin all round | 9.5 u/s | one medium, low recoil only | Fastest; turns only while rolling; no second gun |
| Heavy tank | 25 ★ | 130, thick front | 4 u/s | large, small | Slow to drive and to turn |
| Walker | 35 ★ | 110 | 4.5 u/s | two medium | Walks any way while it aims another; nothing large |

All have a utility mount and come with weapons everyone starts with. Each keeps its own loadout. A **Vehicle** tab in the [garage](garage-screen.md) sells them: Buy and drive, Try it, Back.

## Decisions
| # | Decision | Why, and the other options |
|---|---|---|
| V1 | The player's versions are their own data (`defs/playerVehicles`), built from the insurgents' defs with other numbers | An insurgent scout has 30 armor and a heavy does 2.5 u/s: right for an enemy, no fun to drive |
| V2 | The same hardpoint names on each (`main`, `coax`, `rear`) | The campaign's weapon cards name a hardpoint, so they work on all four |
| V3 | Solo, a match is built with your vehicle; in co-op each player's is swapped in on the first tick (a `drive` action) | Both machines must build the same game before they hear what the other drives |
| V4 | The sandbox plays what its own Vehicle row says | It is for trying the enemies' vehicles too |
| V5 | The walker leaves the playground (ADR-0007 expected its content to graduate one family at a time); `?chassis=walker` is still the old one | Approved with the garage plan |

## How the numbers were checked
AI pilots with a person's slow, unsteady aim played 12 runs in each. Mean wave reached: medium 3.2, heavy 3.5, walker 2.3, scout 1.7 (with 65 armor; it has 75 now). They drive everything like a tank, so they don't use what the scout and walker are good at. Only play will tell.
