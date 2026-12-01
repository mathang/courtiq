# Defending Alexandra Headland

On Advanced, the previous CourtBot often followed the attacker toward the sideline and then chased them back to the hoop. In the same 24 wide-drive trials, the update took away all 24 open finishes. The same defender left all 24 early step-back jumpers open.

## Matched possessions

The TypeScript harness drove ordinary movement, turbo, shot and trick inputs through the authoritative solo match simulation with the SPX100 Week 1 pack. The simulator started both players at their standard positions. Each of nine scripts ran on both sides with 24 seeded variations in approach angle, timing or drift. One script triggered its moves by distance to the defender. The original build was Git commit `57211e1c67b6cada128360d5718d784dee897017`. Both builds ran the same harness.

**Open paint** means the attacker reached the front of the rim within 2.5 m and the game ruled the defender ineligible to contest at that instant. Seven routes attempted a close finish. The two step-back scripts released a jumper after 0.23 s or 0.65 s. **Contested release** means that the defender was eligible for a question block in the frozen release snapshot. A steal ends the possession before release. Game scores and human learning outcomes were outside this comparison.

### Advanced at 60 Hz

| Attacking route | Open paint, previous → updated | Contested releases, previous → updated |
| --- | ---: | ---: |
| Straight sprint | 1 → 0 | 23 → 24 |
| Angled drive | 20 → 1 | 3 → 23 |
| Wide drive | 24 → 0 | 0 → 24 |
| Wide drive, hesitate, go | 18 → 5 | 0 → 19 |
| Crossover after a lateral setup | 24 → 2 | 0 → 22 |
| Late step-back shot | — | 20 → 24 |
| Early step-back shot | — | 0 → 0 |
| Crossover into spin | 8 → 0 | 14 → 24 |
| Close crossover into spin | 8 → 0 | 13 → 24 |

### Difficulty at 60 Hz

| Level | Open paint / 168, previous → updated | Contested releases / 216, previous → updated | Steals / 216, previous → updated |
| --- | ---: | ---: | ---: |
| Beginner | 168 → 121 | 20 → 59 | 0 → 0 |
| Intermediate | 119 → 30 | 93 → 154 | 0 → 1 |
| Advanced | 103 → 8 | 73 → 184 | 6 → 0 |

### Advanced across frame rates

| Input updates per second | Open paint / 168, previous → updated | Contested releases / 216, previous → updated |
| ---: | ---: | ---: |
| 10 | 137 → 6 | 24 → 178 |
| 30 | 110 → 7 | 66 → 185 |
| 60 | 103 → 8 | 73 → 184 |
| 120 | 79 → 4 | 92 → 184 |

CourtBot observed 120 ms behind live play on Advanced, 220 ms on Intermediate and 380 ms on Beginner. It blended three candidate paths using their recent prediction errors. During a wide drive it could take a shorter route between the forecast position and the hoop. A set defender could absorb more chest-first pressure while a hip contact still permitted sliding. This rule applied to human and computer defenders. A large frame was split into smaller steps while a human attacked CourtBot, consuming each button press once. Input timing still changed slightly with the update rate.

## Keyboard playtest

In Chrome, the ball handler held turbo and moved 4.41 m to the right, steered diagonally back towards the basket and attempted a dunk. On the original site the attacker released 2.28 m from the hoop. The defender was 1.17 m away but behind the attacker, and the game awarded an open attempt. In the upgraded build the attacker released 2.09 m from the hoop. The defender was 0.70 m away on the inside and swatted the take-off. Both attempts advanced to the curriculum question.

A second keyboard run used four trick taps into an early step-back jumper. Both builds allowed an open attempt 7.59 m from the basket. The upgraded defender was 4.5 m away when the shot was released.

## Reproduce the comparison

Install the locked dependencies and run the following command from the project root. Argument one sets the trials per route. Argument two sets the input interval in milliseconds. An optional third argument specifies a JSON lines output file for completed forecasts. The fourth argument selects the difficulty for that export and defaults to `advanced`.

```sh
npx tsx scripts/playtest-defence.ts 24 16.666666666666668
```

For the previous build, run the same harness in a checkout of the recorded commit, with the optional trace argument omitted. The `movementForecast.test.ts` regressions exercise delayed observations, endpoint scoring, tangential contact, and the wide-drive versus pull-up trade-off. These scripted routes support a repeatable difficulty comparison. Human controls, learned strategies and the other campaign opponent styles can produce different shot opportunities.
