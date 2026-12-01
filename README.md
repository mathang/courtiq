# CourtIQ — Slow-Motion Basketball Question-Duel Learning Game

- **Live Production App (Netlify)**: [https://courtiq-spx101.netlify.app](https://courtiq-spx101.netlify.app)
- **GitHub Repository**: [https://github.com/mathang/courtiq](https://github.com/mathang/courtiq)

**CourtIQ** is an original browser-based 3D half-court basketball learning game built for **SPX101 (Introduction to Sport and Exercise Science)** and **SPX100 (Physical Activity and Health)**. Every shot attempt triggers a slow-motion multiple-choice question duel:

1. **Positioning creates the opportunity**: Create space inside or outside the 3-point arc on offense, or stay within contesting range ($\le 2.6\text{ m}$, forward-facing cone) on defense.
2. **Knowledge determines the advantage**: As the ball rises in slow motion, both players receive the same curriculum question.
3. **Speed and accuracy resolve the shot**:
   - A correct attacking answer significantly boosts basket probability, with a higher bonus for answering sooner after the reading period.
   - An in-range defender who answers correctly before the attacker (outside the $200\text{ ms}$ tie tolerance) **blocks the shot**.
   - An out-of-range defender who answers correctly still earns full credit in their learning record (`correct-out-of-range`) without producing a physical block.
4. **Personal learning feedback**: Each student sees whether they were correct, their chosen answer, an explanation of their specific wrong choice, the correct reasoning and the course source. Feedback waits for Continue; online, both students must continue.

---

During a 3D match, choose **Camera** for Broadcast, Sideline or Baseline. Press **C** to cycle as you play. CourtIQ remembers your angle on this browser.

The seven standard dunks have a 1.84 m rise. Each campaign unlock adds one third of that height, up to Meteor at 9.20 m. The jump model uses gravity of 9.81 m/s². A higher dunk takes longer to play so its flips stay readable. Open **Dunk biomechanics** after a dunk to see the takeoff velocity, airtime and horizontal distance for that attempt.

## SPX101 Campus Arena

Choose **Start practice match** to play in the Sunshine Coast Fieldhouse. Select **Courtside cameras** in the lobby for the arena bowl, supporter section, athlete portraits or the live baseline camera. The seven-segment clock above the glass uses the same possession timer as the game. The seated crowd follows play and reacts when a basket lands. [Play SPX101](https://courtiq-spx101.netlify.app/?course=SPX101&difficulty=hard) · [Indoor dunk film room](https://courtiq-spx101.netlify.app/dunks/arena/) · [Five-round playtest](docs/verification/2026-12-01-fieldhouse/playtests.md)

## Alexandra Headland Blacktop

Choose **Start practice match** to play on Hard, or open **Courtside cameras** from the SPX100 lobby for close-ups of your athlete, the rival, the point break and the dolphin pod. Both 3D quality modes show the foreshore. Reduced Motion holds the scene still. [Play Alexandra Headland](https://courtiq-spx101.netlify.app/?course=SPX100&difficulty=hard)

Review the seven standard dunks and twelve campaign signatures in the film room. Each recording includes the normal game camera as an inset and a close inspection angle. Jump to the hand change, board contact, two-hand cock or Meteor transformation in the corresponding recording. Quarter speed and single-frame steps are available for every dunk. [Open the dunk film room](https://courtiq-spx101.netlify.app/dunks/)

Hard reads movement with a 120 ms delay. Its adaptive model adjusts the weight it gives to continuing, braking and turning towards the rim. The defender also has to move into position and make contact. Nine attacking patterns were replayed at four update rates, and the wide drive and early pull-up were repeated with browser keyboard controls. [Movement-model benchmark](docs/movement-forecast-benchmark.md) · [Defence playtest](docs/verification/2026-12-01-blacktop/defence-playtest.md) · [Five-round release playtest and film verification](docs/verification/2026-12-01-blacktop/production-playtests.md)

## Current release: play CourtBot

The live game currently offers **computer matches only**. Classmate play has been removed from the lobby and the public room service is disabled. Its implementation and regression tests remain for [a later multiplayer version](docs/roadmap/MULTIPLAYER.md).

Use a **nickname**. **Don't use your full name, email, student number or other personal details.** This reminder appears beside the lobby input and in the Player Lab; harmless defaults replace personal-name examples. Your nickname appears on the jersey and in any learning report you choose to export. The warning is guidance, not an automatic personal-information detector.

The **17 November Opus 5.5 High improvement pass** makes CourtBot steals depend on difficulty, brings the camera closer on phones held sideways, explains block availability and head-on steal risks, and gives defenders a short recovery from repeated ankle-breakers. The teaching loop and simple controls are preserved. Read the [critical appraisal](docs/OPUS55_CRITICAL_APPRAISAL.md) for the measured findings and remaining design limits.

**231 tests / 29 suites and the strict build pass**, including the retained multiplayer contracts explicitly enabled in isolated tests and checks that the shipped room entry points reject access. See [current verification and release evidence](docs/verification/2026-11-17-opus55/README.md); the earlier [solo privacy release](docs/verification/2026-11-12-solo-privacy/README.md) records the multiplayer deferral.

## Basketball movement and selectable athletes — 12 November 2026

Choose **River** or **Sky** in the lobby, then choose a colour palette under Options. Sky uses a distinct adult athlete model with fitted kit and tied-back hair. Both characters have the same height, reach, movement and basketball rules. Jersey names, online choices, reconnects and the Player Lab work with both.

Movement now keeps defenders facing the ball-handler through lateral slides and retreats. Cuts and hard stops use a short compression and push-off, planted support feet hold their court position, and action clips blend out without rewinding. Dribbling retains the carrying hand after crossovers, protects the ball away from a shading defender and keeps the hand above the bounce. A continuous shooting gather and smoother spin-to-finish turn reduce ball/hand gaps and abrupt elbow flips.

The combined release passes **178 tests / 24 suites** and the strict production build. Real browser matches cover both athletes, cuts and stops, crossover/spin into a primary-action random dunk, take-off, question hold, landing, CourtBot's next drive, physical blocks, missed-steal recovery and two-student teaching contracts. [Verification evidence](docs/verification/2026-11-12-motion-roster/README.md) separates deterministic measurements, actual rendered match checks and remaining human/device validation.

## Streetball Flow, Trick Chains & Floodlit Arena

- **280 ms Input Buffering & Legitimate 2–3 Move Trick Chains**: Queue crossovers, spins, eurosteps, stepbacks, dunks, jumpers, and blocks seamlessly through active move recovery (`>= 65%` cancel window or `360 ms` combo grace into a distinct move, e.g., `Crossover -> Spin -> Windmill` or `Crossover -> Stepback -> Fadeaway`). Clean first crossovers and stepbacks protect the ball during separation, while greedy repeat move spam near a defender exposes the ball (`0.55 s` counter-steal window).
- **Learning-powered On Fire**: Three consecutive correct answers ignite Fire for that student. Fire gives 20% faster movement and +20 percentage points to shooting, capped at 95%; physical and question-based blocks still override. A wrong or unanswered question ends Fire. Makes, misses and steals do not change the learning streak. Clean trick chains continue to earn small shot setup bonuses, separately from Fire.
- **Floodlit Campus Streetball Arena & Pro Overhang Hoop**: Pro baseline-clear overhang stanchion (`z = -7.38`, zero dunk/drive stanchion clipping), spring-damped breakaway rim flex, backboard shudder, reactive LED backboard frame, woven-diamond cord net, `2048x2048` multi-plank maple court, `PCFSoftShadowMap` directional shadows in High quality (cleanly disabled in Low/Classroom), stadium floodlights, articulated 4-part courtside spectators, and two-hand triple-threat ball cradle.
- **CourtBot Chains & Mobile Hosting-Badge Clearance**: Intermediate and Advanced CourtBot execute legitimate 2-move separation chains and punish `1.0 s` missed-swipe freezes while preserving delayed observations. On `390x844` portrait viewports, both the 4-option question duel card and touch controls clear bottom-right hosting badges without scrolling.

## Polished possession — 11 November 2026

Choose **Options → Watch a possession** in the lobby to watch a drive, crossover, spin and a randomly styled take-off, answer the normal question, then see the finish and landing. Movement immediately takes control, and the match continues normally afterwards.

The player now carries 17 keyframed clips, with blended walk/jog/sprint, basketball accents, planted feet and hand/ball contact. A possession camera follows the approach, shifts for take-off and keeps the airborne action above the question card. Reduced Motion uses steady framing. Soft floor shadows and brighter arena lighting improve depth.

Recorded CC0 ball, shoe and crowd sounds sit alongside original impacts and net sounds. Two Australian announcers created with Qwen3-TTS share the captioned broadcast calls. Cues follow visible contacts, with bounded voices, immediate master mute and pause handling. The player GLB is 1.29 MB; seven audio recordings total 265 kB. Provenance, licences and rebuild instructions are in [assets/source/README.md](assets/source/README.md).

## Integrated kit and smoother motion — 11 November 2026

The singlet, shorts, sleeve and socks share the skinned body surface, removing the floating cuffs and intersecting clothing shells. Jersey names and numbers are mapped directly onto the singlet.

Movement now blends between stances and moves, with a calmer shared dribble, hand changes during crossovers, planted running support feet, a single windmill sweep, a smoother gather and a cushioned landing. Close dunk launches step clear of the rim. Open the [Player Lab](https://courtiq-spx101.netlify.app/player-lab.html) and choose **Full move sequence** to inspect a dribble, run, spin, dunk, landing and defensive recovery together. Pause holds the entire pose; an airborne preview finishes landing before a queued change of move.

## Rigged player and Player Lab — 11 November 2026

[Open the Player Lab](https://courtiq-spx101.netlify.app/player-lab.html) for an orbitable close-up with a live jersey name, two character choices, two team colours, four colour palettes, and dribble/run/defend/dunk/block/swipe demos. The rigged player also appears in normal solo and student-versus-student matches. Both players keep their own skeleton, appearance, number and jersey name.

The 65-bone Quaternius CC0 humanoid has original CourtIQ clothing, trainers, hair and jersey artwork. Keyframed locomotion from Quaternius's CC0 animation library is retargeted onto the player, with basketball accents and two-bone IK for planted stances and dunk hand contact. The original procedural rig remains playable during loading or a failed asset download. See [asset provenance and rebuilding](assets/source/README.md).

`npm run build:player` regenerates and optimises both character GLBs with pinned glTF Transform tools. The checked-in asset is used by normal `npm run build`; rebuilding it is optional. Preserve the jersey UV attribute during optimisation because names and numbers are mapped at runtime.

## Arcade controls and shot forecast

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move / Turbo | WASD or arrows / L | Joystick / white L |
| Shoot or dunk on offence / block on defence | J | Red J |
| Trick on offence / steal on defence | K | Blue K |
| Answer | 1–4 | Tap an option |
| Fullscreen | F (Esc exits) | Browser fullscreen controls |

Tap the trick key in a fixed **500 ms window**: **1 crossover, 2 spin, 3 eurostep, 4+ stepback**. Holding does not add taps. A primary action during the window commits the selected trick and buffers the finish. Moves cost stamina and recharge; repeating a trick into a close defender can expose the ball.

The primary action attempts a dunk when the player is **inside the visible blue paint and actually moving towards the hoop**. Standing, moving away or shooting outside the paint gives a jumper. Practice rotates through your unlocked finishes. To repeat a move, open **Options → Practice dunk** and choose a style, then start practice or select **Watch a possession**. Between the Legs, Backboard Self-Oop and Two-Hand Tomahawk are available from the first game. Career matches keep their unlock rotation.

On defence, press or hold **J** during the dunk take-off. The jump faces the attacker automatically, with a **2.6 m** reach and a wider reaction window. Distance, court position, recovery and timing still matter. Both physical swats and question-based blocks override shooting boosts, while correct answers still earn learning credit.

**K** immediately swipes for a steal on defence. A missed swipe roots the defender for **1 full second**. Swipes retain their reach, stamina and cooldown requirements. A steal changes possession at the live location and does not count as an incorrect or unanswered question.

In **student-versus-student rooms**, both students receive the same question, choices, reading period and answer deadline. Choice order can differ. Public online payloads omit answer keys and explanations until resolution. Each student gets their own correct/incorrect/unanswered verdict and selected-option feedback. Neither can dismiss the other student's explanation: both confirm Continue before play resumes.

Each student's HUD tracks **three consecutive correct answers** towards **“ON FIRE!”**. Fire gives **20% faster movement** and **+20 percentage points** to shooting, up to 95%. The third correct answer boosts that shot too. Wrong or unanswered questions reset the streak; a basketball miss or block does not. Learning results remain separate from basketball scores.

All **255 wrong choices across the original 85 questions** have a specific explanation, derived from the existing course questions and reasoning. These new rationales are **draft additions for instructor review**; original stems, choices, answer keys, explanations and source references are unchanged. Custom packs can supply `optionFeedback` keyed by stable option ID; packs without it retain their existing explanation.

Solo settings pause the match. The former default action keys migrate to J, K and L. Custom mappings remain available. CourtBot reads delayed attacker motion to close on step-backs and cut off driving lanes. Two Australian announcers split 16 captioned calls evenly, with one voice per call. The sound toggle silences spoken calls. [Broadcast audio credits](public/assets/audio/README.md)

The floor shows the attacker's chance of scoring if they answer correctly halfway through the answer time and avoid a block. The forecast uses the same shot model as the match, including distance from the defender, turbo, tricks and the Fire boost a correct answer can trigger. The zone anchors come from 2023–24 league shooting (69.9% at 0–3 feet, 44.6% at 10–16 feet and 36.6% on threes). CourtIQ scales the unboosted chance to 32% of those anchors and interpolates game-tuned contest penalties at the NBA's 2-, 4- and 6-foot tracking thresholds. [League shooting table](https://www.basketball-reference.com/leagues/NBA_2024_shooting.html) · [NBA closest-defender dashboard](https://www.nba.com/stats/teams/shots-closest-defender)

## Fluid defence, simpler lobby and 2K benchmark — 12 November 2026

Defenders keep moving while off balance and can steer during a block jump at 72% of normal speed. Body contact yields and preserves sliding around the opponent, with small motion steps to prevent tunnelling. The deliberate one-second missed-steal freeze and the shared-question pause remain in place.

The lobby now starts with **Play computer / Play a classmate**, your name and question topic. **Options** contains difficulty, appearance, timing, match length, sound/controls, the possession preview, Player Lab and teacher tools. Online rooms show the code, players and readiness; **Leave room** releases the pre-match slot and resets readiness. Custom imported packs are available for computer matches; online topics use the server's bundled packs.

The [NBA 2K Blacktop benchmark report](docs/research/NBA_2K_BLACKTOP_BENCHMARK_2026-11-12.md) compares the current game with published 2K27/2K26 mechanics and inspected 1-on-1 footage. It sets out the next player motor, animation/contact, finishing, graphics, networking and teaching work, with priorities and proposed acceptance targets. Sampled footage and publisher material are distinguished from unperformed hands-on retail testing.

Current validation and limitations are recorded in [the release evidence](docs/verification/2026-11-12-fluid-lobby/README.md).

## Quick Start

### Prerequisites
- **Node.js** 18+ and **npm**

### Install & Run

```bash
# 1. Install dependencies
npm install

# 2. Run the automated test suite (141 tests across 19 files)
npm test

# 3. Start the Vite development server (Solo mode vs. AI & Content Validator)
npm run dev

# 4. Build production bundle and run the authoritative server (HTTP + WebSocket on port 8787)
npm run build
npm run server
```

---

## Controls & Accessibility

| Action | Desktop Keyboard (Default, Remappable) | Touch / Tablet |
| :--- | :--- | :--- |
| **Move** | `WASD` or Arrow Keys | Left Virtual Joystick |
| **Sprint** | `Shift` | `SPRINT` Button |
| **Shoot** | `Space` | `SHOOT` Button |
| **Select Answer (A–D)** | `1`, `2`, `3`, `4` | Four Large Option Buttons (`≥ 44px` targets) |
| **Settings / Pause** | `Escape` | Top-Right `Settings & Controls` Button |

### Built-In Input Safeguards
- Movement and shooting keys are ignored while a question duel is active.
- Holding `Space` to shoot **cannot** accidentally trigger an answer option.
- Keyboard `event.repeat` is ignored so held keys never submit multiple answers.
- During the protected reading period ($2.0\text{ s}$ default), answer buttons are visibly locked (`Reading Period…`) before unlocking simultaneously for both players.
- Each player receives **exactly one** locked submission per shot duel.

### Accessibility Features
- **High-Contrast UI**: High-contrast text badges (`2PT`, `3PT`, `BLOCK READY`, `LOCKED`) never rely on colour alone.
- **Reduced Motion Mode**: Toggleable in Settings; dampens camera zoom/sway and particle flashes during slow-motion duels.
- **Graphics Quality Selector**: Switch between `High` and `Low / Classroom` rendering profiles for older laptops and tablets.
- **Remappable Keys**: Rebind movement, sprint, shoot, and answer keys (`1–4`) directly in the Settings modal.

---

## Game Modes & Presets

### Modes
1. **Solo vs. CourtBot AI**: Play offline or online against an AI opponent (`Beginner / Rookie`, `Intermediate / Varsity`, or `Advanced / Pro`) whose answer correctness and response time are committed at duel start using seeded probability distributions.
2. **Full Possession Preview**: Drives through a crossover, spin and random dunk into the normal question duel in one click. Movement immediately takes over; the match continues after the finish.
3. **Classmate multiplayer — reserved for a later version**: Current UI and public room endpoints are disabled. The retained WebSocket/HTTP implementation and tests are documented in [the multiplayer roadmap](docs/roadmap/MULTIPLAYER.md).
4. **Teacher Question-Pack Validator**: Paste or load custom JSON question packs in the browser to validate schema compliance, option uniqueness, reading windows, and explanations, then playtest immediately.

### Timing Presets
| Preset | Question Window ($T$) | Protected Reading ($R$) | Speed Bonus Weight |
| :--- | :---: | :---: | :---: |
| **Arcade** | $9\text{ s}$ | $1.5\text{ s}$ | $0.45$ |
| **Standard** | $12\text{ s}$ | $2.0\text{ s}$ | $0.35$ |
| **Extended Reading (Learning)** | $16\text{ s}$ | $3.5\text{ s}$ | $0.20$ |
| **Untimed Practice** | Untimed ($60\text{ s}$) | $2.0\text{ s}$ | $0.00$ (Fixed $+0.55$ accuracy bonus) |

### Session Length Presets
- **Quick Match**: First to $7$ points, maximum $6$ possessions each.
- **Standard Match**: First to $11$ points, maximum $10$ possessions each.
- **Extended Match**: First to $15$ points, maximum $14$ possessions each.
- **Equal-Possession Fairness**: Both players always receive an equal number of attacking possessions before a winner is declared, with paired sudden-death overtime possessions if tied.

---

## Course campaigns

Choose SPX101 for the Campus Arena or SPX100 for the Alex Headland Blacktop. Each campaign has 12 teaching weeks with three short matches per week. Challenge mode shows illustrated portraits of your selected athlete and the rival before tip-off. Practice gives direct access to every week.

The same question rotation follows a weekly bank through challenge and practice in the current browser. The two campaigns save their wins and gear separately. Signature dunks are shared. A newly unlocked signature is used on the next dunk attempt. It then joins the ordinary dunks and earlier signatures in the random rotation. The Meteor can still be used from inside the arc outside normal dunk range.

Ross Clark is the last opponent in each course. He uses the five highest signature dunks and makes every unblocked three-pointer. A victory displays the course's completion code and an email link for the student to share their result.

## Weekly question banks

| Week | SPX101 questions | SPX100 topic | SPX100 questions |
| ---: | ---: | --- | ---: |
| 1 | 20 | Movement, health and professional roles | 20 |
| 2 | 52 | Measuring physical activity and sedentary behaviour | 24 |
| 3 | 20 | Movement guidelines and exercise dose | 20 |
| 4 | 20 | Initial consultation, consent and screening | 20 |
| 5 | 40 | Physical activity and disease prevention | 20 |
| 6 | 20 | Sedentary behaviour and whole-day movement | 20 |
| 7 | 20 | Behaviour change and communication | 20 |
| 8 | 20 | Social determinants of health and participation | 20 |
| 9 | 45 | Movement equity and systems | 20 |
| 10 | 20 | Behaviour change models in practice | 20 |
| 11 | 20 | Physical activity across the lifespan | 20 |
| 12 | 20 | Integrated physical activity programming | 20 |

The bundled formative questions draw on the published SPX101 learning material and the SPX100 canonical chatbot knowledge base dated 21 October 2026. Practice feedback includes the correct answer, explanation and a teaching reference.

---

## Deploying to Netlify

This repository includes [`netlify.toml`](./netlify.toml) and serverless functions in [`netlify/functions/`](./netlify/functions):
- `netlify/functions/room.ts` (`/api/room`): Authoritative 2-player room synchronization for serverless Netlify deployments.
- `netlify/functions/health.ts` (`/api/health` & `/api/packs`): Health and question-pack metadata endpoint.

### Deploy via Netlify CLI
```bash
npm run build
npx netlify-cli deploy --prod
```

---

## Documentation

- **[`HANDOFF.md`](./HANDOFF.md)**: Complete technical, mathematical, architectural, and operational handoff guide.
- **[`project-profile.md`](./project-profile.md)**: Build & Verify safeguard profile.
- **[`verification-ledger.json`](./verification-ledger.json)**: Machine-readable verification evidence ledger.

## CourtBot positioning fix — 31 October 2026

CourtBot now commits to a driving lane, routes around a planted defender, slows down near its destination and finishes close-range opportunities instead of waiting for an open shot until the movement clock is almost gone. It can use separation moves, recover from the baseline/backboard area and return to a wing defender position. Steal attempts check exposed-ball reach, facing, stamina and recovery/cooldown availability. Difficulty-specific reaction delays and pre-committed course-question answers are retained.

Regression evidence: the original crowded-rim scenario delayed its shot until 12.4s; the same seeded case now finishes promptly. A comparison of 240 seeded first-possession scenarios across all three difficulties (crowded rim, lane defender, behind basket and open floor) reduced late-clock fallback shots from 62 to 0. This is deterministic simulation evidence; subjective game balance still requires playtesting.
