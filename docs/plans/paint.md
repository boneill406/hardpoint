# Paint and decals

_Status: built 2026-12-29 (1.11.0). Step 7, the last, of the [garage plan](garage.md). Built while Brendan was away, on his go-ahead for the plan's steps; the paints, decals and prices are first guesses for him to change._

## What it does

- Two more tabs in the garage, Paint and Decal: 8 paints to buy (3 to 8 stars) beside the olive everyone has, 7 decals (2 to 8 stars) beside none. All together 70 stars.
- One choice for all your vehicles, bought once. Remembered between visits, like what is fitted.
- A paint's card is your own vehicle in it. A decal's card is the emblem, with your vehicle wearing it in the panel beside.
- Seen wherever your vehicle is: in play, on the compass, by the other player in co-op. A wreck burns over it.
- Looks only: nothing in the simulation reads it. Allies and enemies keep their sides' colors, and no paint is like the insurgents' sand and rust.

## How

- `VehicleDef.livery` (`{ paint?, decal? }`, ids in `defs/liveries`), so it goes wherever the def goes: a tank back after being destroyed, one with cards, its wreck, its pictures. In co-op it crosses in the `drive` action.
- `views/tank/paints`: each paint's three armor shades and the color decals are drawn in on it. `paletteFor(faction, livery)` puts them in place of the side's.
- `views/tank/decalShapes`: decals as convex pieces, not pictures (T-304). `addDecals` finds each of a body's `decals` spots by casting a line at the built model and lays the pieces flat on the plate it meets, so a new body only lists where they go.
- `tools/wreck-gallery.html?paint=navy&decal=star` shows them on every tank.
