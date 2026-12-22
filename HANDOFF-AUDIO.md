# Vibe Tribe: consolidated audio and startup

The user requested one current project in the existing Windows directory
your local checkout of this repository. The authoritative branch is `main`; `cooking`
is aligned with it when this consolidation is published.

## Histories combined

- Shared post-submission base: an earlier commit, including
  the residents and chair interactions.
- GitHub continuation: an earlier commit (managed audio engine and accessible controls),
  then an earlier commit (main-folder consolidation documentation).
- Windows continuation: an earlier commit (persistent ambience controls), an earlier commit
  (original Windowlight score and cues), and an earlier commit (first-render readiness).
  The user uploaded the last tip as `review/windows-cooking-an earlier commit.

The merge retains both parent histories. The two overlapping audio implementations
are reconciled into one engine and one panel, with the original Windows score and
additional cues rendered through the managed audio graph.

## Combined behavior

- Original Windowlight composition: 76 BPM, all eight original chord voicings and
  melody phrases, soft chords and stereo echoes. One bounded scheduler owns it.
- Twelve cue types: join, step, jump, land, interact, greet, seat, kick, depart,
  arrive, success and focus. `transit` is a compatibility alias for depart and
  shares its cooldown. Footsteps alternate pitch and stereo position.
- Footsteps follow actual displacement; running changes cadence. Walls, seats,
  airborne movement and transit produce no steps. Cancelling a train selection
  produces no departure cue. A football that has not loaded produces no kick cue.
- Master speaker mute, music on/off, master volume, and independent ambience,
  music and effects levels in one keyboard-accessible panel. Defaults: master
  55%, ambience 100%, music 34%, effects 60%.
- Existing preferences from both implementations are retained: `vt.sound`,
  `vt.music`, `vt.volume`, `vt.sound.volume`, `vt.sound.music`, `vt.sound.effects`.
  Channel dragging previews the mix; committing the change saves the level.
- Explicit gesture activation, hidden-tab and exit silence, safe interrupted
  contexts, bounded voices, ended-node/panner cleanup, and no catch-up score
  after long rendering pauses. Device replacement resets old scheduling times.
  Channel zero uses a finite 20 ms fade; positive changes remain smooth.
- The five-argument audio update distinguishes spatial ambience from an active
  station session. Transit and the central hub suppress habitat ambience while
  music and effects remain available. Leaving walk mode silences all channels.
- The loader waits for successful render completion plus the following animation
  frame before enabling Walk in. Renderer initialization or first-frame failures
  offer Reload station. Async frame completion cannot overlap or reveal an
  unfinished scene.
- No new production dependencies or downloaded audio files.

## Verification

- `npm test`: 136 passed, 0 failed in the isolated API/MCP/room/presence suite.
- `npm run test:audio`: 18 managed-audio checks and 10 merged mixer/score checks.
- `npm run test:layout`, `npm run test:transit`, `npm run test:habitat`: passed.
- `python tests/audio_ui_check.py --browser /tmp/chromium`: passed using the real
  HTML, CSS, controls and audio engine with an isolated walk-state fixture.
  Desktop and 375 x 667 mobile checks cover sliders, keyboard use, mute, stored
  levels, live gain, focus/Escape behavior and leaving walk mode.
- `TRIBE_BROWSER=/tmp/chromium python tests/startup_ui_check.py --lifecycle-only`:
  passed using production frame/readiness/loading functions in Chromium with
  controlled render completion, including failures and callback ordering.
- A real Web Audio signal harness in Chromium 158 passed Windowlight during
  transit, independent ambience/effects, zero-channel silence, master mute, exit,
  visibility suspension, graph reuse and disposal. After 100 ms, channel-zero,
  master-mute and exit RMS were all exactly zero; one AudioContext was retained
  and no browser script errors occurred.
- Changed JavaScript syntax, Python compilation and whitespace checks passed.

The audio and startup browser fixtures do not establish full 3D rendering or
movement on the user's device. This verification checkout contains text sources,
not the original binary assets. The default `tests/startup_ui_check.py` preserves
the full-scene/movement test for a complete checkout and rejects missing assets.
The final mix still needs a listening pass on the user's speakers/headphones.

## Delivery and local synchronization

The Windows PowerShell fetch succeeded without changing ACLs or credentials. It
revealed the three unpublished commits on local `cooking`; those are the Windows
parent of this merge. Local `main` was at an earlier commit. Both can fast-forward to the
consolidated commit once it is fetched.

Use the existing Windows directory. Preserve local edits, `.env` and `data/`.
Fetch `origin`, fast-forward the existing branches, and leave the working copy on
`main`. Stop if newer uncommitted changes or divergent commits need review. This
cloud session can verify GitHub state but cannot claim that the user's Windows
checkout has updated until the user supplies the sync result.

The build was prepared from hash-verified text sources. Publication uses the
complete existing GitHub tree so original models, textures, and other assets are
preserved. Do not push the artificial local snapshot's Git history.

The prior handoff reported that BreezeDeploy locked deployments after the event.
No deployment or resubmission is included in this consolidation; the existing
live demo must not be described as updated without separately verifying it.
