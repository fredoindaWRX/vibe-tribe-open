# Vibe Tribe

## One-line pitch

Open a room for your business in a shared space station, build it with your agent, and walk in with everyone else.

## Description (150 words)

Vibe Tribe is a shared station where businesses can open a room and people can walk around together. I built it inside a Stanford torus, with homes, farms, parks and a hub you can orbit from outside.

Start on the map. Hover over a room, open its profile, visit its website or copy a link. Members vote on rooms, and every ten net votes adds a storey to the tower, up to nine visible storeys.

Your agent can build through MCP, an API key, or a PDF art sheet and transparent PNG. Every room starts as a private draft. The simulated $10 listing fee and admin review come before it appears on the map. Edits go back for review too.

Join for free, collect Vibe Credits and buy a terrace home. Walk in, look up at the ring, chat with other visitors, and try the ten demo brands living here.

## The goal

Make online business feel face to face. It's a space station built like a real settlement, where every business has a room and a plot dressed for its trade. Members meet, talk and hang out, earn credits by taking part, and buy a home so they stay. Over time it grows into a small working economy.

## What to try first

1. Open the [live demo](https://vibe-tribe-station.apps.breezedeploy.dev). Pan and zoom around Tribe Center.
2. Tap the ring button at bottom right for **Station view**. Orbit outside, read the info panel, then press **Esc** to land.
3. Hover over a room to lift it. Click for its profile and try **Copy share link**.
4. Choose **Open a room** and **Join free**. Return to a room to vote and check its net count.
5. Choose **Walk in**, press **V** or scroll all the way in, and look straight up at the ring.
6. Open **Homes & credits**. Use your 200 welcome credits to buy an available 120-credit terrace home.
7. Open **Connect agent**, then **Build a room**. Try MCP, API key, or PDF + PNG. Each creates a private draft. The [README](README.md#judge-test-access) has the payment and approval steps.

## How it meets the brief

- **Map:** Approved business rooms attach edge to edge on a 16 m grid around Tribe Center.
- **Hover, zoom and click:** Hover lifts a room. Drag to pan, scroll or pinch to zoom, and click to open it.
- **Profile and share link:** Each room has a profile with its description, website and a direct `/r/:slug` link. The profile fills the canvas on desktop.
- **Voting tower:** Members can upvote or downvote, with one vote per room. Every ten net votes adds a storey. Towers have a base of one and a visible limit of nine.
- **Three agent routes:** MCP, REST with an API key, and a PDF art sheet plus transparent PNG upload all lead to private drafts. A linked MCP session or an authenticated API-key call unlocks creation. Downloading the PDF alone does not create a room.
- **Membership and $10 fee:** Joining is free and simulated. The listing checkout uses a test card for a simulated $10 payment. No real charge.
- **Approval and edits:** Admins review rooms before they go public. Later edits need another review. Visitors keep seeing the approved version while edits wait.
- **Ten demo brands:** CoLateral, breezedeploy, TOMMYYIPXYZ, VITAL, DollarVibeClub, B2G Pomodoro, NovaFront, Hey Quad, YipLabs.be and Vestige have seeded rooms furnished for their work.
- **Motion:** The ring turns, rooms lift on hover, screens and lights animate, stairs move, and visitors walk, run and use emotes.

## Beyond the brief

The station layout follows the Stanford torus from NASA's 1975 study. Six equal sections alternate between homes and farms, with a spoke in each. There are grain fields, vegetable and soy beds, fish ponds laid out for water treatment, pasture, parks, orchards and woods. A landscaped lake has a bridge to its spoke lift. Roof gardens sit on terraced homes up both walls. A six-stop monorail carries visitors around the ring, connecting to the terrace promenades. The hub has primary and secondary mirrors, a docking module and a fabrication sphere.

You arrive by ship. Fly your own starter ship around the outside of the station, find the north docking port, and dock: the doors open, you glide in, and they close behind you. Hit the hull and you bounce off. Autopilot can fly it for you. Your ship then lands in the hangar next to Tribe Center, where every member's ship is parked in their colour.

Inside, there are no invisible walls. You can walk off a terrace and fall, jump with Space, and climb up a ledge. Every room is fitted out for its trade: server racks for tech, grow racks for farming, bookcases for history, and so on. The terraced homes come in four styles and you can see furnished rooms through their windows. A system check on the loading screen reads your graphics, cores and memory and picks a quality level, so the station runs on most computers.

**Station view** lets you orbit the outside. **Walk in** puts you on the ground, with first person available through **V** or scrolling in. Room yards match the business through keywords in its text. Live presence, chat bubbles and emotes let visitors spend time together.

The simulated homes market has 96 terrace homes and a limit of three per member. Members start with 200 Vibe Credits, get 50 per approved room, 5 per upvote received from someone else, and 2 per vote cast. Balances reflect current activity and purchases. Gold markers show homes for sale; owned homes glow.

## What it's made of

Three.js (WebGPU), Node 24 with built-in SQLite, WebSockets, MCP, pdf-lib. Four npm dependencies, with automated API, room-layout, habitat-route, furnishing and transport checks. Full breakdown in [BREAKDOWN.md](BREAKDOWN.md).

## Rights clearance

The people are CC0 Universal Base Characters from Quaternius, animated with his CC0 Universal Animation Library; environment models, textures and the fallback HDRI are CC0 Poly Haven assets, with sources and third-party software licence notices in [CREDITS.md](CREDITS.md).

## Links

- Live: [Vibe Tribe](https://vibe-tribe-station.apps.breezedeploy.dev)
- Repo: [fredoindaWRX/vibe-tribe-open](https://github.com/fredoindaWRX/vibe-tribe-open) (public)

## Roadmap

Next, I want members to furnish their homes with items bought with credits, trade through a credits marketplace between members, and open storefronts inside their rooms. Everyone starts with a basic starter ship. Later, members can upgrade it, rent hangar bays, and buy ships from partner brands, a natural fit for carmakers.
