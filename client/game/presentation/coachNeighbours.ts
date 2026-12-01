import { COURT_GEOMETRY, type AiDifficultyId } from '../../../shared/config/balance';
import type { ForecastCheck } from '../../../shared/rules/movementForecast';

const tables = {
  beginner: new URL('./replays/beginner.knn', import.meta.url),
  intermediate: new URL('./replays/intermediate.knn', import.meta.url),
  advanced: new URL('./replays/advanced.knn', import.meta.url),
};
const pending = new Map<AiDifficultyId, Promise<ReplayNeighbours>>();
const FEATURE_COUNT = 8;
const NEIGHBOURS = 5;

export class ReplayNeighbours {
  readonly horizon: number;
  readonly count: number;
  private readonly mean: number[];
  private readonly scale: number[];
  private readonly rows: Float32Array;

  constructor(buffer: ArrayBuffer) {
    const header = new DataView(buffer);
    if (header.getUint32(0) !== 0x43495131) throw new Error('Unrecognised replay table');
    this.count = header.getUint32(4, true);
    this.horizon = header.getFloat32(8, true);
    const dataStart = 12 + 2 * FEATURE_COUNT * 8;
    if (this.count < NEIGHBOURS || buffer.byteLength !== dataStart + 40 * this.count) throw new Error('Incomplete replay table');
    const vector = (offset: number) => Array.from({length: FEATURE_COUNT}, (_, i) => header.getFloat64(offset + 8 * i, true));
    this.mean = vector(12);
    this.scale = vector(12 + FEATURE_COUNT * 8);
    this.rows = new Float32Array(buffer, dataStart);
  }

  /** Distance-weighted Euclidean 5-NN using only scaler statistics and labelled rows from training. */
  offset(features: number[]) {
    const f = features.map((value, i) => (value - this.mean[i]) / this.scale[i]);
    const nearest: {distance: number; row: number}[] = [];
    for (let i = 0; i < this.rows.length; i += FEATURE_COUNT + 2) {
      let distance = 0;
      for (let j = 0; j < FEATURE_COUNT; j++) distance += (this.rows[i + j] - f[j]) ** 2;
      if (nearest.length === NEIGHBOURS && distance >= nearest[NEIGHBOURS - 1].distance) continue;
      nearest.push({distance, row: i});
      nearest.sort((a, b) => a.distance - b.distance);
      if (nearest.length > NEIGHBOURS) nearest.pop();
    }
    const identical = nearest[0].distance === 0;
    let dx = 0, dz = 0, sum = 0;
    for (const {distance, row} of nearest) {
      if (identical && distance > 0) break;
      const weight = identical ? 1 : 1 / Math.sqrt(distance);
      dx += weight * this.rows[row + FEATURE_COUNT];
      dz += weight * this.rows[row + FEATURE_COUNT + 1];
      sum += weight;
    }
    return [dx / sum, dz / sum];
  }

  forecast(check: ForecastCheck) {
    if (Math.abs(this.horizon - check.horizonSec) > 1e-5) throw new Error('Incompatible replay horizon');
    const [a, b] = check.trail, pos = check.observed;
    const [dx, dz] = this.offset([pos.x, pos.z, (b.x-a.x)/0.1, (b.z-a.z)/0.1,
      (pos.x-b.x)/0.1, (pos.z-b.z)/0.1, check.guard.x-pos.x, check.guard.z-pos.z]);
    const court = COURT_GEOMETRY;
    return {x: Math.max(court.minX, Math.min(court.maxX, pos.x + dx)),
      z: Math.max(court.minZ, Math.min(court.maxZ, pos.z + dz))};
  }
}

export function loadNeighbours(level: AiDifficultyId): Promise<ReplayNeighbours> {
  let model = pending.get(level);
  if (!model) {
    model = fetch(tables[level]).then(async res => {
      if (!res.ok) throw new Error('Could not load replay examples');
      return new ReplayNeighbours(await res.arrayBuffer());
    }).catch(err => {
      pending.delete(level);
      throw err;
    });
    pending.set(level, model);
  }
  return model;
}
