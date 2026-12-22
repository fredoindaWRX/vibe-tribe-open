# Vibe Tribe

What it is made of, layer by layer and asset by asset: [BREAKDOWN.md](BREAKDOWN.md).

A shared world inside a Stanford-torus ring habitat, where any business can open a room. Tribe Center
anchors a 16 m grid; rooms that an admin approves attach edge to edge. Members build through an AI agent
(MCP), a REST API key, or a printable art sheet and transparent PNG. Membership and the $10 listing fee
are simulated.

Live demo: [vibe-tribe-station.apps.breezedeploy.dev](https://vibe-tribe-station.apps.breezedeploy.dev).
The server/client contract is in [SPEC.md](SPEC.md). Asset sources and licences are in [CREDITS.md](CREDITS.md)
and [LICENSES/](LICENSES/).

## Run your own multiplayer server

This repository does not include a shared multiplayer server. Each copy you run is its own station:
everyone who opens your server's address shares the same map, presence and chat, and nobody else's.

- **Just you:** follow [Setup](#setup) and open `http://127.0.0.1:8800`.
- **With other people:** host it somewhere they can reach, over HTTPS, and set these in `.env` or in the
  host's environment. Replace the placeholder with your own address:

  ```dotenv
  HOST=0.0.0.0
  PORT=8080
  PUBLIC_URL=https://your-server.example.com
  ```

  Visitors open that address in a browser. The page connects back to the server it came from (`/ws`), so
  there is no server address to change in the client. Your host or proxy must allow WebSockets.

Keep `.env` and `data/` private: they hold your admin code, signing secret and members' data.

## Judge quick tour

1. Open the [live demo](https://vibe-tribe-station.apps.breezedeploy.dev). Drag to pan the map and scroll or
   pinch to zoom. The ten demo brands already have rooms around Tribe Center.
2. Choose **Station view**, the ring button at bottom right. Drag to orbit outside the station, zoom out
   to see the hub, and read the station info panel. Press **Esc** to return to the map.
3. Hover over a room to lift it, then click it. Its profile fills the canvas on desktop. Try **Copy share
   link** and open the link to return directly to that room.
4. Choose **Open a room**, enter a name and **Join free**, then return to a room's profile to **Upvote** or
   **Downvote**. Watch the net count; each ten net votes adds a storey, up to nine visible storeys.
5. Choose **Walk in** or **Walk to this room**. Walk with WASD, drag to look, then press **V** or scroll
   all the way in for first person. Press **E** near a screen to open the business profile, near a seat to
   sit, or at a trade station to use it. Cameras have switchable tally lights; the quiet room starts a
   25-minute focus timer. Look straight up at the land curving overhead.
6. In the dashboard, open **Homes & credits**. You start with 200 Vibe Credits. Pick an available
   120-credit terrace home and buy it, then find its marker on the ring. No real money changes hands.
7. Open **Connect agent**, then **Build a room**. Try MCP, an API key, or the PDF + transparent PNG route.
   Connect through MCP or an authenticated API-key call first. Each route makes a private draft under
   **My rooms**. The [judge test access](#judge-test-access) steps cover the simulated $10 fee and approval.

## Setup

Needs Node 24+ (uses `node:sqlite`). The app runs without a build step.

```bash
npm install
npm start
```

`npm install` runs the `postinstall` script, `tools/slim.mjs`, which removes unused dependency builds
and sources. To fetch the optional 2K/4K ground textures, run `npm run build` before starting the app.
That command downloads assets from Poly Haven; without them, the client falls back to the bundled 1K set.

Open `http://127.0.0.1:8800`. Dependencies: `@modelcontextprotocol/sdk`, `zod`, `pdf-lib`, `ws`.

Settings come from `.env`, using plain `KEY=VALUE` lines. Real environment variables take precedence.
Put comments on their own lines; the loader does not strip inline comments from values.

| Variable | Default / use |
| --- | --- |
| `PORT` | `8800`; HTTP and MCP port. |
| `HOST` | `127.0.0.1`; use `0.0.0.0` on a hosted service. |
| `PUBLIC_URL` | `http://127.0.0.1:<PORT>`; public origin used for MCP and signed PDF links. |
| `ADMIN_CODE` | Generated on first start if missing; grants admin access when joining. Give it to judges privately. |
| `SIGNING_SECRET` | Generated on first start if missing; signs room PDF links. Keep it stable across restarts. |
| `DATA_DIR` | `data/` in the project; holds the SQLite database and uploads. |

Missing secrets are written to `.env` when that file is writable. Keep them out of source control.
Optional overrides: `DB_PATH` (default `<DATA_DIR>/tribe.db`) and `ENV_FILE` (default `.env` in the project).

- Data: `data/tribe.db`; PNG uploads: `data/uploads/`, served at `/uploads/<file>`.
- The 10 demo rooms are seeded automatically when the database has no rooms.
  `node src/seed.mjs --reset` deletes and re-inserts seed rooms; other rooms are untouched.
- Static client: `public/`. Share links at `/r/:slug` serve `public/index.html`.

## Deploy on BreezeDeploy

BreezeDeploy is the hackathon's official deployment partner. Add its MCP server to your MCP client:

```json
{
  "mcpServers": {
    "breezedeploy": {
      "command": "npx",
      "args": ["-y", "breezedeploy-mcp"],
      "env": {
        "CONTROL_PLANE_URL": "https://panel.breezedeploy.dev",
        "CONTROL_PLANE_API_KEY": "<your private BreezeDeploy API key>"
      }
    }
  }
}
```

Use its `deploy_source` tool with this project's source. Build with Nixpacks, without a Dockerfile;
start with `npm start` and expose port `8080`.

The deployment image has a **100 MB limit**. Models use meshopt compression, and `npm install` runs the
postinstall dependency cleanup. Exclude `tests/`, `public/assets/tex2k/` and `public/assets/tex4k/` from
the source upload. Fetch the HD textures on the build host with `npm run build`; do not bundle local HD
copies in the upload. The browser falls back to bundled 1K textures when an HD file is unavailable.

Set these application environment variables:

```dotenv
HOST=0.0.0.0
PORT=8080
PUBLIC_URL=https://your-server.example.com
```

Set `ADMIN_CODE` and `SIGNING_SECRET` privately in the deployment's environment too. They must be the
values for that deployment, not assumed to match a local `.env`.

The free autoscale mode scales to zero. Its local SQLite file and uploads are not persistent across cold
starts, so accounts, keys and submitted rooms can be lost; demo rooms are seeded again on an empty database.
Always-on needs a paid plan. For durable data, use a host with persistent storage for `DATA_DIR`.

## Judge test access

Start at the [live demo](https://vibe-tribe-station.apps.breezedeploy.dev). A judge can create a fresh member
without a password or invitation; membership is simulated and free.

1. Choose **Open a room**, enter **Your name or business**, then **Join free**. Add an email and password to sign back in on another device. Guests can add these later from their dashboard. Password reset by email is not available yet.
2. Open **Connect agent**. For MCP, copy the server URL and the 8-character link code. Add
   `https://vibe-tribe-station.apps.breezedeploy.dev/mcp` as a Streamable HTTP server, then call
   `link_account {"code":"<your code>"}`. The code changes after use. Call `get_room_template`, then
   `create_room_draft {"name":"Judge MCP room"}` to create a private draft.
3. For the API route, select **Create API key**, save the key when it is shown, and send the authenticated
   room-creation request below. Creating a key alone does not unlock the routes; using it does.
4. For the PDF check, open **Build a room** and choose **Download art-sheet PDF**. Existing drafts also have
   **Room brief PDF** under **My rooms**. Downloading a PDF supplies the brief; it does not create a draft.
5. For the image route, use **PDF + PNG route: upload your room art** in **Build a room**. Enter a room name,
   drop a transparent PNG, then choose **Create private draft**. Use a PNG with transparent pixels, at most
   4 MB and 2048 px in either dimension. Connect over MCP or an API key first to unlock this form.
6. Check **My rooms**: each new room is a **Private draft**, absent from the public map and `/api/world`.
   For one room, choose **Pay $10 listing**, use test card `4242 4242 4242 4242`, choose **Pay $10.00**, then
   **Submit for review**. No real payment is taken. The room stays private while in review.
7. Open a separate browser profile for the admin. Choose **Open a room**, expand **Judge or admin? Add the
   admin code**, and join with the code supplied privately by the owner. In **Admin**, select **submitted**,
   then **Approve · auto place** or **Approve · pick a lot**. The approved room appears on the map and in
   `/api/world`; the other drafts remain private.

The three creation routes are MCP, API key, and PDF + PNG. The four judged checks cover MCP, API key,
PDF download, and transparent PNG upload.

## Routes for agents

New members are **locked**: draft creation returns `403 connect_agent_first` until the first authenticated
API-key call or successful MCP connection. `POST /api/join {"name":"Judge"}` returns a session token
(`vts_...`); send it as `Authorization: Bearer <token>` for session endpoints. `GET /api/me` returns the
member's rooms, connection state, `mcp_url`, `api_url` and current `link_code`.

### 1. MCP (Streamable HTTP, stateful sessions)

URL: `https://vibe-tribe-station.apps.breezedeploy.dev/mcp` (locally: `http://127.0.0.1:8800/mcp`).

- Add the URL as a Streamable HTTP server in an MCP client.
- Call `link_account {code}` with the dashboard's link code, or connect using the header
  `Authorization: Bearer vtk_...`.
- Tools: `link_account`, `whoami`, `get_room_template`, `create_room_draft`, `update_room_draft`,
  `list_my_rooms`, `upload_room_image`, `get_room_brief_pdf`, `pay_listing_fee`, `submit_for_review`.
- `get_room_brief_pdf {id}` returns a signed download URL valid for one hour.

### 2. REST API with a key

Create a key in **Connect agent**, or call `POST /api/keys` using the session token. The complete key is
shown once. These examples use Bash/curl; replace the key and `r_xxx` with your returned values.

```bash
BASE=https://vibe-tribe-station.apps.breezedeploy.dev
KEY=vtk_your_key

curl "$BASE/api/v1/template"

curl -X POST "$BASE/api/v1/rooms" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"name":"Lumen Bakery","tagline":"Bread at dawn.","url":"https://example.com","icon":"leaf",
       "floor":"oak","walls":"wood","sign":"Lumen","screen":"Fresh at 6",
       "props":[{"type":"screen","x":0,"z":-6},{"type":"neon_sign","x":4,"z":-6,"text":"OPEN"}]}'

curl -X PUT "$BASE/api/v1/rooms/r_xxx/art" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: image/png" --data-binary @room.png
curl -X PUT "$BASE/api/v1/rooms/r_xxx/logo" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d '{"png_base64":"iVBORw0..."}'

curl -o brief.pdf "$BASE/api/v1/rooms/r_xxx/brief.pdf" -H "Authorization: Bearer $KEY"

curl -X POST "$BASE/api/v1/rooms/r_xxx/checkout" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -d '{"card_number":"4242 4242 4242 4242"}'
curl -X POST "$BASE/api/v1/rooms/r_xxx/submit" -H "Authorization: Bearer $KEY"
```

Also: `GET /api/v1/rooms`, `GET|PATCH|DELETE /api/v1/rooms/:id`. Errors are
`{ "error": "<code>", "message": "..." }`.

### 3. PDF + PNG (web)

- `GET /api/brief.pdf` — public, generic two-page art sheet: footprint, view, light, palette, lists, rules,
  example agent brief and submission instructions.
- `POST /api/pdf-route` (connected member's session) with
  `{name, tagline?, url?, icon?, colors?, png_base64}` — creates a private draft via `pdf`, with its PNG as `art`.

The PNG must support transparency (color type 4/6 or a `tRNS` chunk), be at most 4 MB, and at most 2048 px
in either dimension. The web uploader also checks that the image contains transparent pixels.

## Review and edits

Paid drafts can be submitted for review. Edits to an approved room (PATCH or image upload) go into a
pending copy. Visitors keep seeing the approved version until an admin approves the edits; no second fee.

Admin API calls use an admin session token. Join with
`POST /api/join {"name":"Admin","admin_code":"<privately supplied code>"}`.

- `GET /api/admin/rooms?status=submitted|draft|approved|rejected|all` (submitted includes pending edits).
- `POST /api/admin/rooms/:id/approve {cell?}` — without a cell, picks the open slot nearest the origin.
- `POST /api/admin/rooms/:id/reject {note}` — returns the room for changes.
- `DELETE /api/admin/rooms/:id` — removes a room, including a live room.

## Inside the station

The world follows the six-section layout of the Stanford torus from NASA's 1975 summer study. Three
housing sections alternate with three farming sections, with a spoke in each. Farm areas show grain
fields, vegetable and soy beds, fish ponds laid out for water treatment, and animal pasture. Housing
areas have parks, fruit orchards and woods. Terraced homes with roof gardens climb both walls.

Grain Gardens has a landscaped lake with animated ripples, a shoreline walk and a bridge to its spoke
lift. The elevated **Ring line** follows the south river around the whole habitat. Reach a station from
the first terrace promenade, press **E** (or the touch action button), and choose one of the other five
neighborhoods. The visible train carries you along the ring and leaves you on the destination promenade.
Boarding calls the car to your stop immediately; travel between stops is continuous.

Roof planting uses bounded raised beds with clear aisles and space around upper-storey homes. Warm
masonry, trailing greenery and broader amber roof glazing give the interior a garden-city character.

The hub has primary and secondary mirrors, a docking module and a fabrication sphere. Use **Station
view**, the ring button at bottom right, to orbit outside and read the info panel. Drag to orbit, scroll
to zoom, and press **Esc** to return. In walk mode, the floor curves up overhead as you travel around the ring.

Room yards match their trade. The sector rules in `public/js/eco.js` match keywords in room text, so a
media studio gets cameras and floodlights while a farm gets crop rows. The ten demo rooms also have
furniture chosen for their businesses. Hover lifts a room; click to open its profile across the canvas
on desktop, visit its website or copy its share link.

Members can **Upvote** or **Downvote** an approved room. Each member has one vote per room; pressing the
same button again clears it. The tower count is `1 + max(0, floor((upvotes - downvotes) / 10))`. It never
falls below its base storey, and the visible tower is capped at nine storeys.

Avatars are clay-style people built on Quaternius's CC0 Universal Base Characters, animated with his CC0 Universal Animation Library. Environment models and
textures come from CC0 Poly Haven assets, including the replacement fallback HDRI. Models use meshopt
compression. Sources, conversion details and software licences are in [CREDITS.md](CREDITS.md).

## Homes & credits

Open **Homes & credits** in the member dashboard to see your balance and buy a terrace home. Vibe
Credits and home purchases are simulated; there is no real payment or cash value.

| Activity | Credits |
| --- | ---: |
| Join | 200 |
| Each approved room you own | 50 |
| Each upvote your rooms receive from another member | 5 |
| Each vote you have cast | 2 |

The balance is calculated from current activity minus home purchases. Clearing a vote removes its
credit contribution; voting repeatedly does not stack rewards. Self-upvotes do not earn received-upvote
credits.

There are 96 homes across the three housing sections, on terraces up both walls. Prices are 120, 160,
200 or 260 credits by terrace level. Each member can own at most three. Gold markers mean a home is for
sale; owned homes glow, and your own markers use your colour.

## Walk inside

Choose **Walk in**, **Walk inside** on Tribe Center, or **Walk to this room** on a room's profile.

- WASD or arrows to walk, Shift to run, drag to look, scroll to zoom. On phones: joystick and drag.
- Press **V** or scroll all the way in for first person, then drag to look straight up. Press **V** again
  or scroll out to return to third person.
- The round minimap shows nearby people and rooms. **M** or a tap opens the full map; tap a room to travel.
- **E** at an office chair or bar stool starts a 25-minute focus session. Sofas and benches are for hanging
  out. **E** at a room's mainframe opens its profile.
- At Tribe Center, **E** at the stairwell rides the moving stairs to the lookout gallery. Wait on a landing
  for the next flight; **E** at the top comes back down.
- At an open lot's sign, **E** opens the dashboard to claim a room.
- Chat appears as speech bubbles. Emotes: wave, cheer, nod, dance. Other visitors appear live over `/ws`.

### Station sound

The speaker button in the walk bar mutes or enables all station sound. Open the adjacent **Sound
settings** button for the **Light music** switch, **Master volume**, and independent **Ambience**,
**Music** and **Sound effects** levels. The defaults are 55% master, 100% ambience, 34% music and
60% effects. These settings are remembered independently in this browser. Turning music off keeps
nearby ambience and interaction sounds available; adjusting a channel preserves global mute.

The original, browser-generated **Windowlight** score plays at 76 BPM, with eight chord voicings,
a soft melody and stereo echoes. One audio engine handles the score and all cues. Footsteps follow
actual ground movement and alternate sides, with faster pacing when running; walls, seats and transit
do not generate steps. Entering the station, seating, kicking the football, jumping, landing, using
objects, greeting residents, focus sessions, completed actions and train/lift travel have distinct cues.
Departures sound only when a ride starts. The food court, gardens and ponds keep their nearby crowd,
birds and water sounds; these fade out during rides while music and effects continue. All audio is
synthesized locally, with no audio-file downloads.

Audio begins after a click, tap or key press. Leaving walk mode or hiding the tab silences it. After
returning to a suspended tab, interact once to resume. Browsers without Web Audio can still explore the
station. The sound settings work with a keyboard; Escape closes the panel and returns focus to its button.

### Station readiness

The loader stays at **Opening the station…** until the initialized world finishes rendering. **Walk in**
becomes available after that frame and the following animation frame. A renderer initialization or
first-frame failure presents **Reload station** instead of reporting Ready.

## Public and realtime

- `GET /api/world`, `GET /api/rooms/:slug`, `GET /api/health`.
- `POST /api/rooms/:slug/vote {value}` (member session): `1` up, `-1` down, `0` clear.
- `GET /api/events` — SSE, `event: world` with `{type: "approved"|"updated"|"removed"|"votes", room}`;
  heartbeat every 20 seconds.
- `WS /ws` — presence (`hello`, `pos`, `chat`); last 30 chat lines in `welcome.chat`.

## Tests

Against an already running server:

```bash
node tests/judge_check.mjs http://127.0.0.1:8800
# Or: node tests/judge_check.mjs <url>
```

The judge check prints PASS/FAIL for membership, MCP, API-key draft creation, PDF download, transparent
PNG submission, draft privacy and admin approval. It creates test accounts and leaves one approved test
room plus two private drafts for inspection. It does not start or stop a server. Admin approval needs the
target deployment's admin code. The script reads `ADMIN_CODE` from the process environment; for loopback
URLs only, it also accepts the project's `.env`. Remote runs require an explicit `ADMIN_CODE` environment
variable. Supply that value privately.

```bash
npm test
```

The full integration suite starts an isolated server on a spare port with a temporary data directory,
then stops that child server when done. It covers joining, connection locks, API/MCP drafts, signed PDFs,
PNG validation, checkout, approval, placement, SSE, pending edits and WebSocket presence.

```bash
npm run test:audio
```

The two audio suites use a simulated Web Audio graph to verify lazy activation, independent master
and channel levels, saved preferences from both implementations, Windowlight's original notes,
interaction cues, unavailable audio/storage, rejected browser promises, hidden-tab silence, bounded
scheduling and disposal. These checks do not replace listening to the final mix on a real device.

Browser component checks require Python Playwright and a Chromium browser:

```bash
python tests/audio_ui_check.py
python tests/startup_ui_check.py --lifecycle-only
```

The audio test uses the real HTML, CSS, controls and audio engine with a small walk-state fixture.
It checks desktop and mobile layouts, keyboard use, all four sliders, mute, stored preferences and
live gain. Pass `--channel msedge` on Windows or `--browser /path/to/chromium` to choose a browser.
The startup lifecycle test uses the production readiness code with controlled render completion;
it verifies ordering and failure recovery without loading the 3D world. `TRIBE_BROWSER` selects its
browser executable. For the complete rendered-station and movement check, run
`python tests/startup_ui_check.py` from a checkout containing `public/assets`. Both modes isolate
their test state; the full-scene mode starts and stops its own temporary server.

```bash
node tests/homes_check.mjs
```

The homes check starts a temporary server on port 8871 with a fresh database. Its seven assertions cover
96 public homes, the 200-credit welcome balance, buying a 120-credit home, insufficient funds, duplicate
ownership, anonymous purchase rejection and the public owner name. It stops its child server with
`srv.kill()` at the end. It runs from any checkout location. Do not run either isolated suite during a
session that prohibits starting or killing processes.

Browser check (requires `pip install playwright` and Edge): `python tests/ui_check.py [base_url]`.
It drives desktop and phone views through map profiles, room creation, payment, review, edits, share links,
walking, chat and presence, then deletes its test rooms.
