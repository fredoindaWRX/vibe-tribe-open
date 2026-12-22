# Vibe Tribe — contract between server and client

A world where any business can open a room. Tribe Center (a glass HQ with an arched entry) sits in the
middle of a square grid; admin-approved rooms attach edge-to-edge and the city grows outward.

- Server: Node 24 or newer, `server.mjs` (+ modules in `src/`), `node:sqlite` (file `data/tribe.db`), deps only:
  `@modelcontextprotocol/sdk`, `zod`, `pdf-lib`, `ws`. Listens on `PORT` (default 8800), host 127.0.0.1.
- Public URL (env `PUBLIC_URL`, default `http://127.0.0.1:8800`): live demo is
  `https://vibe-tribe-station.apps.breezedeploy.dev` on BreezeDeploy.
- Static client: `public/` (index.html + assets). `/r/:slug` serves `public/index.html` too (share links).
- Uploads saved to `data/uploads/<random>.png`, served at `/uploads/<file>`.
- All JSON errors: `{ "error": "<code>", "message": "<human text>" }` with a proper status.

## Grid
- `CELL = 16` metres. Cell (x, z) covers world `[x*16, x*16+16] × [z*16, z*16+16]`.
- Tribe Center occupies cells x ∈ [-1, 0], z ∈ [-1, 0] (a 2×2 block, world −16..16). Eight cells touch it.
- Open slot = a free cell sharing an edge with Tribe Center or with an approved room.
- Seed layout (from the brief): CoLateral (-1,-2), breezedeploy (0,-2), VITAL (1,-1), NovaFront (1,0),
  DollarVibeClub (0,1), B2G Pomodoro (-1,1), TOMMYYIPXYZ (-2,0), Hey Quad (-2,-1) touch the plaza;
  YipLabs.be (-1,2) joins B2G's lower edge; Vestige (1,-2) connects to breezedeploy and VITAL.

## Edits after approval
"Future edits go through the same review. Visitors keep seeing the last approved version."
- PATCH / image upload on an approved room writes to `pending` (a full room copy), sets `has_pending: true`
  and `pending_paid: true` (listing fee is one-time). Public endpoints keep serving the approved fields.
- `POST …/submit` on an approved room with pending → `pending_status: "submitted"`; it shows in the admin queue.
- Admin approve applies pending over the live room (cell unchanged) and broadcasts `updated`; reject keeps
  the live room and sets `pending_status: "rejected"` + note. Owner/admin GET returns `pending` too.
- On approval with no cell given, pick the open slot whose centre is nearest the origin; ties: smaller
  angle measured clockwise from +z (front). An admin may pass `{cell:{x,z}}` if it is an open slot.

## Room template (identical through MCP, the API and the art-sheet PDF)
`GET /api/v1/template` (no auth) returns this object; `src/template.mjs` exports it.
```json
{
  "footprint": { "shape": "square", "size_m": 16, "clear_edge_m": 1, "local_range": [-7, 7] },
  "view": { "projection": "isometric 2:1 (floor edges run 2 px across for 1 px up)", "light": "upper left" },
  "palette": { "canvas": "#10151D", "outline": "#F4F1E9", "signs": "#F2C06B", "screens": "#72C6BD", "shadows": "#566675" },
  "floors": ["oak", "walnut", "marble", "terrazzo", "concrete", "pavers", "planks", "cobble", "grass"],
  "walls": ["none", "glass", "tile", "wood", "concrete"],
  "props": ["screen", "play_sign", "on_air_sign", "neon_sign", "camera", "desk", "office_chair", "laptop",
            "desk_lamp", "sofa", "sofa_large", "lounge_chair", "coffee_table", "ottoman", "side_table",
            "bar_stool", "round_table", "plant", "plant_large", "coffee_cart", "bench", "barrel", "crate",
            "lantern", "street_lamp", "logo_stand"],
  "icons": ["layers", "rocket", "camera", "dumbbell", "tiles", "stopwatch", "easel", "phone", "laptop", "column",
            "spark", "chat", "bag", "music", "book", "leaf", "code", "heart"],
  "limits": { "props_max": 40, "text_max": 40, "png_max_bytes": 4194304, "png_max_px": 2048 },
  "rules": [
    "Every room gets one mainframe (added automatically) — visitors open the full profile from it.",
    "Props sit inside local x,z in [-7, 7] metres; rot in degrees; scale 0.5–2.",
    "Images must be transparent PNG (RGBA or a tRNS chunk). 'art' is an isometric picture of the whole room drawn at the view above; 'logo' is a square brand mark."
  ]
}
```

### Room object (what the client renders)
```json
{
  "id": "r_xxx", "slug": "breezedeploy", "name": "breezedeploy", "tagline": "Deploy a web app from a chat command.",
  "description": "", "url": "https://breezedeploy.dev", "icon": "rocket",
  "colors": { "primary": "#F2C06B", "accent": "#72C6BD" },
  "floor": "concrete", "walls": "glass",
  "props": [ { "type": "screen", "x": -4, "z": -5, "rot": 0, "scale": 1, "text": "ON AIR" } ],
  "sign": "breezedeploy", "screen": "Deploy from chat",
  "logo": "/uploads/abc.png" | null, "art": "/uploads/def.png" | null,
  "status": "draft|submitted|approved|rejected", "paid": false, "via": "mcp|api|pdf|seed",
  "owner": { "id": "m_xxx", "name": "Tommy" }, "cell": { "x": 0, "z": 3 } | null,
  "created_at": 0, "updated_at": 0, "approved_at": 0 | null, "review_note": ""
}
```
Validation: name 1–40, tagline ≤ 90, description ≤ 600, url must be https:// (or empty), colors `#RRGGBB`,
floor/walls/icon/prop types from the template lists, props ≤ 40, prop text ≤ 40, x/z clamped to [-7,7].
Slug from name, unique (append -2, -3…).
Optional public profile fields (the brief's profile): story ≤ 1200, audience ≤ 200, problem ≤ 300, price ≤ 80,
location ≤ 80, traction ≤ 80 (a user or sales count) with traction_date `YYYY-MM-DD`, featured ≤ 4 `{title ≤ 60, url?}`
(url https://), contact = email or https:// link. Accepted on create and PATCH through MCP, the API key and the web
profile editor; on a live room they go through review like any other edit.

## Members, sessions, keys (membership is simulated and free)
- `POST /api/join {name, email?, password?, admin_code?}` → `{ member, token }`. `token` (prefix `vts_`) is a session
  bearer for the web app. `admin_code` equal to env `ADMIN_CODE` makes the member an admin.
- Email and password are optional together; a password requires a valid email and 8–200 characters. Email sign-in is case-insensitive and password-enabled accounts cannot share an email. Passwords are salted scrypt hashes.
- `POST /api/login {email, password}` → `{member, token}`; invalid credentials return 401, repeated failures return 429.
- `POST /api/me/password {email, password}` (web session only; API keys are refused) adds or changes sign-in credentials. Public member data includes `has_password`; password hashes are never returned. Password reset by email is not implemented.
- `GET /api/me` (session) → `{ member, rooms: [mine], keys: [{id, prefix, created_at, last_used_at}],
  mcp_url: PUBLIC_URL + "/mcp", link_code }`.
  member = `{ id, name, is_admin, connected_at, connected_via: "mcp"|"api"|null }`.
- `POST /api/keys` (session) → `{ id, key }` shown once; key prefix `vtk_`, stored as sha256. `DELETE /api/keys/:id`.
- `link_code`: 8 chars (A–Z, 2–9), per member, regenerated after it is used.
- Connection: the first successful call authenticated by an API key, or a successful MCP `link_account` /
  API-key MCP call, sets `connected_at` and `connected_via`.
- **Routes unlock after a real connection**: until `connected_at` is set, every draft-creating endpoint
  (API, MCP, and the web PDF route) returns 403 `connect_agent_first`… except the call that itself makes the
  connection (an API-key request counts as connected before it runs).

## REST v1 (Authorization: Bearer vtk_… or vts_…)
- `GET  /api/v1/template`
- `POST /api/v1/rooms` → create private draft (via "api" for key auth). Body = room fields above.
- `GET  /api/v1/rooms` mine · `GET /api/v1/rooms/:id` (owner or admin) · `PATCH /api/v1/rooms/:id` (owner, only draft/rejected; rejected → back to draft)
- `PUT  /api/v1/rooms/:id/logo` and `/art` — raw `image/png` body, or JSON `{png_base64}`. Must be a transparent PNG.
- `GET  /api/v1/rooms/:id/brief.pdf` — the room's art-sheet PDF (owner/admin). Also accepts `?t=<signed token>`.
- `POST /api/v1/rooms/:id/checkout {card_number}` — simulated $10 listing payment. Only test numbers
  `4242424242424242` succeed (spaces allowed); returns `{receipt:{id, amount_cents:1000, currency:"usd", simulated:true}}`.
- `POST /api/v1/rooms/:id/submit` — needs `paid`; status → submitted.
- `DELETE /api/v1/rooms/:id` — owner, not approved.

## PDF and image route (web)
- `GET /api/brief.pdf` (no auth) — the generic art sheet: footprint, view angle, light, palette swatches,
  floors/walls/props/icons lists, rules, an example agent brief, and how to submit. One or two pages, designed.
- Room brief PDF (above) = same sheet + the room's own fields + its cell if placed.
- `POST /api/pdf-route` (session) JSON `{name, tagline?, url?, icon?, colors?, png_base64}` → draft via "pdf"
  with `art` set from the PNG. Requires `connected_at`.

## Admin (session of an admin)
- `GET  /api/admin/rooms?status=submitted|draft|approved|rejected|all`
- `POST /api/admin/rooms/:id/approve {cell?}` → places it, status approved, broadcasts.
- `POST /api/admin/rooms/:id/reject {note}`

## Public
- `GET /api/world` → `{ cell: 16, center: {x0:-1, z0:-1, size:2}, rooms: [approved rooms, owner = {name} only], open_slots: [{x,z}] }`
- `GET /api/rooms/:slug` → approved room (or owner/admin may see their draft with a token).
- `GET /api/events` SSE: `event: world` with data `{type:"approved"|"updated"|"removed", room}` (approved rooms only).

## Presence (WebSocket `/ws`)
Client → server: `{t:"hello", n, c, k, sk, b}`, `{t:"pos", x, z, y, f, ry, mv, desk, em, emT}` (≤ 10/s),
`{t:"chat", text}` (≤ 200 chars, ≤ 1/s). Server → client: `{t:"welcome", id}`, `{t:"peers", list:[{id, ...state}]}` on join,
`{t:"join"|"state", id, ...state}`, `{t:"leave", id}`, `{t:"chat", id, n, c, text, at}`. Server keeps the last 30 chat lines and sends them in `welcome.chat`.

## MCP (`/mcp`, Streamable HTTP, stateful sessions)
Auth: `Authorization: Bearer vtk_…` links the session immediately; otherwise call `link_account`.
Tools (zod schemas, JSON text results):
- `link_account {code}` — 8-char code from the web dashboard.
- `whoami`
- `get_room_template`
- `create_room_draft {…room fields}` → private draft via "mcp"
- `update_room_draft {id, …fields}`
- `list_my_rooms`
- `upload_room_image {id, kind: "logo"|"art", png_base64}`
- `get_room_brief_pdf {id}` → a signed URL (1 hour) to the room's PDF
- `pay_listing_fee {id, card_number}` (simulated $10) · `submit_for_review {id}`
Unlinked calls (other than link_account / get_room_template) return an error telling the agent to link.
