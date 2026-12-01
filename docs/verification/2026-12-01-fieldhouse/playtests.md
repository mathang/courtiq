# SPX101 Campus Arena playtests

Five successive Antigravity terminal sessions tested SPX101 with real Chrome input. Each run played the frozen local production bundle. The phone runs used touch emulation on a Mac.

| Round | Device and observation | Change checked in the next build |
| --- | --- | --- |
| 1 | Desktop. The gym was evenly lit, the chain fence read as outdoors, and the backboard covered the wall scoreboard. | Built a roofed fieldhouse with tiered seating, a Glass House Mountains mural, a regulation painted maple floor and a cotton net. Relocated the scoreboard. |
| 2 | Desktop. The hardwood and far stands were equally bright. Identical jerseys and poses drew attention from the ball. The arena camera still aligned the score and rim. | Added camera-dependent reflections of eight ceiling fixtures, darkened the outer tiers, varied the supporters’ attention and clothing, mirrored the wide angle, and mounted a live amber clock over the glass. |
| 3 | Portrait, 390 × 844. The ball stood out against the mountain mural and fans. The upper HUD covered the backboard clock in the shot, and the joystick caption faded into the timber. | Included the physical clock housing in camera framing, added contrast to the joystick label and rounded the press feedback. Added a tracking broadcast camera and carried the cheering reaction through scored feedback. |
| 4 | Landscape, 844 × 390. The shot and feedback panel shared the screen successfully and the crowd reacted. The hoop clock disappeared under the HUD during active play, and the athletes appeared to float on bright maple. | Framed the clock during active play, added individual sole shadows driven by actual foot height, grounded the pad and wheeled ball rack, relocated the tripod past the ribbon lettering and added its selectable optical feed. |
| 5 | Landscape. Antigravity saw clock clearance, separated shoes and air shadows, an unobstructed baseline feed, and a missed shot followed by a fresh defensive clock. It found the reverse wall sign competing with the camera title, and the wall scoreboard header grazing the HUD during recovery. | Freed the wall sign from the viewer heading, adjusted the wall scoreboard mount, and used available vertical space before zooming out. In a matched landscape drive, attacker height rose from 67 to 93 pixels with the hoop clock still clear. |

## Evidence

[Matched opening possession, before and after](gameplay-before-after.jpg) · [Three courtside camera views](courtside-views.jpg) · [Landscape shot](landscape-shot.jpg) · [Landscape feedback](landscape-feedback.jpg) · [Portrait shot](portrait-shot.jpg) · [Both SPX100 signs](alex-heads-signs.jpg)

Chrome completed a ten-possession SPX101 match at 1440 × 900, 390 × 844 and 844 × 390. Both course campaign finales reached their rewards. The High → Low → 2D → High test played a tactical-mode possession, checked reduced motion, and switched between both venues. The production build passed 277 unit and integration tests in 34 suites.

Each round used its own frozen JavaScript bundle. In review order the builds were `game-GqXHgVUS.js`, `game-Pf66cqlL.js`, `game-BS8Rcnzh.js`, `game-BzvGs1P3.js`, `game-C819Vv4z.js`. The final release was rebuilt after the fifth review.

## Dunk inspection

[Open the SPX101 film room](https://courtiq-spx101.netlify.app/dunks/arena/). Four standard and twelve campaign finishes run from the approach and gather to a made basket and landing. Each film uses the production renderer, a courtside inspection camera and the gameplay camera inset. Seeded makes and immediate quiz answers keep the motion continuous. The recordings are silent. [Asset, movement and film verification manifest](dunk-recordings.json).

To reproduce the indoor captures, serve a local production build, set `COURTIQ_URL` to its address, `COURTIQ_COURSE=SPX101` and `FFMPEG` to an encoder with libx264. Run `node --import tsx scripts/record-dunks.ts`, then `node --import tsx scripts/package-dunk-film.mjs output/arena-dunks`. The latter command writes the site's static film room.
