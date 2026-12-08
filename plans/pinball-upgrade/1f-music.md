# Issue 1f: Background music

| | |
| --- | --- |
| Wave | 1 |
| Start when | 0a and 0b are merged |
| Runs beside | 1a, 1b, 1c, 1d, 1e |
| Unblocks | 4a (which copies the mute icon and its tap zone) |

Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `0a-foundation.md`.

One gentle looping tune per pony, made in code with the Web Audio API (no audio files), and a
mute control that is remembered. Mute silences everything: music and sound effects.

Status: Complete      <!-- Not started | In progress | Complete -->

**Seams to use (built by issue 0a; do not open up the shared files another way)**
- Register drawing with one line in `src/render/index.ts` (`hud` hook). The mute icon goes in the slot 0a reserved for it.
- `src/storage.ts` already exists: save `pinball.muted` through it.
- `M` is one entry in the shortcut list in `src/input.ts`, so it does nothing while initials are being typed. The `mute` tap zone is one entry in the zone list in `src/touch.ts`, placed before the pause zone.
- `world.multiballActive` already exists and is simply false until issue 1c is merged.
- Drawing goes in hooks and uses `frame.kit` (text, glow, card, popup, burst) and colours from `frame.theme`; a colour literal that must not change in dark mode gets `// mode-independent`.

- [x] New `src/music.ts`: a tune is data: `{ bpm, bars, melody: [step, hz, length][], bass:
      [...], instrument }`. Write six short loops (8–16 bars) in the same soft style, one per
      level, each in its own key and mood: Buttercup light and simple, Cider folksy, Confetti
      bouncy, Crystal elegant, Gale fast, Nova grand. Original melodies only: do not copy an
      existing tune.
- [x] A scheduler that queues notes about 200 ms ahead from a timer using
      `AudioContext.currentTime`, loops seamlessly, and reuses the context from `src/sound.ts`
      (export a getter there; do not create a second context). Music goes through its own gain
      node, quieter than the effects (about a third of `VOLUME`).
- [x] API: `setTrack(levelIndex)`, `setPaused(bool)`, `setMuted(bool)`, `setTempoScale(x)`.
      Changing track crossfades over 600 ms. Paused game: music fades to a low volume. Game
      over: music stops; win: music stops and the victory jingle plays as today.
- [x] `src/main.ts`: start the track after the first user gesture (same unlock as today),
      switch on level change, pause with the game, and stop when the tab is hidden
      (`visibilitychange`), so it never plays in the background.
- [x] Tempo: `setTempoScale(1.15)` while `world` reports a multiball (read `world.multiballActive`
      from issue 0a; do not depend on issue 1c's code).
- [x] Mute: key `M` toggles; on touch, tapping the mute icon in the top bar's reserved slot
      toggles (add a `mute` tap zone in `src/touch.ts`, taking precedence over the pause zone
      there). Mute silences music **and** sound effects: route both through one master gain
      node in `src/sound.ts` and set it to 0 when muted (`play` may also return early). Saved
      under `pinball.muted` through `src/storage.ts`.
- [x] `src/render/music.ts` (hud hook): a small note icon, crossed out when muted.
- [x] README controls table: add `M` (mute all sound).
- [x] Tests in new `src/music.test.ts` with a stub `AudioContext`: every tune's notes fit
      inside its bars and loop length; the scheduler never schedules a note in the past and
      schedules each note of two consecutive loops exactly once; muted means the master gain is 0, so neither music nor a
      sound effect is audible, but the scheduler keeps time; unmuting restores both; `setTrack` to the same track does not restart it. `src/touch.test.ts`
      case for the mute zone. `src/sound.test.ts` still passes.

### Verification Plan
- `npx vitest run src/music.test.ts src/sound.test.ts src/touch.test.ts`: all pass.
- `npm test && npm run build`: green.
- `grep -rn "new AudioContext" src/ | wc -l` prints `1`.

### Verification results (2026-12-08, start commit `a3cb277`)
- `npx vitest run src/music.test.ts src/sound.test.ts src/touch.test.ts src/input.test.ts`: all pass
  (`src/music.test.ts`: 66 tests).
- `npm test`: 262 passed, 3 skipped (main: 193 + 3 skipped, plus the other wave 1 branches' tests not
  included here). `npm run build`: green. `npm run perf:check`: 2 passed.
- `grep -rn "new AudioContext" src/ | wc -l` prints `1`.
- `node scripts/render-tunes.mjs` (the real `advance` + `playNote` on an `OfflineAudioContext` in
  headless Chromium, two loops each; a sound-effect note peaks at 0.070, full scale is 1.0):

  | Tune | key, bpm | loop s | peak | rms | max step inside / at the loop join |
  | --- | --- | --- | --- | --- | --- |
  | Buttercup | C major, 92 | 20.9 | 0.0289 | 0.0064 | 0.0022 / 0.0005 |
  | Cider | G major, 108 | 17.8 | 0.0281 | 0.0054 | 0.0020 / 0.0004 |
  | Confetti | F major, 124 | 15.5 | 0.0276 | 0.0057 | 0.0206 / 0.0055 |
  | Crystal | D major, 84 | 22.9 | 0.0305 | 0.0082 | 0.0027 / 0.0007 |
  | Gale | E minor, 144 | 13.3 | 0.0289 | 0.0071 | 0.0210 / 0.0060 |
  | Nova | B-flat major, 72 | 26.7 | 0.0367 | 0.0099 | 0.0025 / 0.0007 |

  No tune clips (peak under 0.04 of 1.0), and none is louder than about half of one effect note. The
  larger steps of Confetti and Gale are their square-wave edges, inside the tune; the join is smaller.
- Screenshots (`/tmp/claude-1000/s/226524889928/scratchpad/shots-1f/`, headless Chromium, built game):
  `phone-on*.png`, `phone-off*.png` (390x844 at scale 3; muted by tapping the icon), `desktop-on.png`,
  `desktop-off.png` (1280x900; muted with `M`), `*-off-after-reload.png` (the mute is remembered).
  The icon sits in its slot, top right, clear of the balls-left dots and the MAGIC label.
- **Never heard.** Nobody listened to these tunes. They are safe by construction and by the checks
  above, but whether they are pleasant is untested. Listen for: a wrong-sounding note (the key test
  passes, so it would be a taste problem), the lead too shrill (Confetti and Gale use a square wave),
  the bass too thin on a phone speaker (it is G2..C4), the loop join (any gap or bump when the tune
  starts again), the crossfade at a level change, and the volume against the effects. `node
  scripts/render-tunes.mjs --wav <folder>` writes a `.wav` of every tune (amplified 8x) to listen to.

### Phase Summary
Branch `issue/1f-music`, cut from `a3cb277`.

**Public surface**
- `src/music.ts`: `TUNES` (one `Tune` per level, in level order), `Tune { name, key: { tonic, mode },
  accidentals, bpm, bars, melody, bass, instrument }` with notes as `[step in beats, hz, length in
  beats]` (written with a tiny `seq('E5:1 G5:0.5 r:0.5')` text helper and `noteHz('Bb4')`). Pure
  scheduler: `newCursor(tune, startTime, scale)`, `advance(cursor, now, ahead, out)` (queues the notes
  that start in `[now, now + ahead)`, skips notes already in the past, jumps over a long gap),
  `rescale(cursor, scale)` (tempo change from the next note, no jump), `resume(cursor, at)`. `envelope`
  is the note shape (used by `playNote` and by the test synth). `playNote(ctx, dest, scheduled,
  instrument)` works on a real or an offline context. `MusicPlayer(host, timers)` runs it from a timer
  (`TICK_MS` 50, `LOOKAHEAD` 0.2 s); `host` and `timers` are injectable for tests. The game's player
  is `music`, with the shortcuts `setTrack(level | -1)`, `setPaused`, `setAway`, `setTempoScale`,
  `setMuted`, `isMuted`. All are cheap and safe to call every frame (`setTrack` with the same track
  does nothing; before audio is unlocked it does nothing and starts on a later call).
- `src/sound.ts`: `VOLUME` is exported; `getAudio()` (the one context), `getOutput()` (the master gain),
  `setMasterMuted(bool)`, `isMasterMuted()`. All effects and the music connect to the master gain;
  muted sets it to 0 and `play()` returns early. `play()` gained one `!master || muted` test and its
  `connect` target; nothing else on that path.
- `src/storage.ts`: `KEYS.muted` (`'1'` = muted). `src/input.ts`: `'KeyM'` in `SHORTCUT_KEYS`.
  `src/touch.ts`: `'mute'` zone before `'pause'`: `x >= 562 && y < -hudHeight + 30`, i.e. the right edge
  of the HUD from the `mute` slot to the right edge, top 30 px of the bar. `src/render/music.ts`
  (`muteDrawing`, registered in `src/render/index.ts`): the note icon in `HUD_SLOTS.mute`, dim with a
  slash when muted; issue 4a copies it for the sun / moon icon.
- `src/main.ts`: `M` or a `mute` tap toggles and saves; each step `setTrack(over ? -1 : level)`,
  `setPaused(status === 'paused')`, `setTempoScale(world.multiballActive ? 1.15 : 1)`;
  `visibilitychange`, `blur` and `focus` call `setAway`.
- `scripts/render-tunes.mjs`: the offline render check above (not part of `npm test`).

**Behaviour**
- Pause or away: the timer stops (no scheduling at all), the already queued notes (at most 200 ms)
  finish at a lowered level (paused: 15%, away: 0), and on resume the tune carries on from the next
  unqueued note, 50 ms after the resume. Nothing is queued for the time that passed.
- Level change: the new tune starts 50 ms later from its first note (not on the old tune's beat) and
  the old one fades with a 150 ms time constant (about 600 ms); the old bus is disconnected later.
- Game over or win: `setTrack(-1)` fades the music out; the victory jingle plays as before.
- Mute keeps the scheduler running (it only sets the master gain to 0), so unmuting is instant and
  in time.
- The music level is `VOLUME / 3` (0.023), the lead is 0.7 and the bass 0.5 of it.

**Departures from the issue text**
- `instrument` is `{ lead, bass, decay }` (oscillator types and how much of a note is left at its end).
- Pausing stops the scheduler as the wave brief asks, instead of only lowering the volume: the notes
  queued before the pause fade to the low level, then there is silence.
- A mouse click on the mute icon also mutes (desktop has no other way to click it besides `M`):
  `src/touch.ts` lets the `mute` zone through the mouse filter next to `shot`.
- A tap on the mute icon while paused toggles mute but does not resume (the "any tap resumes" test in
  `src/main.ts` skips `mute`).
- Existing test changed: `src/touch.test.ts` "gives the same zone as before for a grid of points" now
  compares against the zone list without `mute`, because the new zone deliberately changes the answer
  in the HUD's top right (the zone has its own test).
- `Gale`'s F# / `Cider`'s F# and `Crystal`'s C# are in their keys; no tune uses an accidental
  (`accidentals` is empty for all six).

**Open points**
- The tunes are unheard (see above); a person should listen and adjust notes in `src/music.ts`
  (the key and range tests will catch a slip).
- Issue 1c sets `world.multiballActive`; the tempo then follows with no change here.
- Issue 4a: its `mode` zone must be placed after `mute` and keep to `x < 562` (its slot is x 538..560).
- Issue 1e (initials): `M` already types a letter while `input.textEntry` is on.
