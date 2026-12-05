# G1209: Eclipse Tachometer

G1209: Eclipse Tachometer is a browser-based 2D observatory simulation. Players
manually adjust tachometers and flywheel networks, respond to environmental
conditions, and verify mission objectives to complete a level.

## Gameplay objective

For each available level, reach its target score, satisfy every required
objective, keep all active flywheels within their safe ranges, and pass the
level's network stability checks. Environmental and synchronization objectives
also apply where implemented. A score target alone never completes a mission.

Speed and direction are controlled by the player. Waiting does not award
points, complete objectives, or unlock levels.

## Features

- Animated Canvas 2D observatory scene with a solar eclipse, nebula, starfield,
  orbital effects, control stations, and mechanical flywheels.
- HUD and observatory previews with tachometers, operating zones, network
  status, and sample data clearly marked as preview-only.
- Five playable, manually controlled levels with READY, PLAYING, PAUSED,
  FAILED, and COMPLETED states.
- Per-level objectives, score targets, safety checks, failure handling,
  results, retry, and progression validation.
- Penumbra and pressure conditions in Level 3, tidal phases in Level 4, and
  three-wheel synchronization in Level 5.
- Saved best results and unlock progression for Levels 1-4 using browser
  localStorage. Level 5 results are session-only.
- Keyboard and on-screen controls, pause/resume, reduced-motion support, and
  independent audio and effects preferences.
- Optional sound cues with a synthesized effects fallback, plus a written
  tutorial when the optional demo video is absent.
- Responsive layouts for desktop, tablet, and mobile.

Progression data is stored client-side. It supports the normal game flow but
is not secure anti-cheat storage.

## Level overview

| Level | Name | Difficulty | Target | Availability |
| --- | --- | --- | ---: | --- |
| 1 | Solar Calibration | Easy | 500 | Playable; completion and best score are saved |
| 2 | Dual Orbit Challenge | Medium | 1,000 | Playable after verified Level 1 completion |
| 3 | Penumbra Shift | Medium | 1,500 | Playable after verified Level 2 completion |
| 4 | Tidal Reversal | Hard | 2,000 | Playable after verified Level 3 completion |
| 5 | Orbital Synchronization | Hard | 2,500 | Playable after verified Level 4 completion; results are session-only |
| 6 | Eclipse Master | Expert | 3,500 | Locked; gameplay is not implemented |

Level 5 does not save a result or unlock Level 6. The Level 6 entry is shown for
campaign context and remains inaccessible. No level is unlocked by opening a
screen or reaching a score target.

## Controls

Start a level from its briefing screen. During gameplay:

- **1**, **2**, **3**: select Flywheel A, B, or C when active.
- **Arrow Up / Arrow Down**: increase or decrease the selected speed by 5
  units.
- **R**: reverse the selected flywheel's direction.
- Use the on-screen flywheel and control buttons as an alternative to keys.
- **Pause**: freeze the current gameplay attempt. Press **Escape** while
  playing to open the pause menu; Escape from non-gameplay screens returns to
  the previous screen.
- **Verify Objective** and **Verify & Complete Level**: manually confirm
  objectives and completion when the displayed conditions are met.

Only active flywheels can be selected in a level. The HUD/environment preview
uses sample data and has separate 100-RPM speed steps; preview values do not
count as gameplay results.

## Scoring and progression

Points are earned from qualifying manual events and explicitly verified
objectives. The shared scoring rules include unique safe-range adjustments,
safety recoveries, network stabilization, objective verification, and
verified level completion. Level-specific rules can add qualifying manual
adjustments; waiting, paused play, no-op controls, and repeated rewarded events
do not earn points.

Ratings are based on score relative to the target: **S** at 85% or more,
**A** at 70%, **B** at 55%, otherwise **C**. Level completion also requires
the current level's full safety, stability, and environmental conditions.

Verified results for Levels 1-4 retain the best score per level in the existing
versioned localStorage record. Retrying resets the current attempt but preserves
saved results and valid unlocks. Level 5 currently displays only a
session-specific summary and does not change saved progression.

## Settings and accessibility

The Settings screen includes background music and sound-effect toggles and
volume controls, reduced motion, a test-sound button, and a reset-settings
button. Preferences are stored separately from level progress; resetting
settings does not clear progression. The game also honors the operating
system's reduced-motion preference.

Audio playback begins only after a user interaction. Sound effects can use
synthesized cues when custom effect files are absent. Background music requires
its audio file.

## Optional media assets

No audio or video media is bundled. Add only original, user-provided, or
properly licensed files.

Optional audio files belong in `assets/audio/`:

- `background-music.mp3`
- `ui-click.mp3`
- `level-start.mp3`
- `speed-adjust.mp3`
- `safe-zone.mp3`
- `warning.mp3`
- `critical-alert.mp3`
- `level-complete.mp3`
- `level-failed.mp3`
- `score-earned.mp3`

The demo video path is `assets/videos/eclipse-tachometer-demo.mp4`; an optional
poster is `assets/videos/eclipse-tachometer-poster.jpg`. The video and poster
availability flags in `index.html` default to `false` so absent files are not
requested. Set a flag to `true` only after adding that asset. When media is
missing, the written guide remains available.

## Technologies and project structure

The project uses HTML, CSS, vanilla JavaScript, Canvas 2D, SVG, browser
localStorage, and the Web Audio API. It has no package manifest, framework, or
build step. The background and visual effects use the existing animation
frame loop; particles and score popups are bounded and reused.

```text
index.html
style.css
script.js
audioManager.js
visualEffects.js
assets/
  audio/
  images/
  videos/
tests/
  visualEffects.test.html
  visualEffects.test.js
README.md
.gitignore
```

## Run locally

No dependency installation is required. Download or clone the repository and
keep the HTML, CSS, JavaScript, and `assets/` paths together.

1. Open `index.html` in a current desktop or mobile browser.
2. Select **How to Play** for the written guide, **Demo Video** for the
   placeholder/player, or **Level Selection** to view progression.
3. Use **Settings** to configure audio and motion preferences.

For reliable loading of optional local media, serve the project over HTTP.
With Python installed, run `python -m http.server 8000` from the project
directory, then open `http://localhost:8000`. Direct `file://` use supports
the game itself, but browser restrictions may prevent checking or loading
custom media files.

## Testing

Open `tests/visualEffects.test.html` in a browser to run the dependency-free
visual-effects checks. They cover transient feedback expiry, cleanup, and
reduced-motion behavior. The page reports its pass/fail count.

The regression page is not a full gameplay test suite. In the integrated VS
Code Chromium browser, this phase checked navigation through Home,
Instructions, the missing-video fallback, Level Selection and its gates,
Settings and its reset/persistence behavior, and Credits. Levels 1-4 entered
READY and PLAYING, showed their configured targets and active wheels, and
responded to manual speed controls. Pause, resume, Escape-to-pause, score and
speed freezing while paused, and exit to Home without changing stored results
were checked.

Horizontal overflow and visible button bounds were checked on Home at 1920,
1366, 1024, 768, 430, 375, and 320 pixels. Instructions were checked at 430;
Demo, Level Selection, Settings, and Credits at 375; and Level 4 gameplay and
Pause at 430 and 375 pixels. No horizontal overflow or off-screen buttons was
found in those checks. The browser tab was hidden, so timed environment cycles,
stability completion, redline failure timing, and genuine victory/failure
results were not retested in this phase. Level 5 remained locked by saved
progression and could not be played without a genuine Level 4 completion;
Level 6 is unimplemented. Standalone browsers and an FPS/performance benchmark
were not tested.

## Known limitations

- Level 5 is playable after verified Level 4 progression, but its results are
  not persisted and it does not unlock Level 6.
- Level 6 gameplay is not implemented.
- Audio and demo-video assets are not included. Custom background music is
  unavailable until its file is provided; effects fall back to synthesized
  cues when Web Audio is supported.
- Progression and preferences are local to the browser. There is no server,
  cloud save, or authoritative anti-cheat validation.
- The project has no automated end-to-end gameplay runner or performance
  benchmark. Cross-browser behavior should be checked separately before a
  wider release.

## Credits and acknowledgements

- **Genre:** Simulation
- **Category:** Educational Simulation
- **Core mechanic:** Umbra-Penumbra Tachometer

The project materials do not provide a developer/creator name or third-party
asset credits, so none are assigned here. No audio or demo-video files are
bundled. Provide appropriate credits and license information if external media
is added.
