import { AI_DIFFICULTY_PRESETS, COURT_GEOMETRY, type AiDifficultyId } from '../config/balance';
import { computeDistance2D, type CourtPoint2D } from './block';
import { clamp } from './timing';

export type MovementCue = 'drive' | 'retreat' | 'left' | 'right' | 'hold';
export type GuardResponse = 'protect-rim' | 'cut-off' | 'close-out' | 'contain' | 'recover';

interface ForecastFrame {
  observed: CourtPoint2D;
  predicted: CourtPoint2D;
  guard: CourtPoint2D;
  guardTarget: CourtPoint2D;
  trail: CourtPoint2D[];
  reactionDelaySec: number;
  horizonSec: number;
  cue: MovementCue;
  response: GuardResponse;
}
export interface ForecastCheck extends ForecastFrame {
  actual: CourtPoint2D;
  errorM: number;
  baselineErrorM: number;
}
export interface DefensiveForecast extends ForecastFrame {
  lastCheck: ForecastCheck | null;
}

interface Sample extends CourtPoint2D { time: number }
type Candidates = [CourtPoint2D, CourtPoint2D, CourtPoint2D];
interface Pending { at: number; candidates: Candidates; frame: ForecastFrame }

export interface MovementTracker {
  history: Sample[];
  pending: Pending[];
  loss: [number, number, number];
  nextCheck: number;
  forecast: DefensiveForecast | null;
}
export function createMovementTracker(): MovementTracker {
  return { history: [], pending: [], loss: [0, 0, 0], nextCheck: 0, forecast: null };
}

function positionAt(history: Sample[], time: number): CourtPoint2D {
  let i = history.length - 1;
  while (i > 0 && history[i].time > time) i--;
  const a = history[i], b = history[i + 1];
  if (!b) return { x: a.x, z: a.z };
  const f = clamp((time - a.time) / (b.time - a.time), 0, 1);
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
}

function bounded(x: number, z: number): CourtPoint2D {
  return { x: clamp(x, COURT_GEOMETRY.minX, COURT_GEOMETRY.maxX),
    z: clamp(z, COURT_GEOMETRY.minZ, COURT_GEOMETRY.maxZ) };
}

const rim = { x: COURT_GEOMETRY.hoopX, z: COURT_GEOMETRY.hoopZ };
const horizonByLevel = { beginner: 0.48, intermediate: 0.44, advanced: 0.40 };
const trustByLevel = { beginner: 0.25, intermediate: 0.76, advanced: 1 };

function classifyCue(speed: number, inward: number, lateral: number): MovementCue {
  if (speed < 0.85) return 'hold';
  if (inward < -1.4 && -inward > Math.abs(lateral) * 0.7) return 'retreat';
  if (Math.abs(lateral) > Math.max(1.5, inward * 0.90)) return lateral < 0 ? 'left' : 'right';
  return 'drive';
}

function chooseResponse(cue: MovementCue, inside: number): GuardResponse {
  if (cue === 'retreat') return 'close-out';
  if (inside < -0.15) return 'recover';
  if (cue === 'drive') return 'protect-rim';
  return cue === 'hold' ? 'contain' : 'cut-off';
}

/**
 * One possession of online expert weighting. Forecasts are timestamped from the last
 * visible sample. A candidate's weight can change only once that future sample has
 * come through the same perception delay. No buttons, action labels or player velocities.
 */
export function trackBallHandler(
  tracker: MovementTracker, time: number, handler: CourtPoint2D, guard: CourtPoint2D,
  difficulty: AiDifficultyId, pressure: boolean,
) {
  const reactionDelaySec = AI_DIFFICULTY_PRESETS[difficulty].reactionDelayMs / 1000;
  const horizonSec = horizonByLevel[difficulty];
  const history = tracker.history;
  // Retain enough history for interpolation even at the maximum supported 250 ms step.
  while (history.length > 2 && history[1].time < time - reactionDelaySec - 0.55) history.shift();
  if (!history.length || history[history.length - 1].time < time) history.push({ time, x: handler.x, z: handler.z });
  let visible = history.length - 1;
  while (visible > 0 && history[visible].time > time - reactionDelaySec + 1e-9) visible--;
  const seenTime = history[visible].time;
  const observed = { x: history[visible].x, z: history[visible].z };
  const trail = [positionAt(history, seenTime - 0.20), positionAt(history, seenTime - 0.10), observed];
  const speedX = clamp((observed.x - trail[1].x) / 0.10, -12, 12);
  const speedZ = clamp((observed.z - trail[1].z) / 0.10, -12, 12);
  const speed = Math.hypot(speedX, speedZ);
  const rimDistance = Math.max(0.01, computeDistance2D(observed, rim));
  const rimX = (rim.x - observed.x) / rimDistance, rimZ = (rim.z - observed.z) / rimDistance;
  const inward = speedX * rimX + speedZ * rimZ;
  const lateral = -speedX * rimZ + speedZ * rimX;
  const cue = classifyCue(speed, inward, lateral);

  let lastCheck = tracker.forecast?.lastCheck ?? null;
  while (tracker.pending.length && tracker.pending[0].at <= seenTime) {
    const { at, candidates, frame } = tracker.pending.shift()!;
    const actual = positionAt(history, at);
    for (let i = 0; i < candidates.length; i++) {
      tracker.loss[i] = 0.77 * tracker.loss[i] + 0.23 * computeDistance2D(candidates[i], actual);
    }
    lastCheck = { ...frame, actual, errorM: computeDistance2D(frame.predicted, actual),
      baselineErrorM: computeDistance2D(frame.observed, actual) };
  }

  // Three possible continuations: maintain velocity, brake, or arc toward the hoop.
  const stride = horizonSec;
  const brakeTime = 0.12 * (1 - Math.exp(-horizonSec / 0.12));
  const turn = inward < -0.5 ? 0.1 : 0.58;
  const candidates: Candidates = [
    bounded(observed.x + speedX * stride, observed.z + speedZ * stride),
    bounded(observed.x + speedX * brakeTime, observed.z + speedZ * brakeTime),
    bounded(observed.x + ((1 - turn) * speedX + turn * speed * rimX) * stride,
      observed.z + ((1 - turn) * speedZ + turn * speed * rimZ) * stride),
  ];
  const prior = [0.57, 0.16, 0.27];
  const weights = prior.map((p, i) => p * Math.exp(-1.4 * tracker.loss[i]));
  const total = weights[0] + weights[1] + weights[2];
  const predicted = { x: 0, z: 0 };
  for (let i = 0; i < candidates.length; i++) {
    predicted.x += weights[i] * candidates[i].x / total;
    predicted.z += weights[i] * candidates[i].z / total;
  }

  // Hold the inside angle. Racing a faster ball handler to the touchline exposes
  // the direct route to the basket. Respect a retreat by stepping up for the shot.
  const trust = trustByLevel[difficulty];
  const pathX = observed.x + (predicted.x - observed.x) * trust;
  const pathZ = observed.z + (predicted.z - observed.z) * trust;
  const remaining = Math.max(0.01, Math.hypot(rim.x - pathX, rim.z - pathZ));
  const inside = (guard.x - observed.x) * rimX + (guard.z - observed.z) * rimZ;
  const response = chooseResponse(cue, inside);
  const gaps = { 'close-out': 0.75, recover: 3.0, contain: 1.50 };
  const gap = response === 'protect-rim' || response === 'cut-off'
    ? 1.55 + Math.min(1.3, Math.abs(lateral) * 0.17)
    : gaps[response];
  const guardRadius = computeDistance2D(guard, rim);
  const laneOffset = Math.abs(-(guard.x - observed.x) * rimZ + (guard.z - observed.z) * rimX);
  // When already square in the lane, meet the drive at the edge of the restricted
  // area. A defender who backs up all the way to the hoop can be pushed beneath it.
  const squareToDrive = cue === 'drive' && inside > 0.30 && laneOffset < 1.05 && guardRadius < 3.3;
  const cushion = pressure ? gap * 0.87 : gap;
  const takeInside = Math.min(remaining * 0.67, cushion) / remaining;
  const guardTarget = squareToDrive
    ? bounded(observed.x + rimX * (0.65 + inward * reactionDelaySec), observed.z + rimZ * (0.65 + inward * reactionDelaySec))
    : bounded(pathX + (rim.x - pathX) * takeInside, pathZ + (rim.z - pathZ) * takeInside);
  guardTarget.z = Math.max(rim.z + 0.42, guardTarget.z);
  const frame: ForecastFrame = { observed, predicted, guard: { x: guard.x, z: guard.z },
    guardTarget, trail, reactionDelaySec, horizonSec, cue, response };

  // Queue film at most eight times a second, only once a delayed sample is available.
  if (time - reactionDelaySec >= history[0].time && seenTime >= tracker.nextCheck) {
    tracker.pending.push({ at: seenTime + horizonSec, frame, candidates });
    tracker.nextCheck = seenTime + 0.125;
  }
  tracker.forecast = { ...frame, lastCheck };
  return { forecast: tracker.forecast, speed, inside };
}
