import { isNewStandardDunk, standardCarryPoint, standardDunkProgress, selfOopBall } from './standardDunkMoves';
export { dunkContact } from './standardDunkMoves';
import { DUNK_FINISH_ANGLE, DUNK_RELEASE_HEIGHT_M, DUNK_GRAVITY_MPS2, dunkFlight, dunkFlightClock, dunkTiming } from './dunkFlight';
export { DUNK_FINISH_ANGLE, DUNK_FINISH_HAND } from './dunkFlight';
import type { PlayerSimState } from "./matchStateMachine";
import { smoothMotion } from "./motionCurves";
import { COURT_GEOMETRY } from "../config/balance";
export const CLASSIC_DUNK_STYLES = ["tomahawk", "windmill", "360", "reverse"] as const;
export const DUNK_STYLES = [...CLASSIC_DUNK_STYLES, "between-the-legs", "backboard-self-oop", "two-hand-tomahawk"] as const;
export type DunkStyle = (typeof DUNK_STYLES)[number];
export const DUNK_LABELS: Record<DunkStyle, string> = {
  tomahawk: "TOMAHAWK",
  windmill: "WINDMILL",
  "360": "360 SLAM",
  reverse: "REVERSE",
  "between-the-legs": "BETWEEN THE LEGS",
  "backboard-self-oop": "BACKBOARD SELF-OOP",
  "two-hand-tomahawk": "TWO-HAND TOMAHAWK",
};
export const DUNK_RANGE_M = 3.4;
export function isDunkStyle(v: unknown): v is DunkStyle {
  return typeof v === "string" && DUNK_STYLES.includes(v as DunkStyle);
}
export function dunkRig(p: PlayerSimState) {
  const flight = dunkTiming(p.campaignDunkLevel,p.dunkStyle);
  const s = smoothMotion(dunkFlightClock(p, flight) / flight.rimSec);
  const twist =
    p.dunkStyle === "360"
      ? Math.PI * 2 * s
      : p.dunkStyle === "reverse"
        ? Math.PI * s
        : 0;
  // One continuous windmill sweep; a bent-elbow cock for the tomahawk.
  const arm =
    p.dunkStyle === "windmill"
      ? -0.4 + (Math.PI * 2 + DUNK_FINISH_ANGLE + 0.4) * s
      : -0.4 +
        (DUNK_FINISH_ANGLE + 0.4) * s -
        (p.dunkStyle === "tomahawk" ? 0.85 * Math.sin(Math.PI * s) : 0);
  const lowering = 1 - smoothMotion((p.finishResolutionSec - flight.rimResolutionSec - .04) / 0.6);
  const radius =
    0.62 - (p.dunkStyle === "tomahawk" ? 0.14 * Math.sin(Math.PI * s) ** 2 : 0);
  const visibleArm = arm * lowering;
  const guide =
    p.dunkStyle === "windmill"
      ? -0.65 - 1.0 * Math.sin(Math.PI * s)
      : p.dunkStyle === "360"
        ? -1.1 - 1.1 * Math.sin(Math.PI * s)
        : arm * 0.8;
  return {
    twist,
    arm: visibleArm,
    guideArm: guide * lowering,
    hand: isNewStandardDunk(p.dunkStyle) ? standardCarryPoint(p,standardDunkProgress(p)) : {
      x: 0.28,
      y: 1.53 - radius * Math.cos(visibleArm),
      z: -radius * Math.sin(visibleArm),
    },
  };
}
export function dunkBallPosition(
  p: PlayerSimState,
  body: { x: number; y: number; z: number },
) {
  if(p.dunkStyle==='backboard-self-oop'){
    const free=selfOopBall(p);
    if(free) return free;
  }
  const rig = dunkRig(p),
    yaw = p.facingAngle + rig.twist;
  const hand = {
    x: body.x + Math.cos(yaw) * rig.hand.x + Math.sin(yaw) * rig.hand.z,
    y: body.y + rig.hand.y,
    z: body.z - Math.sin(yaw) * rig.hand.x + Math.cos(yaw) * rig.hand.z,
  };
  // Gather the actual dribble into the hand, avoiding a ball teleport at take-off.
  const t = smoothMotion(p.finishElapsedSec / 0.18);
  const origin = p.dunkBallStart ?? hand;
  return {
    x: origin.x + (hand.x - origin.x) * t,
    y: origin.y + (hand.y - origin.y) * t,
    z: origin.z + (hand.z - origin.z) * t,
  };
}

/** Send misses and swats away from the descending finisher, from any lane. */
export function dunkReboundPosition(
  p: PlayerSimState,
  outcome: 'basket' | 'miss' | 'block' | null | undefined,
) {
  const flight = dunkFlight(p);
  const initialDropMps = 1.5;
  const floor = .18;
  const fallSec = (Math.sqrt(initialDropMps ** 2 + 2 * DUNK_GRAVITY_MPS2 * (DUNK_RELEASE_HEIGHT_M - floor)) - initialDropMps) / DUNK_GRAVITY_MPS2;
  const t = Math.min(fallSec, Math.max(0, p.finishResolutionSec - flight.rimResolutionSec));
  const dx = COURT_GEOMETRY.hoopX - (flight.launchX + flight.vx * flight.rimSec);
  const dz = COURT_GEOMETRY.hoopZ - (flight.launchZ + flight.vz * flight.rimSec);
  const length = Math.hypot(dx, dz);
  const speed = outcome === 'block' ? 3.3 : outcome === 'miss' ? 2.2 : 0;
  return {
    x: COURT_GEOMETRY.hoopX + (length > 1e-6 ? dx / length : 1) * speed * t,
    z: COURT_GEOMETRY.hoopZ + (length > 1e-6 ? dz / length : 0) * speed * t,
    y: Math.max(floor, DUNK_RELEASE_HEIGHT_M - initialDropMps * t - .5 * DUNK_GRAVITY_MPS2 * t * t),
  };
}
