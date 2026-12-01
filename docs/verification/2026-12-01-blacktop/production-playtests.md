# Alexandra Headland production playtests

Antigravity ran five successive reviews through the installed `agy` terminal. Each round opened the built game in Chrome, sent movement or touch input and inspected screenshots from its own run. Phone dimensions refer to Chrome touch emulation on a Mac.

| Round | What the reviewer saw | Change and replay evidence |
| --- | --- | --- |
| 1 · Desktop drive | Hard CourtBot stole the ball after a crossover. The shorts pinched in the defender’s crouch, footwork approached the key hints and the breakers looked detached from the surrounding water. | Reweighted both hip meshes, tapered the shorts and reserved more room below the athletes. Added a breaking shoulder, whitewater and banked board tracks. [Athletes in the matched poses](athletes-in-play.jpg) |
| 2 · Portrait cut | The attacker went off the right edge on a crossover. The projected head was at 124% of the screen width. The commentary overlapped the joystick. | The camera now checks the actual displayed positions of both athletes, the rim and the ball during acceleration. In the repeated cut, the head reached 87% and the ball 83%. Touch controls use action names and the shorter reading timer fits. [Portrait replay](portrait-crossover.jpg) |
| 3 · Landscape shot and courtside cameras | The question panel squeezed the shot into 16% of the screen height. The rider’s feet met the board, but a foam loop appeared ahead of the nose. The dolphin breach lacked visible water displacement. | Moved questions into the right pane and kept the shot on the left. Added a net of interlocking steel links, a trailing wake, rounder dolphin fins, a broader tail stock, spray from the flukes and a disturbance at the take-off point. [Landscape shot](landscape-duel.jpg) |
| 4 · Coach film, shot and scoring | The desktop read paused at 13.6 s and displayed forecast errors for three models. The answer registered and scored. The sideways-phone feedback card then covered the scoreboard and court. | Kept feedback beside the court, shortened touch labels and preserved access to Next possession. Gave the campaign dunk families different knee tucks, extensions and landings, and added pebbled leather and recessed channels to the ball. [Feedback transition](landscape-feedback.jpg) · [Dunk legwork](dunk-legwork-before-after.jpg) |
| 5 · Landscape release candidate and dunk library | Antigravity confirmed the 2–0 score, an unobscured half court through feedback, and a fresh 15-second defensive possession. It observed dolphin launch spray and clean surfer elbows. Four-line answer choices could clip the reading-status footer. | The question content scrolls inside the landscape panel while the footer stays visible. A separate line for the player name preserves space beside streak counters. The close-up surfboard has a contact line along the buried rail. The film room supplies its own icon and downloadable recordings. |

The captures are controlled solo possessions. Full-match checks cover both attack and defence, and both courses completed their campaign finale checks. A matched Hard keyboard trial put the defender 0.71 m away on a straight sprint. A four-tap step-back created 4.39 m of space and scored three. A player can review the defender’s forecast and the measured outcome in Coach film.

The film-room recordings use the release renderer, an inspection camera and the regular game camera in an inset. Each clip uses a seeded make and skips the question-reading delay to keep the movement continuous. The capture script checks the named action, hand and body movement, landing, decoded frame count and file hashes. The recordings are silent.

## Repeating the checks

Start a Vite production preview after building the game. The coastal release harness takes a viewport and drive pattern, followed by the optional courtside, coaching and shot-resolution checks.

```sh
npm run build
npm run preview
COURTIQ_URL=http://127.0.0.1:4173 PW_CHANNEL=chrome node tests/browser/coastal-release.mjs landscape hesitate --courtside --coach --resolve
COURTIQ_URL=http://127.0.0.1:4173 PW_CHANNEL=chrome node tests/browser/dunk-film.mjs
```

The recording harness uses Playwright, Chrome and an FFmpeg build with libx264. Point it at the local production preview. The packaging command reads its manifest and copies all MP4s and posters into the static film room.

```sh
COURTIQ_URL=http://127.0.0.1:4173 FFMPEG=ffmpeg node --import tsx scripts/record-dunks.ts
node --import tsx scripts/package-dunk-film.mjs
```

[Play on the main site](https://courtiq-spx101.netlify.app/?course=SPX100&difficulty=hard) · [Open the dunk film room](https://courtiq-spx101.netlify.app/dunks/)

## Final release checks

The production build passed 277 tests across 34 suites. Chrome played each of the 16 final films through its native ended event. The set contains 2,624 decoded frames at 1280 × 720 and 60 fps. All 120 pairwise comparisons found distinct athlete movement. The [recording manifest](dunk-recordings.json) includes the frozen asset hashes, individual film checksums and animation checkpoints.
