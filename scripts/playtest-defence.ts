// Run with npx tsx scripts/playtest-defence.ts [trials-per-route] [step-ms] [trace.jsonl] [beginner|intermediate|advanced].
import { realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { ForecastCheck } from '../shared/rules/movementForecast';
import { getCampaignWeekPack } from '../content/packRegistry';
import { COURT_GEOMETRY, type AiDifficultyId } from '../shared/config/balance';
import { AuthoritativeMatchEngine, type PlayerMoveInput } from '../shared/rules/matchStateMachine';

const idle: PlayerMoveInput = { moveX: 0, moveZ: 0, sprint: false, shoot: false };
const routes = ['straight', 'angle', 'wide', 'hesitation', 'cross', 'pullback', 'early-pullup', 'double-move', 'close-cross'] as const;
type Route = typeof routes[number];
export function replayDrive(route: Route, seed: number, difficulty: AiDifficultyId, stepMs: number,
  record?: (check: ForecastCheck) => void) {
  const game = new AuthoritativeMatchEngine({
    matchId: 'drive-test', mode: 'solo', pack: getCampaignWeekPack(1, 'SPX100'),
    seed, aiDifficulty: difficulty, sessionLengthId: 'quick', roomPresetId: 'standard',
    player0: { id: 'human', pseudonym: 'Ball handler' }, player1: { id: 'bot', pseudonym: 'Defender', isAi: true },
  });
  game.startMatch();
  const side = seed % 2 ? 1 : -1;
  const variation = ((seed * 2654435761 >>> 0) / 2 ** 32) - 0.5;
  const turn = 0.44 + 0.20 * variation;
  const approach = ((seed * 1597334677 >>> 0) / 2 ** 32) - 0.5;
  let previous: ForecastCheck | null = null;
  let step = 0;
  let clock = 0;
  let cleanPaint = false;
  let closeCutAt: number | null = null;
  while (game.phase === 'Possession' && game.scoreState.currentAttacker === 0 && clock < 4.5) {
    const p = game.players[0];
    const dx = COURT_GEOMETRY.hoopX - p.x;
    const dz = COURT_GEOMETRY.hoopZ - p.z;
    const dist = Math.hypot(dx, dz);
    const input = { ...idle, sprint: true, moveX: dx / Math.max(dist, 0.1), moveZ: dz / Math.max(dist, 0.1) };
    const isPaint = dist < 2.5 && p.z > COURT_GEOMETRY.hoopZ;
    const contest = game.getLiveBlockEligibility();
    if (isPaint && !contest.eligible) cleanPaint = true;
    const at = (t: number) => clock >= t && (step - 1) * stepMs / 1000 < t;
    if (route === 'close-cross') {
      const defender = game.players[1];
      if (closeCutAt === null && Math.hypot(p.x - defender.x, p.z - defender.z) < 1.5 + variation * 0.3) {
        input.trick = 'crossover'; input.moveX = side;
        closeCutAt = clock;
      } else if (closeCutAt !== null && at(closeCutAt + 0.30)) {
        input.trick = 'spin'; input.moveX = -side;
      }
    }
    if (route === 'straight') input.moveX += variation * 0.15;
    if (route === 'angle' && clock < turn) { input.moveX = side * (0.85 + approach * 0.38); input.moveZ = -1; }
    if ((route === 'wide' || route === 'hesitation') && clock < turn + 0.12) { input.moveX = side; input.moveZ = -0.20 + approach * 0.34; }
    if (route === 'hesitation' && clock >= turn + 0.12 && clock < turn + 0.38) {
      input.moveX = 0; input.moveZ = 0; input.sprint = false;
    }
    if (route === 'cross' || route === 'double-move') {
      if (clock < turn) { input.moveX = side; input.moveZ = -0.60 + approach * 0.30; }
      if (at(turn)) { input.moveX = -side; input.trick = 'crossover'; }
    }
    if (route === 'double-move' && at(turn + 0.38)) {
      input.moveX = -side; input.trick = 'spin';
    }
    if (route === 'pullback' || route === 'early-pullup') {
      if (clock < turn) { input.moveX = side * (0.60 + approach * 0.32); input.moveZ = -1; }
      if (at(turn)) input.trick = 'stepback';
      if (clock >= turn) { input.moveX = 0; input.moveZ = 0; input.sprint = false; }
      input.shoot = clock >= turn + (route === 'early-pullup' ? 0.23 : 0.65);
    } else {
      input.shoot = isPaint || clock >= 3.8;
    }
    game.step(stepMs, [input, idle]);
    if (record) {
      const check = game.getDefensiveForecast()?.lastCheck;
      if (check && check !== previous) {
        record(check);
        previous = check;
      }
    }
    clock = ++step * stepMs / 1000;
  }
  const release = game.activeDuel?.releaseSnapshot;
  const stolen = game.attemptEvents.some(e => e.basketballOutcome === 'steal-turnover');
  if (!release && !stolen) throw new Error('Scripted possession failed to resolve');
  return { cleanPaint, stolen, contested: !!release?.blockEligibility.eligible };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const tracePath = process.argv[4];
  const traceDifficulty = process.argv[5] ?? 'advanced';
  if (!['beginner', 'intermediate', 'advanced'].includes(traceDifficulty)) {
    throw new Error('Trace difficulty must be beginner, intermediate or advanced.');
  }
  const samples: string[] = [];
  const trials = Number(process.argv[2] ?? 24);
  const stepMs = Number(process.argv[3] ?? 1000 / 60);
  if (!Number.isInteger(trials) || trials < 1 || !(stepMs >= 1 && stepMs <= 250)) {
    throw new Error('Use a positive whole trial count and a simulation step of 1–250 ms.');
  }

  for (const difficulty of ['beginner', 'intermediate', 'advanced'] as const) {
    for (const route of routes) {
      const counts = { trials, openPaint: 0, steals: 0, contestedReleases: 0 };
      for (let seed = 1; seed <= trials; seed++) {
        const record = tracePath && difficulty === traceDifficulty ? (check: ForecastCheck) => {
          samples.push(JSON.stringify({ episode: route + '-' + seed, route, seed, check }));
        } : undefined;
        const trial = replayDrive(route, seed, difficulty, stepMs, record);
        counts.openPaint += Number(trial.cleanPaint);
        counts.steals += Number(trial.stolen);
        counts.contestedReleases += Number(trial.contested);
      }
      console.log(JSON.stringify({ difficulty, route, ...counts }));
    }
  }

  if (tracePath) writeFileSync(tracePath, samples.join('\n') + '\n');
}
