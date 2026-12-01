# Alexandra Headland Blacktop playtest

[Play SPX100 against Hard CourtBot](https://blacktop-lab--courtiq-spx101.netlify.app/?course=SPX100&difficulty=hard). Select **Start practice match**, make a cut during your first possession and open **Coach film**. Predict the next direction, reveal the endpoint, then choose **Compare five similar plays** to study another model on that same move.

## Release checks on 1 December 2026

| Check | Observed result |
| --- | --- |
| Matched defensive possessions | On Hard, 8 of 168 scripted rim attacks reached open paint, compared with 103 on the previous build. All 24 early step-back trials still created an open jumper. |
| Keyboard comparison with the original site | A 4.41 m lateral setup into a drive and dunk beat the original defender. With the same controls, the upgraded defender swatted the take-off. Both attempts reached the learning duel. |
| Coastal motion | Two surfers tracked the swell, crabs moved across the sand and a second dolphin sequence appeared about 28 seconds after the first. Reduced Motion held the coast still. |
| Production build and logic | Strict TypeScript and the Vite build passed. All 273 tests passed across 34 suites. |
| Full SPX100 match | Completed practice matches in Chrome at 1440 × 900 and with touch emulation at 390 × 844 and 844 × 390. Each exercised attack, defence, the question duel, feedback and the result screen. |
| Campaigns | Checked the SPX101 campus and SPX100 beach campaign finales, question rotation and the reward flow on the hosted preview. |
| Coach film on the final preview | Checked Hard selection by link, a player's directional call, measured error, on-demand model loading, frozen and resumed clocks, high and low graphics, 2D fallback, steady camera and return to the duel on desktop and phone-sized screens. |
| Frame pacing | A short 135-frame sample in headless Chrome on an Apple M4 at 1440 × 900 measured a 16.7 ms median and 16.8 ms 95th percentile in both the original site and local upgrade. Real phones, other GPUs and longer sessions can differ. |

The branch started at `57211e1`. The verified Netlify draft is `6b0e63483cff76e557dd8c7a` and the entry script is `game-B-aIPf84.js`. This preview uses its own origin and browser saves. Classroom learning outcomes, playability for first-time human players and commercial parity require independent evaluation.

[Defender routes, results and reproduction](defence-playtest.md) · [Nori and five-neighbour methods and results](../../movement-forecast-benchmark.md) · [Original venue artwork](../../../assets/source/venue-artwork.md)
