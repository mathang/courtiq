# Can a movement model help a basketball defender?

The Alexandra Headland defender reads a short trail of observed positions. On Advanced, the newest position is 120 ms old. The model forecasts the attacker's position 400 ms after that observation, leaving about 280 ms of lead from decision time. It blends continuing at the observed velocity, braking and bending towards the rim. Errors on completed forecasts adjust the weights during the possession. The defender uses the projected position and its angle to the hoop to choose where to move.

In **Coach film**, move on your attacking possession, open the film button, and make a directional call. Reveal the play to see where the attacker actually went, where the model expected them to go, and where the defender aimed to move. A shorter endpoint error is better. The hold-position comparison measures how far the attacker travelled from the last observed point. Read directions use the larger court-axis displacement. Movement under 0.25 m counts as holding position. Select **Compare five similar plays** to add the purple diamond and compare the live forecast with a five-neighbour model on the same read. The game keeps up to eight moving reads in memory for the current match.

## Offline comparison on 1 December 2026

All six methods forecast the same 400 ms endpoint on 831 moving reads from 189 held-out simulated possessions. Each possession received equal weight in the mean. These tests use public Nori-6M weights. The measurements apply to these nine scripted attack families in CourtIQ. The benchmark uses the final Advanced (Hard) defender.

| Forecast method | Mean endpoint error |
| --- | ---: |
| Hold the last position | 2.776 m |
| Continue at constant velocity | 1.843 m |
| Live adaptive movement model | 1.707 m |
| Ridge regression on labelled replays | 1.382 m |
| Five-neighbour regression on labelled replays | 0.519 m |
| Nori-6M on labelled replays | 0.455 m |

Nori gained about 6 cm over five-neighbour regression. Both methods had examples of the attack families used in testing, exposing patterns in the scripted cuts and recovery moves. The game model starts fresh each possession. Evaluating an unseen attack family or human-controlled possessions would answer a different question. These scores measure forecast accuracy. The end-to-end defensive playtest separately measures whether a defender actually contests a drive.

Nori took a median **7.92 s** for the two coordinates of one new forecast over five warm CPU queries. This timing reflects this Python implementation on an Apple M4 using two PyTorch threads. The 400 ms forecast would already be stale at that latency. Replay study gives a coach time to inspect it.

## Method and reproduction

- The engine played nine attacks on Advanced with 96 seeds each, including mirrored sides and variation in cut timing and approach angle. It recorded 4,397 completed forecasts across 864 possessions. We kept examples with at least 0.08 m of motion between the oldest and newest observations.
- Both attack sides contributed 12 held-out seeds each. Every route belonging to a seed stayed in the same partition. Within the training partition, sampling began at a seeded offset in each possession and kept at most one read per four observed forecasts. The training context contained 775 labelled reads from 615 possessions.
- The test used every eligible moving read apart from 71 whose feature vectors exactly matched a training vector after rounding to six decimal places. The 831 remaining reads span 189 possessions. Within-possession reads overlap in time, so error was averaged first within possession, then across possessions.
- Eight inputs describe the observed attacker position (x, z), two successive velocities from three samples spaced 100 ms apart, and defender position relative to the observed attacker (x, z). The target is future displacement along each axis. Inputs exclude button presses, future positions, script identities and seed numbers. Endpoints are clipped to the playable court.
- Ridge uses a fixed penalty of 1. Five-neighbour regression uses Euclidean distance and inverse-distance weighting. Its deployed tables use 32-bit examples with table order to resolve equal distances at the fifth neighbour. Both use feature standardisation fitted on the training partition. Nori uses one unmodified scalar regressor per coordinate and the same labelled context. All settings were fixed for the reported comparison.
- The test environment used macOS 26.6.2, Apple M4 CPU, Python 3.12, synthefy-nori 0.13.0, PyTorch 2.13.0, NumPy 2.5.5 and scikit-learn 1.9.1. The Nori checkpoint is Synthefy/Nori revision `1aca005143362552bb56c62e110ab77767cf4f77`, SHA-256 `a13b2bc31d8db24d17bae6d04844e0adf669e446087b0b7a34c7b05045d61323`, 47,314,219 bytes. [Publisher's model card](https://huggingface.co/Synthefy/Nori/blob/1aca005143362552bb56c62e110ab77767cf4f77/README.md) · [Nori implementation](https://github.com/Synthefy/synthefy-nori)

Run these commands from the game checkout with its Node dependencies installed. The Python environment and generated replay file are independent of the web build.

~~~sh
npx tsx scripts/playtest-defence.ts 96 16.666666666666668 /tmp/courtiq-traces.jsonl
python3.12 -m venv /tmp/courtiq-nori-env
/tmp/courtiq-nori-env/bin/python -m pip install synthefy-nori==0.13.0 torch==2.13.0 numpy==2.5.5 scikit-learn==1.9.1
curl --fail --location https://huggingface.co/Synthefy/Nori/resolve/1aca005143362552bb56c62e110ab77767cf4f77/nori.pt -o /tmp/courtiq-nori.pt
/tmp/courtiq-nori-env/bin/python scripts/benchmark-nori.py /tmp/courtiq-traces.jsonl /tmp/courtiq-nori.pt
~~~

Omit the checkpoint argument to run the five reference methods alone. On-court prediction and Coach film run in the browser without these Python packages or Nori weights.

## Five-neighbour replay models

Coach film loads a small, same-origin table on the student's first request for the comparison. Each difficulty uses its own forecast horizon. Each table contains training-partition examples from simulated play, their displacement labels and their feature-scaling statistics. The student's inputs and forecast stay on their device. The chosen five examples influence the replay overlay only.

| Difficulty | Horizon | Training reads | Held-out reads / possessions | Mean neighbour error | Mean live error | Table size |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Easy | 480 ms | 451 | 382 / 120 | 0.628 m | 2.272 m | 18,180 B |
| Normal | 440 ms | 597 | 625 / 150 | 0.507 m | 2.082 m | 24,020 B |
| Hard | 400 ms | 775 | 831 / 189 | 0.519 m | 1.707 m | 31,140 B |

In a separate browser playtest, keyboard controls drove the attacker back and right with turbo on Hard. On one read the live model missed by 1.18 m, the five-neighbour model by 3.14 m, and holding position by 3.55 m. This single counterexample shows students how the ranking can change on a movement outside the scripted drive patterns.

The runtime's two coordinate offsets matched Python's independent reference implementation on all 1,838 held-out queries. Median query times in the JavaScript runtime on the development Mac were 0.011–0.015 ms, excluding loading. Network transfer time depends on the connection.

To regenerate a table in the checkout and verify it against every held-out reference query, run the following for each level. The trace CLI accepts `beginner`, `intermediate` and `advanced`.

~~~sh
level=advanced
npx tsx scripts/playtest-defence.ts 96 16.666666666666668 "/tmp/courtiq-${level}.jsonl" "$level"
/tmp/courtiq-nori-env/bin/python scripts/benchmark-nori.py "/tmp/courtiq-${level}.jsonl" --export-table "client/game/presentation/replays/${level}.knn" --parity-cases "/tmp/courtiq-${level}-reference.json"
npx tsx scripts/verify-replay-neighbours.ts "client/game/presentation/replays/${level}.knn" "/tmp/courtiq-${level}-reference.json"
~~~
