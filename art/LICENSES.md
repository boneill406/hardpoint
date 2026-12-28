# Art credits

Third-party models used, or being tried, in Hardpoint. CC BY 4.0 asks for credit: keep each line here, and in the game's Credits screen (main menu → Credits, `src/app/credits.ts`; a test keeps the two in step). The downloads themselves sit in `art/source/` (gitignored until picked and finished); processed copies go in `public/models/`.

| Model | Author | Source | License | Use |
|---|---|---|---|---|
| "Russian Soldier" | doctortex | https://skfb.ly/ot9wx | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | The game's soldier (`public/models/soldier.json`, `.jpg`, `soldier_rocket.json`, posed for the rocket tube, and `soldier_pistol.json`, for a pistol), since 2026-12-21: posed, reduced to 7.7k triangles, his textures on one sheet, the plate carrier below painted on; insurgents (`soldier_insurgent.jpg`) wear him in the camo below |
| "Low-Poly Weapon Asset Pack" | r2detta | https://skfb.ly/otzZB | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | The soldiers' guns (`public/models/guns.json`), since 2026-12-21: six of its 29 guns (AK47, M60, Glock 17, M16A4, M249, FN2000), painted, cleaned up and fitted (`tools/models/extract_guns.py`); downloaded as `art/source/weapon_pack.glb` |
| "Ukrainian Soldier" | doctortex | https://skfb.ly/ot9Ny | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | Its plate carrier, front and back, painted onto the Russian's jacket (`tools/models/add_carrier.py`); its tan camo on the insurgents' sheet: its jacket's texture as it is, its trousers' pattern on the Russian's trousers and helmet (`tools/models/tan_camo.py`) |

Credit lines as the author asks for them:
- "Russian Soldier" (https://skfb.ly/ot9wx) by doctortex is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).
- "Low-Poly Weapon Asset Pack" (https://skfb.ly/otzZB) by r2detta is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).
- "Ukrainian Soldier" (https://skfb.ly/ot9Ny) by doctortex is licensed under Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/).
