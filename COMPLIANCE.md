# Vibe Tribe hackathon compliance audit

Sources: challenge brief PDF (`Vibe Tribe - Challenge Brief (3).pdf`), hackathon rules summary from the owner.
Audited 2026-12-05, about 14:50 EST (19:50 CET). Code read at HEAD an earlier commit; commit an earlier commit (src/seed.mjs, furnishing only) landed mid-audit and was re-checked.
Read-only: no project file was changed. Test run: `node tests/e2e.mjs` on an isolated temp server, 105 passed, 0 failed. `tests/judge_check.mjs` was NOT run against the live server because it writes approved test rooms to the public map.
Time: build closes midnight CET; submissions around 22:00 CET. About 2 hours remain for submission, so fix items 1 to 4 first.

## Top risks before submission (ranked)

1. **No GitHub repo with organizer access.** This clone has no git remote (`git remote -v` is empty). `HANDOFF-ASTRA.md:13` says the push is not set up. Source must be on GitHub with organizer access to be eligible. Fix: create the repo, add the remote, push. Pushing needs the owner's go-ahead per HANDOFF.
2. **Non-cleared third-party assets still shipped and loaded (rule 9).** `public/assets/Xbot.glb`, `public/assets/avatars/Michelle.glb` and `public/assets/avatars/rpm.glb` are Mixamo / Ready Player Me characters without a transferable grant (`CREDITS.md`, loaded by `public/js/walk.js:47`). `public/assets/sky.hdr` has unknown source and licence (`public/js/world.js:114`). `CREDITS.md` itself says clearance is incomplete. Fix: replace the characters with CC0 or original models, replace or drop the HDR with an identified CC0 source, update `CREDITS.md` and `LICENSES/`.
3. **BreezeDeploy persistence could erase judged work.** `README.md:74-76` says the free autoscale mode scales to zero and SQLite data (accounts, keys, drafts, approvals) is not persistent. Judges may lose drafts or approved rooms mid-review. Fix: confirm an always-on plan or a persistent `DATA_DIR`. Also, `tests/judge_check.mjs` leaves approved "Judge API" rooms on the public map; the local DB already holds two. Run it only on a clean DB, or clean up before judging.
4. **Profile is not full width.** Brief: "The profile expands to the full canvas width." `public/css/app.css:95` makes it a 420 px side card on desktop. Phone bottom sheet is fine (`app.css:188`). Fix: full canvas width on desktop.
5. **No hover lift.** Brief: "The block lifts slightly and its name appears." `public/js/world.js:850-855` only changes the outline material. Fix: animate the block up on hover with its name label.
6. **Profile content is thin.** Brief asks for story, audience, problem, price, location, dated user or sales count, featured work and contact. The room schema (`src/rooms.mjs:73-104`, `src/template.mjs`) has only name, tagline, description, url. Profile (`public/js/main.js:92-115`) shows description and a URL. Fix: add optional fields and show them, or document the mapping.
7. **Product name inconsistent.** Brief, UI and README say "Vibe Tribe". The art-sheet PDF says "Lantern Tribe" (`src/pdf.mjs:90, 212-214, 230`), and the MCP server name and instructions say it too (`src/mcp.mjs:14, 52`). `SPEC.md` uses it as well. Fix: change user-facing strings (keep the package name if needed).
8. **VITAL seed URL is empty.** Brief lists `vital-web-sigma.vercel.app`; `src/seed.mjs:82` has `url: ''`. Fix one line, then redeploy and reseed (`seed --reset` replaces seed rooms only).
9. **Docs disagree.** `SPEC.md:6-9` says Node 26 and the live demo is an old self-hosted URL. `README.md` says BreezeDeploy and Node 24+. Fix the SPEC lines.
10. **Design and UI could not be verified visually.** The 3D world rendered at about 0.9 fps in the audit browser pane (WebGPU, tier low), so no screenshot was captured. Desktop, phone and profile looks, hover, and performance on judge hardware are unverified. Design is weighted most, so run a real-browser pass on desktop and phone.
11. **Tower capped on client.** `public/js/world.js:509` caps visual tiles at 9; the server formula is uncapped (`src/rooms.mjs:155`). Diverges at 90 or more net votes. Low.
12. **Bearer token in URL.** `server.mjs:59-61` and `server.mjs:316` accept `?token=` on `GET /api/rooms/:slug`, so session tokens can end up in URLs and logs. Low, security hygiene.

## Requirements checklist

Status key: PASS, PARTIAL, FAIL, UNKNOWN. Paths are relative to the project root.

| Requirement | Status | Evidence | Fix needed |
| --- | --- | --- | --- |
| One full-screen canvas; page never scrolls | PASS | `public/index.html:20` canvas; `public/css/app.css:14` `html,body{overflow:hidden}`; `app.css:15` `touch-action:none` | none |
| Tribe Center on blank canvas with arch as first landmark | PARTIAL | Arch and plaza exist (`public/js/main.js:82`, `world.js` arch code). The world is a Stanford-torus ring band with trees and terraces (`src/grid.mjs:5-6`, README "What's new"), not the flat square the brief sketches. Brief allows reinterpretation. | Be ready to explain the ring choice in the demo; keep Tribe Center readable from the start view |
| Approved rooms attach edge to edge; new rooms join open edge | PASS | `src/grid.mjs:30-46` `openSlots` (shares an edge with Tribe Center or approved room); e2e "placed at the first (nearest) open slot" | none |
| Pan, zoom, open profile from mainframe | PASS | `world.js:814-845` pointer pan, wheel and pinch zoom, click on mainframe calls `onOpen`; `index.html:37` hint | none |
| Hover: block lifts slightly, name appears | FAIL | `public/js/world.js:850-855` changes outline only | Animate lift on hover, show name |
| Selecting a room moves camera in place | PASS | `world.js:800-810` `focus()`; `main.js:139-147` `openProfile` | none |
| Ten demo brands seeded | PASS | `src/seed.mjs` 10 rooms; `curl` to BreezeDeploy `/api/world` returns the 10 names | none |
| Demo cell layout matches brief | PASS | `src/seed.mjs` cells: CoLateral (-1,-2), breezedeploy (0,-2), VITAL (1,-1), NovaFront (1,0), DollarVibeClub (0,1), B2G (-1,1), TOMMYYIPXYZ (-2,0), Hey Quad (-2,-1), YipLabs.be (-1,2), Vestige (1,-2); e2e line 121 | none |
| Demo brand names, taglines, URLs | PARTIAL | All match except VITAL url `''` (`src/seed.mjs:82`) vs brief `vital-web-sigma.vercel.app` | Set VITAL url, reseed |
| Tommy's YouTube and DollarVibeClub kept separate | PASS | Separate rooms and URLs (`src/seed.mjs:60`, `:104`) | none |
| Route 1: MCP link code creates private draft | PASS | `src/mcp.mjs:69-90` `link_account`, `create_room_draft`; `src/members.mjs:115-122`; e2e lines 215-222 | Confirm on BreezeDeploy with a real client before judging |
| Route 2: API key creates private draft | PASS | `server.mjs:216-224` `POST /api/v1/rooms`; `src/members.mjs:76-88`; e2e lines 176-183 | Same as above |
| Route 3: download art-sheet PDF | PASS | `server.mjs:273-276` `GET /api/brief.pdf`; live BreezeDeploy returns 200 PDF with its own URLs; e2e line 259 | none |
| Route 3: upload transparent PNG creates private draft | PASS | `server.mjs:277-287` `POST /api/pdf-route`; `src/png.mjs:16-47` header check; web uploader pixel check `public/js/main.js:331-340`; e2e lines 263-265 | Server accepts opaque RGBA PNGs (header only). Acceptable per spec, but tell judges to use a true transparent PNG |
| Four checks must all pass | PARTIAL | e2e 105/0 covers all four on an isolated server. Live judge_check not run (writes to live map). | Run judge_check on a clean BreezeDeploy DB before submitting |
| Routes lock until a real connection | PASS | `src/rooms.mjs:217-221` `requireConnected`; `server.mjs:222`, `:279`; e2e lines 170-172 | none |
| Each route produces a private draft, absent from map | PASS | `src/rooms.mjs:244` status draft; `world()` lists approved only (`rooms.mjs:455-464`); e2e line 189 | none |
| Simulated membership, free join, no password | PASS | `server.mjs:180-193`; `public/js/main.js` "Join free" | none |
| One-time $10 simulated payment, test card | PASS | `src/rooms.mjs:315-328`; only 4242 succeeds; `main.js` "Pay $10.00"; e2e 271-273 | none |
| Admin approval queue, approve or send back with note | PASS | `src/rooms.mjs:371-442`; `main.js` admin tab with "Approve · auto place" and "pick a lot"; e2e 292-335 | none |
| Future edits re-reviewed; visitors see last approved | PASS | `src/rooms.mjs:273-291` pending copy; `public/` keeps approved; e2e 320-345 | none |
| One footprint and camera for all rooms | PASS | `src/template.mjs:3` square 16 m, local range -7..7; `world.js:18` palette; fixed camera | none |
| Same room template via MCP, API and PDF | PASS | `src/template.mjs` imported by `src/mcp.mjs:7`, `server.mjs`, `src/pdf.mjs` | none |
| Palette: canvas, outline, signs, screens, shadows | PASS | `src/template.mjs:5`; PDF palette swatches (checked in generic PDF text) | none |
| Art-sheet PDF: footprint, view, light, palette, rules, example brief | PASS | `src/pdf.mjs`; generic PDF is 2 pages with all sections (verified with pdftotext) | Replace "Lantern Tribe" branding (item 7) |
| Room-specific brief PDF | PASS | `server.mjs:226-240`; e2e line 237 | none |
| Mainframe on every room, opens full profile | PASS | `src/template.mjs:16` rule; `world.js:430-539` mainframe with pick; `main.js:139` | none |
| Full-width public profile | FAIL | `public/css/app.css:95` 420 px card on desktop; full width only on phone (`app.css:188`) | Full canvas width on desktop |
| Profile shows story, audience, price, location, dated count, featured work, contact | PARTIAL | Only description, url, chips (`public/js/main.js:92-115`); schema lacks these fields (`src/rooms.mjs:73-104`) | Add fields and display, or document |
| Copy profile or portfolio link | PASS | `public/js/main.js:117` "Copy share link" builds `/r/<slug>` | Label says "share", brief says "profile"; trivial |
| Unique public URL per approved room, no sign-in | PASS | `server.mjs:314-321` public GET; `server.mjs:350-353` serves `/r/:slug`; `main.js:51-54` deep link | none |
| Portfolio link stays the same after updates | PASS | Slug set on create only (`src/rooms.mjs:107-113`, `:228`); `EDITABLE` excludes slug (`rooms.mjs:20`) | none |
| Shared link opens map centred on room with profile open | PASS | `main.js:139-147` calls `world.focus` then fills profile | Confirm in browser (`tests/ui_check.py` covers it, not run) |
| Close profile, reopen from room, same spot | UNKNOWN | `main.js:149-154` closes without restoring camera; reopen via mainframe click exists | Browser check; restore camera if off |
| Vote: one per member, changeable, clearable | PASS | `src/rooms.mjs:176-186` upsert; e2e 350-363 | none |
| Tiles = 1 + floor(net / 10) | PARTIAL | Server `src/rooms.mjs:155`; e2e 372-379 pass. Client caps at 9 (`public/js/world.js:509`) | Remove cap or document |
| Tower rises or falls live | PASS | SSE `votes` event `public/js/main.js:81-86`; tower build `world.js:508-518` | none |
| Vote from profile, members only | PASS | `public/js/main.js:125-137`; `server.mjs:308-312` session only; e2e 350-352 | none |
| Phone: swipe pan, pinch zoom, page stays still | PASS | `public/css/app.css:15`, `:221` touch-action; pinch `world.js:820-821`; joystick `index.html:68` | Check on a real phone |
| Phone: tap room enters studio, tap mainframe for profile | UNKNOWN | Code paths exist (`world.js:841-845`, `walk.js`) | Real phone test |
| Phone profile sheet | PASS | `public/css/app.css:181-188` bottom sheet 66dvh | none |
| Deploy on BreezeDeploy | PASS | Live `https://vibe-tribe-station.apps.breezedeploy.dev/api/health` 200; `/api/world` 10 rooms; `/api/v1/template` 200; `/api/brief.pdf` 200 with BreezeDeploy URLs | Persistence (risk 3) |
| Source pushed to GitHub with organizer access | FAIL | `git remote -v` empty in this clone; `HANDOFF-ASTRA.md:13` "GitHub push is not set up yet" | Create repo, push, grant organizer access |
| Setup and deploy steps in README | PASS | `README.md:12-76` setup, env table, BreezeDeploy steps, Nixpacks, port 8080 | Fix SPEC drift (risk 9) |
| Judge test access: member, MCP link, API key, PDF, PNG, admin | PARTIAL | Steps documented `README.md:78-101`; admin code is in local `.env` only | Set `ADMIN_CODE` on BreezeDeploy and give it to judges privately |
| Admin code and secrets not in source | PASS | `.env` gitignored (`.gitignore`); `src/env.mjs` generates secrets | Keep `.env` out of the repo |
| Rule 9: reused material listed with source and licence | PARTIAL | `CREDITS.md`, `LICENSES/manifest.json`, `LICENSES/polyhaven-sources.json` (94 CC0 entries). 65 model dirs and 183 textures match the CREDITS count. | Resolve the rows below |
| Rule 9: third-party licence notices shipped | PARTIAL | `LICENSES/` has three.js MIT, ez-tree MIT, Inter OFL, CC0, 98 npm notices | Ship notices with the repo |
| Rule 9: anything not clearable replaced | FAIL | `public/assets/Xbot.glb`, `public/assets/avatars/Michelle.glb`, `public/assets/avatars/rpm.glb` (`walk.js:47`); `public/assets/sky.hdr` (`world.js:114`) | Replace or remove (risk 2) |
| Motion bonus (animated world without 2D or 3D models) | UNKNOWN | Shader time animation exists (`world.js:176`); "ON AIR" sign pulse not found in code | Add a visible pulse to ON AIR or a signal line |
| Optional features (extras) | PARTIAL | Working: live chat, presence and "who is online" (`src/presence.mjs`), walk-in 3D with minimap, 25-minute focus timer on chairs, emotes, share link, new-room toast (`main.js`) | Document extras in README for judges |
| Design and UI (weighted most) | UNKNOWN | Code is polished (dashboard, profile, phone layout). World did not render at speed in the audit pane; no screenshot captured. | Real-browser review desktop and phone |
| Automated tests | PASS | `node tests/e2e.mjs`: 105 passed, 0 failed (isolated temp server, nothing written to the project) | Run judge_check on a clean DB |
