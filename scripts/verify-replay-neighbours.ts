// Compare browser forecasts with every held-out Python 5-NN output saved by --parity-cases.
import {readFileSync} from 'node:fs';
import {ReplayNeighbours} from '../client/game/presentation/coachNeighbours';

const [tablePath, casesPath] = process.argv.slice(2);
if (!tablePath || !casesPath) throw new Error('Provide a .knn table path and a reference-cases JSON path');
const bytes = Uint8Array.from(readFileSync(tablePath));
const model = new ReplayNeighbours(bytes.buffer);
const cases: {features: number[]; offset: [number, number]}[] = JSON.parse(readFileSync(casesPath, 'utf8'));
let maxError = 0;
const timings: number[] = [];
for (const record of cases) {
  const start = performance.now();
  const [dx, dz] = model.offset(record.features);
  timings.push(performance.now() - start);
  maxError = Math.max(maxError, Math.hypot(dx-record.offset[0], dz-record.offset[1]));
}
timings.sort((a,b) => a-b);
console.log({bytes: bytes.length, examples: model.count, queries: cases.length, maxDifferenceM: maxError,
  medianQueryMs: timings[Math.floor(timings.length/2)]});
if (!cases.length || !Number.isFinite(maxError) || maxError > 0.001) throw new Error('Reference parity exceeded 1 mm');
