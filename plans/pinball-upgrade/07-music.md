# Issue 07: Background music

Wave 1. Needs: 01. Parallel with: 02, 03, 04, 05, 06.
Design and rules: `plans/pinball-upgrade.md`. Seams: Phase Summary of `01-foundation.md`.

One gentle looping tune per pony, made in code with the Web Audio API (no audio files), and a
mute control that is remembered. Mute silences everything: music and sound effects.

Status: Not started   <!-- Not started | In progress | Complete -->

- [ ] New `src/music.ts`: a tune is data: `{ bpm, bars, melody: [step, hz, length][], bass:
      [...], instrument }`. Write six short loops (8–16 bars) in the same soft style, one per
      level, each in its own key and mood: Buttercup light and simple, Cider folksy, Confetti
      bouncy, Crystal elegant, Gale fast, Nova grand. Original melodies only: do not copy an
      existing tune.
- [ ] A scheduler that queues notes about 200 ms ahead from a timer using
      `AudioContext.currentTime`, loops seamlessly, and reuses the context from `src/sound.ts`
      (export a getter there; do not create a second context). Music goes through its own gain
      node, quieter than the effects (about a third of `VOLUME`).
- [ ] API: `setTrack(levelIndex)`, `setPaused(bool)`, `setMuted(bool)`, `setTempoScale(x)`.
      Changing track crossfades over 600 ms. Paused game: music fades to a low volume. Game
      over: music stops; win: music stops and the victory jingle plays as today.
- [ ] `src/main.ts`: start the track after the first user gesture (same unlock as today),
      switch on level change, pause with the game, and stop when the tab is hidden
      (`visibilitychange`), so it never plays in the background.
- [ ] Tempo: `setTempoScale(1.15)` while `world` reports a multiball (read a flag that is
      simply false until issue 04 is merged; do not depend on its code).
- [ ] Mute: key `M` toggles; on touch, tapping the mute icon in the top bar's reserved slot
      toggles (add a `mute` tap zone in `src/touch.ts`, taking precedence over the pause zone
      there). Mute silences music **and** sound effects: route both through one master gain
      node in `src/sound.ts` and set it to 0 when muted (`play` may also return early). Saved
      under `pinball.muted` through `src/storage.ts` if issue 06 has created it, otherwise a
      local try/catch helper (the merger unifies them).
- [ ] `src/render/music.ts` (hud hook): a small note icon, crossed out when muted.
- [ ] README controls table: add `M` (mute all sound).
- [ ] Tests in new `src/music.test.ts` with a stub `AudioContext`: every tune's notes fit
      inside its bars and loop length; the scheduler never schedules a note in the past and
      schedules each note of two consecutive loops exactly once; muted means the master gain is 0, so neither music nor a
      sound effect is audible, but the scheduler keeps time; unmuting restores both; `setTrack` to the same track does not restart it. `src/touch.test.ts`
      case for the mute zone. `src/sound.test.ts` still passes.

### Verification Plan
- `npx vitest run src/music.test.ts src/sound.test.ts src/touch.test.ts`: all pass.
- `npm test && npm run build`: green.
- `grep -rn "new AudioContext" src/ | wc -l` prints `1`.

### Phase Summary
_(write when phase completes)_
