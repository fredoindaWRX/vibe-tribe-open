# What Vibe Tribe is made of

A quick breakdown of the stack, the code, the art and who built what.

## The goal

A place online where business feels like it happens face to face. Vibe Tribe is a space station built like a real
civilization: a Stanford torus with homes, farms, parks and a business district. Every company gets a room and a plot
dressed for what it does, and members can walk over, sit down and talk business or just hang out. Taking part earns
Vibe Credits, and credits buy a home on the terraces, so people put down roots and stick around. Everyone flies in on
their own starter ship and parks it in the hangar, and later that grows into ship upgrades, hangar bays and partner
brands. The long-term aim is a working little economy where people meet, do business and live together, the way a real
space settlement would.

## The stack

| Layer | What it uses |
| --- | --- |
| 3D engine | three.js r187 with the WebGPU renderer (falls back to WebGL 2 on its own), loaded from jsDelivr through an import map. No build step, no bundler |
| Trees | ez-tree 1.1 (procedural trees, MIT), also from jsDelivr |
| Server | Node 24, plain `node:http`, no framework |
| Database | SQLite through Node's built-in `node:sqlite` |
| Live presence and chat | WebSockets (`ws`) for positions and chat, Server-Sent Events for world updates |
| Agent routes | Model Context Protocol server (`@modelcontextprotocol/sdk` + `zod`), a REST API with keys, and a PDF art sheet made with `pdf-lib` plus a transparent PNG upload |
| Hosting | BreezeDeploy (Nixpacks build, autoscale) |
| Code | GitHub, `fredoindaWRX/vibe-tribe` |

That's four npm dependencies in total. Everything else is the Node standard library.

## The code

**Browser (`public/js`)**
- `world.js`: the scene, camera modes (map, Station view, walk, flight), rooms, the hangar, ship arrival, habitat routes and future-plot placement, and quality levels.
- `station.js`: the Stanford torus habitat, glass arch, ribs, spokes, generated terrace-home shells and ten roof and entrance silhouettes for room pods.
- `roof-gardens.js`: seeded planter beds, foliage and flower pockets fitted to actual roof footprints, excluding upper homes and keeping a walking aisle.
- `waterways.js`: the Grain Gardens lake, banks, bridge, shoreline planting and animated water surface.
- `monorail.js`: the continuous ring track, six stations and a visible passenger car with wrapped travel coordinates.
- `ring.js`: bends flat ground onto the ring, so the world is built flat and shown curved.
- `eco.js`: the ecosystem. Six sections alternating homes and farms, the land zones (farm, orchard, wetland, pasture, forest, meadow) and the trade themes for room yards.
- `hub.js`: primary and secondary mirrors, docking module, fabrication sphere.
- `hub-interior.js`: the axial concourse and four business chambers; `spoke-transit.js` and `transit.js`: six passenger lifts and the North Dock ramp, bridge, hangar landing and cargo lift.
- `habitat-routes.js`: five spoke-base valley crossings, twelve switchback routes up four terrace levels, and continuous promenades on both walls. The first sector uses its existing street connection to keep the business core open.
- `future-plots.js`: eighteen seeded “Coming Soon” scenery pads, three per sector, with 2.4m-wide paver links to a promenade or a closer valley crossing. They add no room, listing or business records, and are hidden when a real room pod occupies the same space.
- `home-surfaces.js` and `home-interiors.js`: physical floors, ceilings and walls for generated homes, plus pooled CC0 furniture assets for homes near the walking avatar.
- `ships.js`: the member ships and the docking bay doors.
- `interiors.js`: room fit-outs for ten trades.
- `districts.js`: named trade streets and suggested business placement; `room-layout.js`: measured furniture footprints, wall clearance and walkable center aisles.
- `walk.js`: walking, running, jumping, climbing, falling, sitting, emotes, minimap.
- `syscheck.js`: the hardware check on the loading screen.
- `main.js`: UI, profiles, voting, dashboard, homes market.
- `homes-catalog.js`: the 96 homes for sale, shared with the server.

The December 5 handoff pass adds lit district signs, screen-to-profile actions, camera tally switches and trade-station cues. Furniture is grounded from its actual model bounds; tabletop items stay with their supporting furniture, and wall fixtures fit around the resulting layout. Imported bench, crate and plant kits are separated into usable props instead of displaying all their spare parts. Warm interior lights, wood grain, panel hardware and trade labels add detail without changing the ten businesses' themes.

Every building has finished indoor flooring. Legacy grass, paver and cobble selections render as walnut, tile or oak inside the pod; landscaping stays in the yard. Room visits arrive in the clear center aisle, facing into the room.

The terrace houses now expose real dimensions and walkable interior surfaces. Pooled Poly Haven CC0 furniture is fitted to up to 24 homes near the walking avatar (8 on Low), with six room layouts and clear doorways. Distant interiors are omitted until approached. The home market's Visit button takes you to the entrance; Station view's Explore habitat button starts at the garden overlook.

The current center-of-station pass gives the North Dock a walkable ramp and bridge, a hangar landing and a cargo lift into the axial hub. Six spoke lifts connect the torus to its four-chamber concourse. The ten seed pods use distinct roof and entrance silhouettes with a muted titanium panel finish. The scene has no spinning planet: in Station view, pointer-drag orbits the station manually through 360° and the wheel zooms. In walk mode, press E to use a marked lift or interact with a nearby room.

The habitat routes join the lower valley to both terrace walls. Each of six sectors has a four-level switchback route on each wall, tied into river crossings and continuous terrace-front promenades. The 18 seeded “Coming Soon” pads sit outside the business core and river avoidance band. Each has a short paver approach; locations occupied by real room pods or the lake suppress the scenery.

The Grain Gardens lake replaces overlapping crop and pond scenery. A bridge keeps its valley crossing and spoke lift reachable. Water motion is an animated surface effect; no fluid solver runs in the browser. The Ring line sits above the south river with six platforms connected to the first terrace promenade. Press E at a stop to choose a destination. The car is called to the boarding stop immediately, then travels visibly along the shorter ring arc and disembarks the rider on a level promenade.

**Server (`server.mjs`, `src/`)**
- `rooms.mjs` (drafts, review, approval, edits, votes), `members.mjs`, `homes.mjs` (Vibe Credits and the market), `mcp.mjs`, `pdf.mjs`, `png.mjs`, `presence.mjs`, `grid.mjs` (rooms always touch an edge), `seed.mjs` (the ten demo brands).

**Tests**
- `npm test`: 118 end-to-end checks (membership, email/password sign-in, sign-in throttling, session-only password changes, all three agent routes, privacy of drafts, $10 checkout, admin approval, re-review of edits, votes, presence).
- `tests/homes_check.mjs`: 7 checks on credits and buying homes.
- `npm run test:layout`: 8 checks for rotated furniture footprints, clear aisles, deterministic placement and explicit reporting when a floor plan cannot fit.
- `node tests/transit_check.mjs`: focused North Dock and axial-hub route checks.
- `node tests/habitat_routes_check.mjs`: terrace-route continuity, wraparound, headroom, North Dock landing alignment and rail clearance.
- `node tests/future_plots_check.mjs`: seeded sector distribution, promenade links, route clearance, exclusions, signed blockers and disposal.
- `npm run test:habitat`: route and future-plot checks, home floors and ceilings, stacked levels, furniture transforms, roof planter bounds and ring-seam collisions, lake crossings, and monorail travel.
- `tests/judge_check.mjs`: the judge path against any URL.
- `tests/ui_check.py`: real-browser checks with Playwright.

## The art

| What | Where it comes from | Licence |
| --- | --- | --- |
| 65 furniture, prop and plant models | Poly Haven | CC0 |
| 29 ground and floor texture sets (1K in the repo, 2K and 4K fetched at build) | Poly Haven | CC0 |
| Sky light (Kloofendal partly cloudy HDRI) | Poly Haven | CC0 |
| People (Universal Base Characters + Universal Animation Library) | Quaternius | CC0 |
| Station hull, glass arch, terraces, homes, pods, hub, mirrors, ships, bay doors, hangar, room interiors, screens, signs | Made in code for this project (geometry, materials and canvas-painted textures) | Ours |

Every source is listed in [CREDITS.md](CREDITS.md) with the licence files in `LICENSES/`. Nothing comes from an existing game.

## Performance notes

- **Instancing and culling:** homes, furniture and vegetation use instancing. Habitat and business-belt trees are batched by kind into eight spatial arcs with frustum culling; future-plot signs share one texture and one geometry batch, readable from either side. These reduce submitted scene work but do not establish an FPS result.
- **Smaller models:** they're compressed with meshopt (79 MB down to 39 MB).
- **Quality levels:** Low, Medium, High and Ultra change resolution, shadows and texture size. The starting quality also sets habitat density. The loading screen picks one from your graphics card, cores, memory and screen. If the frame rate still drops, it steps down on its own; later changes preserve the generated neighborhood layout. FPS sampling starts with the render loop rather than including the initial asset-loading time.
- **Big textures:** 2K and 4K textures load only on High and Ultra, and they're fetched at build so the upload stays small.
- **Low-tier texture memory:** model and ground images use 512 px textures on Low. Resizing releases the old GPU storage, and the loaded original images return when graphics quality is raised. The starfield is capped at 4096 by 2048 pixels on every tier.
- **Post-processing lifetime:** map and perspective views reuse their own camera-type-specific lighting graphs. Changing post-processing quality disposes the old passes, bloom buffers and ambient-occlusion resources; shadow-map storage is rebuilt at the selected resolution.
- **Plant packs:** seven Poly Haven plant packs use one complete, grounded variant per placement. For example, the grass model uses a 637-triangle clump instead of repeating all 17 alternatives. Quantized mesh positions are expanded before changing their origin so compressed coordinates cannot overflow.
- **Room details:** each mainframe's 28 LEDs share one mesh and update six times per second. Hidden or distant screen animations skip redraws. The occupied room shares two practical lights; lights are not allocated per building.
- **Foliage and finishes:** a lower leaf cutout threshold preserves the canopy as texture mipmaps shrink in the distance; the existing wind animation remains active. The terrace homes use warm plaster with surface relief, masonry retaining walls and denser trailing greenery. Roof beds and small foliage are instanced by ring arc; flower models are scaled to fit each pocket. Broad amber glazing and subtle interior haze soften distant terraces.
- **Stable updates:** ordinary votes reuse the room when its visible storey count stays the same. Room-owned screens, logo panels and mainframes release their resources when replaced.
- **FPS status:** instancing, merged route geometry and frustum culling reduce scene work, but no current tier-by-tier FPS benchmark is recorded here.

## Who built what

- **Wilfredo Santos (owner):** the idea, the design direction, and every call on look and feel. That covers the ring as a civilization, the plots by trade, the homes and currency, arriving by ship, and the quality bar.
- **Claude (Anthropic):** most of the code, including the world, ring, ecosystem, walking, flight and docking, server, tests and deploys.
- **Astra (OpenAI Codex):** `hub.js`, `ships.js` and `interiors.js`, plus the README, the submission text and the judge QA runs. The final pass used three GPT-6 Luna agents at max reasoning for districts, interactions and independent QA, with Astra integrating furniture placement and deployment.
- **Claude Haiku helpers:** furnished the demo rooms and audited the licences and the rules.
- **Manus:** an outside review of the live demo.
