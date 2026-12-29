# Enemy weapons by wave, and fog of war (drafts)

_2026-12-28. Brendan's ideas, with Claude's proposals. Nothing here is decided or built._

## 1. Enemies with other weapons
Brendan: "whether in the normal game the enemies could spawn with different weapons equipped as the waves progress (obviously this makes it much harder). maybe even some with utilities. for example i think of heavy tanks being able to use a smoke screen or something. light tanks can lay mines?"

| Variant | What it asks of you | Needs |
|---|---|---|
| Light tank with an autocannon | Break its line of sight between bursts | Data |
| Scout with light missiles | Watch for the salvo as it circles | Data |
| Heavy tank with plasma | Don't stand beside cover: the splash reaches you | Data |
| **Light tank that lays mines** as it falls back to cover | Don't chase blindly; shoot the mines | New AI rule |
| **Heavy tank that pops smoke** once, when badly hurt | Push through, or reposition while it recovers | New AI rule |

- **When:** waves 1–5 stay as they are, so the start still teaches the basics. Variants join from wave 6 and in later campaign rooms, one new kind at a time.
- **Fair:** a different barrel and a marking, so you know before it fires. Enemy versions are weakened with `tuneWeapon`, as today's are.
- **Difficulty:** endless waves are filled to a difficulty budget from each unit's threat, so a variant costs more and fewer come. Each threat has to be measured (`tests/soak/fightScore.test.ts`).
- **Smoke:** once per tank. It hides them from you, and two in a row would only be a wait.

## 2. Fog of war
Brendan: "the above-looking-down mode … has a cheaty advantage that you can see enemies who are behind cover. so maybe there needs to be a fog of war that obscures whatever is not directly in line of sight. the playtest in-game menu can let you toggle it, but for normal games it is on."

**Proposal:** in the picture only. The simulation already answers "can this tank see that one", and the AI already plays by it, so nothing about the fight changes.

| Question | Proposal |
|---|---|
| Enemies you can't see | Fade out over about 0.2 s, and back in when seen |
| The ground you can't see | Darkened, not black: walls and cover stay readable |
| Who sees for you | You, your partner and your allies |
| Something that fires unseen | Its flash and shell show; it doesn't |
| Clues | Edge arrows, health bars, warning signs and lob lock-on (T-158) only for enemies in sight; gate warnings stay |
| Views | Overhead and chase alike, so neither is the better way to see |
| Switch | On in every mode; a toggle in the playtest panel |

**Costs:** lobbing over cover gets harder, since you must guess or remember. The darkened ground needs a sight map redrawn as you move; hiding enemies is cheap. So: enemies first, then the ground, measured on Liam's Mac.
