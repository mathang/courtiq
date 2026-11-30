import { FINAL_DUNK_LEVEL } from '../campaign/progression';
import { COURT_GEOMETRY } from '../config/balance';

/** The same rectangle used to paint the blue lane in the arena. */
export function isInPaint(p: { x: number; z: number }): boolean {
  const paint = COURT_GEOMETRY.paint;
  return p.x >= paint.minX && p.x <= paint.maxX && p.z >= paint.minZ && p.z <= paint.maxZ;
}

/** Decide from actual authoritative motion before the shot zeros velocity. */
export function isDrivingInPaint(p: { x: number; z: number; vx: number; vz: number }): boolean {
  if (!isInPaint(p)) return false;
  const dx = COURT_GEOMETRY.hoopX - p.x, dz = COURT_GEOMETRY.hoopZ - p.z;
  const distance = Math.hypot(dx, dz);
  return distance > 0.01 && (p.vx * dx + p.vz * dz) / distance >= 0.4;
}

/** The painted corner lines meet the hoop-centred three-point arc. */
function isInsideThreePointLine(p: { x: number; z: number }): boolean {
  const dx = p.x - COURT_GEOMETRY.hoopX;
  const dz = Math.max(0, p.z - COURT_GEOMETRY.hoopZ);
  return Math.abs(dx) < COURT_GEOMETRY.threePointCornerM
    && Math.hypot(dx, dz) < COURT_GEOMETRY.threePointRadiusM;
}

type DunkPosition = {
  x: number; z: number; vx: number; vz: number;
  campaignDunkUnlocked?: number; campaignDunkDebut?: number;
};

export function hasMeteorRange(p: DunkPosition): boolean {
  return p.campaignDunkUnlocked === FINAL_DUNK_LEVEL
    && (!p.campaignDunkDebut || p.campaignDunkDebut === FINAL_DUNK_LEVEL);
}

export function canAutoDunk(p: DunkPosition): boolean {
  return isDrivingInPaint(p) || (hasMeteorRange(p) && isInsideThreePointLine(p));
}
