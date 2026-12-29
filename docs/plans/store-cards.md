# Store cards (garage plan step 3)

_Status: built 2026-12-28 (1.6.0). Brendan pre-approved the garage's steps while away ("i preapprove your changed"), so the choices below are Claude's, for him to look over. Part of the [garage plan](garage.md)._

## What you see
- Four tabs, by where a weapon goes: Primary, Secondary, Utility, Boosts. Q / E, the pad's bumpers or a click turn them.
- A card for each: a picture, the name, and its price, "Yours", or the price in red when you can't pay it. The weapons you start with are there too, to compare against.
- Beside the cards, the highlighted one: a bigger picture, a line on what it does, its numbers as bars, and what sets it apart ("Lobs over cover").
- Choosing a card opens its page: **Buy** (with what you would have left), **Try it**, **Back**. Nothing is bought with a single press any more.
- **Try it** opens the sandbox with that weapon fitted, still targets of every kind and nobody shooting back. Pause → Back to the Store returns to that weapon's page.

## Decisions
| # | Decision | Why, and the other options |
|---|---|---|
| SC1 | Tabs by mount: small guns under Secondary, bigger under Primary | It is where they go. A small gun also fits the main mount; it is listed once |
| SC2 | "Over time" is measured: the game's own weapon is fired for 40 s with the trigger worked as well as can be | Twelve kinds of limiter would need twelve formulas, and would drift from the game (T-298) |
| SC3 | Pictures drawn from the game's models by a small software renderer | No waiting on the GPU, no second scene, and a new weapon needs no drawing (T-299) |
| SC4 | A page per card, not an "are you sure?" box | Buying, trying and reading the numbers belong together, and it works the same on a pad |
| SC5 | No Try it from a co-op lobby | It would leave the room |

## Later
The [garage](garage-screen.md) (step 4, 1.7.0) took these cards over for choosing as well as buying; there is no Store screen any more.
