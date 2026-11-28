You are a senior game UI/UX designer, technical artist and TypeScript/Canvas developer. I have a working prototype of my space-program sandbox ("Keibein Space Program", 1950-1970, SNES-style). The GAMEPLAY and DATA systems are fine. The VISUALS are not. This prompt is a complete VISUAL OVERHAUL. Do not change game rules or data tables; change how everything looks, feels and is laid out.

I have attached reference images. Study them before writing code:
- REF A: Donkey Kong Country screenshot (SNES). This is the quality bar for "16-bit".
- REF B: Civilization V technology tree. This is the model for the tech tree.
- REF C, D, E: screenshots of my CURRENT game (tech tree, hangar, flight). This is what is WRONG.
- REF 1 (1_sprite_style_reference.png): shows flat "AVOID" vs shaded "TARGET" sprite rendering, shared color ramps and ordered dithering.
- REF 2 (2_flight_scene_target.png): shows the target look of the flight scene.
- REF 3 (3_tech_tree_civ5_style.png): shows the target tech tree layout.
Treat REF 1-3 as concrete mock-ups of the look I want. They are not final art. Your output should be better and more detailed than them.

=====================================================
1. DIAGNOSIS: WHAT IS WRONG WITH THE CURRENT GAME
=====================================================
From my screenshots:
- Flight scene: the sky is 6 flat horizontal color bars with no dithering. Clouds are plain white rectangles with a single stripe. There is no ground, no parallax, no horizon, no depth. Huge empty black bars sit above and below the scene. The rocket is a small, low-detail stack of near-flat tan rectangles.
- Hangar: the rocket is tiny in the middle of a huge empty grid. The side panels are plain dark boxes with tiny text. There is no sense of being in a real assembly building.
- Tech tree: dark rectangles with TRUNCATED text ("Light Orbital Boos...", "Man-Rated Orbital ..."), no icons, no art, no era structure, thin dashed lines. It is a flowchart, not a tech tree.
- Whole UI: flat dark navy rectangles, a generic monospace web font, thin 1px borders. It looks like a developer dashboard, not a SNES game.
Everything below exists to fix those problems.

=====================================================
2. THE ART DIRECTION: "DKC-QUALITY 16-BIT"
=====================================================
Why Donkey Kong Country looks so good (and why my current game does not):
- RICH, SATURATED, HAND-TUNED PALETTES. Every object uses a ramp of 5-7 tones (deep shadow -> shadow -> base -> light -> highlight -> specular), and the shadows are hue-shifted (shadows lean purple/blue, highlights lean warm yellow). No pure black, no pure gray.
- VOLUMETRIC SHADING. Objects look rounded and lit from ONE direction (top-left), with a darker underside and a thin bounce-light rim on the shadow side. Rocket bodies are cylinders: bright left, dark right, thin reflected rim.
- DENSE DETAIL. Nothing is a flat fill. Even "empty" areas have texture: foliage, rocks, gradients of dithered tones, tiny particles.
- LAYERED PARALLAX DEPTH. 4-6 background layers scrolling at different speeds, with atmospheric perspective (distant layers are lighter, bluer and lower contrast).
- 1-PIXEL DARK OUTLINES on characters/objects (a darker shade of the object's own color, not always black) so they pop from the background.
- CRISP PIXELS. Everything is rendered at a low internal resolution and scaled by an integer factor with nearest-neighbor. Never smooth, blur, rotate with anti-aliasing, or use CSS gradients on game art.

HARD RULES (apply to every sprite, background and UI element):
1. One light source, top-left. Always.
2. Every sprite has a 1px outline.
3. Every surface uses a 5-6 tone ramp. Shared ramps live in ONE palette file (see REF 1). Max ~16 colors per sprite.
4. Tone transitions use ORDERED (Bayer 4x4) DITHERING over a narrow band, not wide noise and not smooth gradients. A dither helper takes (ramp, fraction, x, y) and returns a color.
5. No large flat single-color areas anywhere in the game. If you find one, add gradient bands, texture, details or parallax.
6. No empty black letterbox bars. Every scene fills its viewport.
7. Internal resolution: scenes render on a fixed 384x216 canvas (or 512x288 for the map), integer-scaled to the window, with nearest-neighbor and `imageSmoothingEnabled = false`. UI chrome is crisp too.
8. Animation is frame-based and palette-based, not smooth tweening: 2-4 frame sprite loops, palette-cycled flames and water, stepped easing.

HOW TO PRODUCE THE ART (be honest and pragmatic about this):
- Do NOT draw sprites as a handful of `fillRect` calls. Write a small SPRITE ENGINE:
  * `palette.ts`: all ramps (steel, cream, gold, teal, red, green, rock, sky, cloud, fire, smoke, ice...), plus per-era variants and Keibein livery colors.
  * `dither.ts`: Bayer matrix and `shadeRamp(ramp, f, x, y)`.
  * `spriteGen.ts`: functions that render volumetric parts per-pixel (cylinder, cone/ogive, bell, sphere, box, fin, truss) using that lighting model, then add outline, panel seams (dark row + light row), rivets, decals, stripes and checker bands. Generate once to offscreen canvases (a sprite atlas) at startup and cache. Do not regenerate every frame.
  * For hero assets (each capsule, each famous rocket silhouette, the lander, the VAB building), use HAND-AUTHORED pixel maps (arrays of palette indices) layered on top of the procedural shading for the extra detail that procedural generation cannot do. Quality over quantity: fewer, better sprites beat many mediocre ones.
- Parts must stack into rockets with correct join points, so the hangar and flight views use the exact same sprites. Budget/Standard/Premium variants use different liveries (bare metal / painted / insulated + trim), and upgrade levels add visible panels, bands and nozzle changes.

=====================================================
3. SCENE-BY-SCENE VISUAL REQUIREMENTS
=====================================================
3.1 FLIGHT SCENE (replace the current flat bars; see REF 2)
- Sky: 8-10 hue-shifted bands with dithered transitions, driven by altitude: blue day sky -> purple dusk -> deep navy -> black with stars. Monotonic and stable. No sine wobble, no sub-pixel shimmer (fixes my old "wavy atmosphere" bug: round all coordinates to integers and never modulate radii per frame).
- Clouds: shaded 4-tone volumetric clouds (bright top, lavender underside, dithered edge) at 3 parallax speeds. Clouds exist only inside the real atmosphere density range and thin out with altitude.
- Ground: at low altitude show layered parallax mountains and hills, pine trees, a launch pad with gantry and a smoke plume that shrinks away as you climb. Show curvature/horizon haze at high altitude, and the Earth's limb with atmosphere glow in space.
- Rocket: large, detailed, shaded sprite with animated palette-cycled flame, dithered smoke trail, heat glow on reentry (orange dither bands), staging effects (bolts flash, debris spins away, separated stage tumbles), vibration at max-Q.
- Camera: the rocket sits slightly below center with room above; subtle screen shake on liftoff/staging, in whole pixels only.
- Fill the viewport: no black bars. The HUD overlays the scene with framed panels (see section 4), not separate flat sidebars.
- Space: multi-layer starfield with twinkle (palette step, not sine), distant Sun, planet limb with banded atmosphere rings, the Moon with craters.

3.2 HANGAR / VAB (see REF E in my screenshots, the empty grid is wrong)
- Render the inside of a vast assembly building: brick/steel wall texture with high windows casting dithered light shafts, a floor with hazard stripes, overhead crane, scaffolding/lattice gantry, cable bundles, a blueprint corkboard, tool carts, a clock. The rocket stands on a pad inside it, BIG (fills ~70% of the viewport height), rotating through zoom levels as it grows.
- Parts palette on the left shows ILLUSTRATED part cards (sprite + name + 3 stat bars + cost), not text lists. Variant tabs (Budget / Standard / Premium) change the sprite livery live.
- Assembly stack on the right as a visual column of mini-sprites with drag handles; snap animations (a satisfying clunk, sparks, screen nudge).
- Live readouts as gauges: total mass, TWR, delta-v bar, cost, reliability meter with colored segments, "will it reach orbit?" indicator.
- A "Heritage Rockets" showroom as a gallery of framed blueprints with the rocket drawn in blueprint style when hovered.

3.3 TECH TREE (see REF B, Civ V, and REF 3 mock-up)
Follow the Civ V structure closely:
- Full-screen, horizontally scrolling tree with ERA COLUMNS. Banners across the top: "THE ROCKET AGE 1950-56", "THE SATELLITE RACE 1957-61", "THE MANNED ERA 1962-66", "TO THE MOON 1967-70" with pixel-art era backdrops behind each column (rocket test stands -> satellites -> capsules and gantries -> lunar surface).
- Each node is a LARGE card with: a framed ICON PLATE with unique 16-bit art for the technology, the full technology name (NEVER truncated: wrap to two lines or shrink the font, never ellipsis), cost chip, branch-colored stripe, and a ROW OF SMALL ICONS for every part, rocket and building it unlocks, like Civ V's unlock icons.
- States: RESEARCHED (gold frame, warm gradient, green check), AVAILABLE (pulsing teal glow in 4 palette steps), LOCKED (desaturated icon, padlock), IN PROGRESS (fill bar).
- Connectors: thick, shadowed, elbow lines with arrowheads. Lines leading from researched nodes are lit gold. Hovering a node highlights its entire prerequisite chain and dependents.
- Hover/click: a rich DETAIL CARD with a small illustrated scene, lore text, stat changes, "Unlocks" icons, and a big RESEARCH button with a satisfying stamp/chime animation on purchase.
- Branch filter chips (Propulsion, Crew & Life Support, Avionics, Science, Industry) with icons. Doctrine choices are shown as a dramatic fork with two big opposing cards and a "this closes the other path" warning.
- Pan with drag, zoom with wheel, minimap in the corner, "jump to recommended next tech" button.
- INFRASTRUCTURE track uses the same visual language (buildings: factory, pad, VAB, test stand, tracking station), each with a pixel-art building that visibly upgrades as you invest.

3.4 EVERY OTHER SCREEN
- TITLE: a full-screen illustrated scene (launch at dawn, parallax clouds, animated flame, logo with metallic 16-bit lettering).
- NEWSPAPER (intro and yearly): a full paper texture, halftone dithered photo-style pixel illustrations, column layout, masthead, drop caps, ink-stamp "SUCCESS/FAILURE" marks, a paper-slide-in-and-spin animation.
- PROGRAM HQ: an isometric or side-view illustrated HQ campus (office, launch pad, VAB, tracking dish, factory) that visibly grows as you invest. Clickable buildings are the menu. Show the Director's office with a desk, window, phone, wall charts and a flag.
- FINANCE: a ledger-book look with a chart in pixel style, coin stacks, and a mood portrait of the finance minister who reacts to your results.
- MILESTONES/ACHIEVEMENTS: a trophy-room shelf with pixel medals and sprite icons, locked items as silhouettes.
- MAP VIEW: the nicer pixel planets (dithered terminator, continents, clouds, bands, rings), stepped pixel corona on the Sun, orbit lines fading by zoom level, glowing maneuver nodes.
- LANDING: a side-view scene with a layered parallax sky (Moon: black sky, big Earth, long shadows; Mars: butterscotch sky; Venus: heavy orange haze), detailed terrain tiles with rocks and craters, a shaded lander, dust kick-up particles, shadows under the lander that grow as it descends, and flag-planting celebration animation.
- HANDBOOK / SETTINGS / SAVE: framed pages with illustrations, not plain text.

=====================================================
3B. VISUAL-FIRST RULE: EVERYTHING HAS ITS OWN PICTURE
=====================================================
THE RULE: nothing in the game is text-only. Every entity the player can see, select, buy, read about or manage must have its own sprite or illustration shown NEXT TO its name, in menus and lists above all, but also in tooltips, cards, notifications, newspaper articles and the HUD. A player should be able to navigate the whole game by recognizing pictures, with text as confirmation. The art must follow every rule in section 2 (outline, ramps, dithering, top-left light).

A) VISUAL REGISTRY (build this first)
- Create one central `visualRegistry.ts` that maps every entity ID to its visuals at standard sizes: 16x16 (inline), 24x24 (list rows), 48x48 (cards and thumbnails), 96x96 or larger (detail panels and previews). Entities include: every part and variant (engines, tanks, capsules, probes, landers, heat shields, parachutes, guidance, power, comms, life support), every complete rocket, every tech node, every infrastructure building, every resource, every mission type, contract, achievement, doctrine, crew member and minister, every celestial body, every warning and status, every menu screen and every settings category.
- Sprites are looked up by ID plus STATE, for example `getVisual('launch_pad', {tier: 2, damaged: false, underConstruction: false})` or `getVisual('engine_E05', {variant: 'premium', upgradeLevel: 2})`. The sprite returned always reflects the entity's CURRENT state.
- Never show an empty box or a missing-image glyph. If an asset does not exist yet, auto-generate a themed placeholder icon (category-colored plate with a simple shape), and log it. Add a dev command or debug screen `listMissingVisuals()` that prints every entity that still uses a placeholder, so I can verify full coverage.

B) MENUS AND LISTS (highest priority)
- Main navigation tabs (HQ, Tech & Infra, Hangar, Finance, Milestones, Chronicle, Handbook, Settings) each have a distinct icon beside the label (for example: HQ = building with flag, Tech = flask/atom, Hangar = rocket on gantry, Finance = coin stack, Milestones = trophy, Chronicle = newspaper, Handbook = book, Settings = gear). Icons animate (2-4 frame idle loop) when selected or hovered.
- Every row in every list has a 24x24 icon on the left, the name, a one-line description, and badges (state, level pips, cost chip). The selected or hovered row shows a LARGE 96x96 animated preview in a detail panel on the side.
- Dropdowns, tab bars, filter chips, buttons and toggles all carry icons. Prefer picture grids (icon tiles with captions) over plain text lists wherever the player is choosing among things.
- Part pickers in the hangar, the research screen, the finance ledger, contracts, achievements, save slots and the handbook all follow this same pattern.

C) CAPITAL / INFRASTRUCTURE SHOWS WHAT YOU CURRENTLY HAVE, AND CHANGES AS YOU UPGRADE
Every facility has a TIER FAMILY of sprites (Tier 0 through Tier 3 or more). The sprite shown beside the facility in every menu is always the sprite for the tier the player currently owns, and it changes the moment the upgrade completes. Examples (invent more detail and flavor):
- LAUNCH PAD: Tier 0 dirt pad with a small wooden gantry and a blockhouse -> Tier 1 concrete pad with a steel service tower -> Tier 2 flame trench, water deluge tank, lightning masts, umbilical arm -> Tier 3 multi-pad complex with fixed and mobile service structures and a crawler road.
- ASSEMBLY BUILDING: tin-roofed shed -> brick hangar with a bridge crane -> tall Vehicle Assembly Building with big doors -> giant high-bay with a painted national insignia.
- FACTORY: small workshop with one chimney -> assembly line hall with several chimneys and a loading dock -> automated plant with conveyor gantries, storage tanks and a rail spur.
- TEST STAND: a lone engine on a frame -> concrete stand with a flame deflector -> multi-stand test complex with water towers and a control bunker.
- TRACKING STATION: one antenna mast -> single dish -> twin dishes with a control hut -> a global network (shown as a small world map with lit stations).
- MISSION CONTROL: a room with a few desks and a chalkboard -> rows of consoles with a plotting map -> a big-screen auditorium with a viewing gallery.
- RESEARCH LAB and CREW TRAINING: similar tiered families (a lab with a few benches -> a campus; a swing-set trainer -> a centrifuge and an altitude chamber).
Rules for these visuals:
1. The infrastructure screen shows each facility as a card: the CURRENT-tier sprite (large, animated with blinking lights, rotating dish, steam, smoke), the tier name, the current benefits, a BEFORE and AFTER pair of sprites for the next upgrade (current on the left, next on the right with a lit arrow between), and the cost.
2. The Program HQ campus scene composites EVERY facility at its current tier into one illustrated campus, in fixed slots. Clicking a building opens its card. When you upgrade something, the campus changes.
3. UPGRADE SEQUENCE: while an upgrade is being built, the facility shows a CONSTRUCTION sprite (scaffolding, crane, workers as tiny animated pixels, a progress bar). When it finishes, play a short reveal: white flash frame, dust burst, jingle, and the new sprite swaps in. Show the new sprite in the notification and the newspaper as well.
4. STATE VARIANTS: facilities also have a DAMAGED state (scorch marks, rubble, bent gantry after a pad explosion) that persists until repaired, and an IDLE vs ACTIVE state (lights on and steam when a launch is in progress).
5. The same current-tier sprite appears everywhere the facility is mentioned: the infrastructure list, the finance ledger (upkeep lines), the research tree (infrastructure track), tooltips, achievements and newspapers.

D) PARTS, VARIANTS AND UPGRADES
- Every part, in every list, shows its current sprite with the player's chosen VARIANT livery (Budget bare metal, Standard painted, Premium insulated with trim) and UPGRADE level visuals (extra panels at Lv1, colored bands at Lv2, improved nozzle or special decal at Lv3), plus level pips next to the icon.
- Upgrade cards show a BEFORE/AFTER sprite pair with the stat changes in colored deltas (green up, red down).
- A rocket's thumbnail (in the heritage list, launch pad selector, mission log and results screen) is an automatic miniature render of the actual assembled stack.

E) TECH TREE, RESOURCES, MISSIONS AND EVERYTHING ELSE
- Tech nodes: unique icon plate per node, plus an icon row for everything it unlocks (as in section 3.3).
- Resources and stats get their own icons everywhere they appear: money (crown coin), science (flask), prestige (star medal), public opinion (face or crowd), food, water, oxygen, power, battery, each propellant type, mass, thrust, TWR, Isp, delta-v, reliability.
- Missions, contracts and achievements each have an illustrated thumbnail (a mini-scene such as "first orbit" with a satellite over a planet, "lunar landing" with a lander and a flag). Locked achievements are shown as dark silhouettes.
- Newspaper articles each carry a small pixel illustration (rocket launch, crash smoke, politician at a podium, capsule under parachutes).
- Finance: every income and expense line has an icon.
- People: the Director, the finance minister, the chief engineer and any crew members have pixel portraits with 2-4 expressions that react to events (celebrating, worried, angry).
- Celestial bodies: every planet and moon has a small icon sprite in the mission planner, map view labels and transfer windows.
- Warnings and statuses (low fuel, overheating, comms lost, over budget, low life support) use distinct blinking icons plus text.
- Settings: each category has an icon (audio, display, controls, difficulty, accessibility, save).

F) CONSISTENCY AND TECHNICAL NOTES
- One icon grid and one style across the game: 16, 24, 32, 48 and 96 px, outlined, ramp-shaded, top-left light. Smaller sizes are redrawn or hand-tuned, not blurry downscales: render the source at the target size, or use nearest-neighbor with a cleanup pass.
- Generate icons once into the sprite atlas and cache them. Re-render only the entries whose state changes (a facility upgrade, a part upgrade, a variant switch).
- Icons never replace text for accessibility: keep labels and tooltips, and give every icon an accessible name.
- Show a count or level badge (a small pixel numeral or pips) in the corner of an icon when relevant, and a lock, a check or a pulsing exclamation mark for state.

=====================================================
4. UI SYSTEM: SNES FRAMES, NOT WEB PANELS
=====================================================
- Build the UI from a reusable 9-SLICE PIXEL FRAME kit (corner, edge, fill) with: a beveled metal frame (light top-left edge, dark bottom-right edge), rivets at corners, an inner dithered gradient fill, and variants (panel, button up/down/hover/disabled, tab, tooltip, gauge housing, title plate). Frames are drawn from palette ramps in code (or small hand-authored tiles), never by CSS borders.
- Typography: a real PIXEL FONT. Define an embedded bitmap font (for example a 5x7 or 8x8 glyph table, or a base64-embedded pixel font) with 2x/3x scaling, drop shadow and 1px outline in titles. No anti-aliased system monospace.
- Layout: panels overlap the scene as translucent dithered overlays; avoid giant empty dark rectangles. Use the screen. Every panel has a header plate with an icon.
- Icons: a 16x16 and 24x24 pixel icon set for everything: parts, resources, branches, screens, status, buttons.
- Gauges: segmented LED bars, analog dials with pixel needles, fuel tanks with liquid levels, warning lamps that blink in discrete steps. Replace plain "label: number" rows with these where possible, keeping a numeric readout as secondary.
- Buttons have real press feedback: 1-2 frame depress, sound blip, subtle flash.
- Menu cursor: a bobbing pixel pointer, SNES style.
- Screen transitions: iris wipes, diagonal wipes, fade-through-color, never instant cuts.
- Color: a consistent theme. Deep navy + warm cream paper + Keibein gold and teal accents, with branch colors (Propulsion orange, Crew teal, Avionics blue, Science violet, Industry red). Hue-shifted shadows, no pure black or white.
- Keep the layout responsive but pixel-perfect: integer scaling only, letterboxing with a decorative border pattern (not plain black).

=====================================================
5. AUDIO & POLISH ("JUICE")
=====================================================
- Chiptune WebAudio SFX and loops per screen (menu, VAB, launch, orbit, landing, newspaper); engine rumble using filtered noise; staging clunks; UI blips; success fanfare; failure sting.
- Particle systems made from pixels: sparks, exhaust, debris, dust, stars. Fixed pixel sizes, no sub-pixel.
- Screen shake in whole pixels, hit-pause on explosions, flash frames on staging.
- Everything idle has subtle life: blinking lights, flags waving in 3-4 frames, radar dish rotating in steps, clouds drifting.

=====================================================
6. IMPLEMENTATION REQUIREMENTS
=====================================================
- Keep my existing architecture, game state, physics and data files. Add a `render/` and `ui/` layer: `palette.ts`, `dither.ts`, `spriteGen.ts`, `spriteAtlas.ts`, `visualRegistry.ts`, `facilitySprites.ts` (tiered infrastructure families, construction and damaged states), `bitmapFont.ts`, `frameKit.ts`, `iconSet.ts`, `parallax.ts`, `particles.ts`, plus per-scene renderers (`flightScene.ts`, `hangarScene.ts`, `techTreeScene.ts`, `hqScene.ts`, `newspaperScene.ts`, `landingScene.ts`, `mapScene.ts`, `titleScene.ts`).
- If my current UI is DOM/CSS based, you may keep the DOM for text-heavy forms, but all game art and panel chrome must come from the pixel kit above (use `image-rendering: pixelated` and canvas-drawn frames).
- Performance: generate and cache all sprites at load; draw from atlases; target 60 fps on a mid laptop.
- Return COMPLETE, runnable code for every file you touch. No "rest of code here". If it is too long, split into parts in this order and wait for "continue": (1) palette + dither + sprite engine + frame kit + bitmap font, (2) flight scene + atmosphere/parallax, (3) hangar, (4) tech tree, (5) HQ + newspapers + title, (6) landing + map + polish/audio.
- At the start, give a SHORT visual plan (what you will draw for each scene, palette list, atlas layout). At the end of each part, list which of the "HARD RULES" in section 2 you verified and any places where you had to compromise.

=====================================================
7. ACCEPTANCE CHECKLIST (I WILL CHECK THESE)
=====================================================
[ ] A screenshot of the flight scene looks like a proper SNES game: dithered sky, shaded clouds, parallax ground, large detailed rocket, no black bars.
[ ] Zooming into any sprite shows outline, 5-6 tone shading, dithering and panel details, like REF 1 TARGET.
[ ] The tech tree has era columns, icon plates, full unlabeled-truncation-free names, unlock icon rows, glowing available nodes and elbow connectors, like REF 3 and Civ V.
[ ] The hangar is a real building interior and the rocket is large.
[ ] Every menu row, tab, button, part, tech node, resource, mission, achievement, newspaper story and setting has its own icon or sprite next to it (`listMissingVisuals()` returns nothing important).
[ ] Each facility (launch pad, assembly building, factory, test stand, tracking station, mission control, labs) shows a sprite of its CURRENT tier everywhere it appears, and that sprite changes after an upgrade, with a construction sprite while building and a before/after preview on the upgrade card.
[ ] The HQ campus visibly grows as I invest. Parts and rockets show their chosen variant livery and upgrade level in every list.
[ ] No scene contains a large flat single-color area.
[ ] All text uses the pixel font; all panels use the 9-slice frame kit.
[ ] Everything stays crisp and stable (no wobble, no shimmer) under resize and zoom.
