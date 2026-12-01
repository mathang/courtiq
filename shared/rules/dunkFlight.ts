import { FINAL_DUNK_LEVEL } from '../campaign/progression';
import { COURT_GEOMETRY } from '../config/balance';
import type { PlayerSimState } from './matchStateMachine';
import { motionCurve, smoothMotion, unit } from './motionCurves';

export const DUNK_GRAVITY_MPS2 = 9.81;
export const STANDARD_DUNK_RISE_M = 1.84;
export const DUNK_GATHER_SEC = 0.16;
export const DUNK_FINISH_ANGLE = -2.6;
export const DUNK_FINISH_HAND = {
  x: .28, y: 1.53 - .62 * Math.cos(DUNK_FINISH_ANGLE), z: -.62 * Math.sin(DUNK_FINISH_ANGLE),
};
export const DUNK_RELEASE_HEIGHT_M = COURT_GEOMETRY.hoopY + .15;
const releaseRise = DUNK_RELEASE_HEIGHT_M - DUNK_FINISH_HAND.y;
type Launch = Pick<PlayerSimState, 'x' | 'z' | 'facingAngle' | 'dunkStyle' | 'campaignDunkLevel'>;
type Finisher = Launch & Pick<PlayerSimState, 'finishElapsedSec' | 'finishResolutionSec'>;

function timing(level: number) {
  const heightMultiplier = 1 + 4 * level / FINAL_DUNK_LEVEL;
  const peakRiseM = STANDARD_DUNK_RISE_M * heightMultiplier;
  const verticalTakeoffMps = Math.sqrt(2 * DUNK_GRAVITY_MPS2 * peakRiseM);
  const apexSec = verticalTakeoffMps / DUNK_GRAVITY_MPS2;
  const airtimeSec = 2 * apexSec;
  // Solve the descending branch at the height where the outstretched hand meets the ring.
  const rimSec = apexSec + Math.sqrt(2 * (peakRiseM - releaseRise) / DUNK_GRAVITY_MPS2);
  // A physical jump five times higher needs sqrt(5) times the speed and airtime.
  // Slow presentation by the reciprocal to keep the athlete's visible vertical speed comparable.
  const playbackRate = 1 / Math.sqrt(heightMultiplier);
  return { heightMultiplier, peakRiseM, verticalTakeoffMps, airtimeSec, apexSec, rimSec, playbackRate,
    gatherSec: DUNK_GATHER_SEC, holdElapsedSec: DUNK_GATHER_SEC + apexSec / playbackRate,
    rimResolutionSec: (rimSec - apexSec) / playbackRate, landingResolutionSec: apexSec / playbackRate };
}

const tiers = Array.from({length: FINAL_DUNK_LEVEL + 1}, (_, level) => timing(level));

const oopTiming={...tiers[0],gatherSec:.58,holdElapsedSec:.58+tiers[0].apexSec};

export function dunkTiming(level = 0, style?: PlayerSimState['dunkStyle']) {
  if (style==='backboard-self-oop' && !level) return oopTiming;
  return tiers[Math.max(0, Math.min(FINAL_DUNK_LEVEL, Math.trunc(level)))] ?? tiers[0];
}

export function dunkFlight(p: Launch) {
  const flight = dunkTiming(p.campaignDunkLevel,p.dunkStyle);
  const yaw = p.facingAngle + (p.dunkStyle === 'reverse' ? Math.PI : 0);
  const rimX = COURT_GEOMETRY.hoopX, rimZ = COURT_GEOMETRY.hoopZ;
  const finishX=p.dunkStyle==='two-hand-tomahawk'?0:DUNK_FINISH_HAND.x;
  const handX = Math.cos(yaw) * finishX + Math.sin(yaw) * DUNK_FINISH_HAND.z;
  const handZ = -Math.sin(yaw) * finishX + Math.cos(yaw) * DUNK_FINISH_HAND.z;
  const contactX = rimX - handX, contactZ = rimZ - handZ;
  // Under the basket the gather plants outside the ring before the body rises through its plane.
  const space = smoothMotion(1 - Math.hypot(rimX - p.x, rimZ - p.z) / .80);
  const oop=p.dunkStyle==='backboard-self-oop';
  const clear = p.dunkStyle==='two-hand-tomahawk' ? .72 : .38;
  const launchX = oop ? Math.max(-.92,Math.min(.92,p.x)) : p.x + (contactX - clear * handX - p.x) * space;
  const launchZ = oop ? Math.max(p.z,rimZ+1.72) : p.z + (contactZ - clear * handZ - p.z) * space;
  const vx = (contactX - launchX) / flight.rimSec, vz = (contactZ - launchZ) / flight.rimSec;
  const horizontalTakeoffMps = Math.hypot(vx, vz);
  return { ...flight, launchX, launchZ, vx, vz, horizontalTakeoffMps, distanceM: horizontalTakeoffMps * flight.airtimeSec };
}

/** Model seconds since toe-off. Wall time spent reading the question is omitted. */
export function dunkFlightClock(p: Finisher, flight = dunkTiming(p.campaignDunkLevel,p.dunkStyle)): number {
  if (p.finishResolutionSec >= 0) return Math.min(flight.airtimeSec, flight.apexSec + p.finishResolutionSec * flight.playbackRate);
  return Math.min(flight.apexSec, Math.max(0, p.finishElapsedSec - flight.gatherSec) * flight.playbackRate);
}

export function dunkAirPose(p: Finisher) {
  const f = dunkFlight(p);
  if (p.finishElapsedSec < f.gatherSec && p.finishResolutionSec < 0) {
    const plant = smoothMotion(p.finishElapsedSec / f.gatherSec);
    const crouch = motionCurve(p.finishElapsedSec - (f.gatherSec-DUNK_GATHER_SEC), [
      [0, 0, 0], [.09, -.135, 0], [DUNK_GATHER_SEC, 0, f.verticalTakeoffMps * f.playbackRate],
    ]);
    return { x: p.x + (f.launchX - p.x) * plant, z: p.z + (f.launchZ - p.z) * plant, y: crouch, progress: 0 };
  }
  const t = dunkFlightClock(p, f);
  return { x: f.launchX + f.vx * t, z: f.launchZ + f.vz * t,
    y: t >= f.airtimeSec ? 0 : (f.verticalTakeoffMps - .5 * DUNK_GRAVITY_MPS2 * t) * t,
    progress: unit(t / f.airtimeSec) };
}
