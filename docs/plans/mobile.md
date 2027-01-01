# Mobile: the web game on a phone

_Asked for by Brendan, 2026-12-31: "work on developing the mobile version, considering Liam has an iPhone 15 and I have a 15 Pro (Aidan has a 17). Note that we can connect Xbox controllers to the phone and play that way." Built while he was away, so the decisions below are Claude's, for him to confirm or change._

The same site, the same build and the same rules. A phone gets its own controls and a layout that fits; the simulation doesn't change.

| Phone | Screen, sideways (CSS px) | Density |
|---|---|---|
| iPhone 15, 15 Pro | 852 × 393 | 3 |
| iPhone 17 | 874 × 402 | 3 |

Safari's own bars take some of that height, unless the game is opened from the Home Screen.

## Decisions
| | Decision | Why |
|---|---|---|
| P1 | **Sideways only.** Upright, a sheet asks you to turn the phone, and the run pauses | The arena and the two thumbs need the width |
| P2 | **Left thumb drives**: a stick that appears where you touch. You go where you push, as seen on the screen; pushed back, the tank backs up, keeping its front armor toward what you are looking at | Throttle-and-turn on glass is hard to feel; backing away is how a tank fights |
| P3 | **Right thumb looks**: drag anywhere on the right half. Up and down sets how far a lob lands | The same look as the mouse and the pad's right stick |
| P4 | **Fire buttons** for what is fitted, with the weapon's picture. Dragging from one looks around too | You can hold fire and follow a target with one thumb |
| P5 | **A light pull toward the target** while the right thumb is down (straight guns, chase view; aim assist in Settings turns it off) | A thumb is less precise than a mouse (T-307) |
| P6 | **A controller takes over** when used: the on-screen controls go away; a touch on the screen brings them back, and does nothing else | Brothers with Xbox pads |
| P7 | The pad gets what only the keyboard could do: **View** switches the view, **A** goes on at a checkpoint, **D-pad left / right and A** pick a card | There is no keyboard on a phone |
| P8 | Overhead view works too: the right thumb points the gun, as the pad's right stick does | V exists, so the phone has a button for it |
| P9 | The screen stays awake while you play | With a controller nobody touches the screen, and it would go dark |
| P10 | **Home Screen app**: a manifest and an icon, so Share → Add to Home Screen opens it with no browser bars. The main menu says so in Safari | iPhone Safari can't make a page full screen |
| P11 | The DEV and TEST tabs, the fps line, the picker (L) and the kill board (Tab) stay off the phone | No room. The garage fits weapons, the summary has kills and frame rate |

`?touch=on` (dev panel) puts all of it on a computer, for testing; `off` turns it off on a phone.

## Build
| File | What |
|---|---|
| `input/TouchDevice` | Fingers → `PlayerIntent`; no DOM, tested |
| `ui/TouchControls` | The stick, the buttons and the two halves of the screen; hands fingers to the device |
| `ui/phoneLayout` | Every small-screen style in one sheet, and the "turn your phone" cover |
| `app/touchScreen`, `app/WakeLock` | Is this a phone; keep the screen on |
| `input/intentToCommand` | `direct` driving can back up, and keeps wheels rolling so they can turn |

## Not done, on purpose
- No app store app. If the Home Screen version plays well, there is no need for one.
- No sizes for upright play or small phones (SE).
- No touch version of first person or playing on foot: playground only.
