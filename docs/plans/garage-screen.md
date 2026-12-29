# The garage screen (garage plan step 4)

_Status: built 2026-12-28 (1.7.0). Brendan pre-approved the garage's steps while away ("i preapprove your changed"), so the choices below are Claude's, for him to look over. Part of the [garage plan](garage.md); takes over the [Store's cards](store-cards.md)._

## What you see
- **Garage** on the main menu, in the co-op lobby and on the summary, in place of Store and Loadout.
- It opens on your vehicle, pictured with the guns you have fitted, and a card for each mount and for the boost. The last item is Back, Start (before a match, or after one) or Done (the lobby).
- A tab for each mount the vehicle has lists every weapon that mount can carry: Equipped, Owned, or its price. Choosing one of yours fits it at once. Choosing one you don't have opens its page: **Buy and equip**, **Try it**, **Back**. The fitted one opens its page too.
- Boosts: a boost's page takes one into the next match, leaves it out, or buys one more.
- What you fit is remembered between visits.

## Decisions
| # | Decision | Why, and the other options |
|---|---|---|
| GS1 | The garage still shows before each solo match once there is something to choose, with Start highlighted | As the Loadout did: Enter goes straight on. Skipping it would hide the boost, which is chosen per match |
| GS2 | Weapons are kept in localStorage per vehicle; the playground keeps its own; trying a weapon saves nothing | A playground fitting has weapons you may not own |
| GS3 | The chosen boost is kept for the tab only | One chosen last week shouldn't be spent by surprise |
| GS4 | A mount's tab lists all it can carry, so a small gun is under Primary and Secondary | You are choosing for that mount. The Store listed each once |
| GS5 | From the summary, the garage's Start restarts the match with what you fitted; Esc goes back to the summary | The Loadout did the same |
