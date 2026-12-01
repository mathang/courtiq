import * as THREE from 'three';
import { DUNK_GRAVITY_MPS2, dunkFlight, dunkFlightClock, dunkTiming } from '../../../shared/rules/dunkFlight';
import { smoothMotion } from '../../../shared/rules/motionCurves';
import { getAirPose } from '../../../shared/rules/streetMoves';
import type { PlayerSimState } from '../../../shared/rules/matchStateMachine';

export interface CampaignStunt {
  turn: THREE.Quaternion;
  pivotHeight: number;
  fireball: number;
  /** Direction opposite the projectile's velocity and elapsed physical time for its wake. */
  meteorWake?: { direction: THREE.Vector3; seconds: number };
  legwork: SignatureLegwork;
}

const locations = new THREE.Vector3();
const yawAxis = new THREE.Vector3(0, 1, 0);
const lateralAxis = new THREE.Vector3();
const forwardAxis = new THREE.Vector3();
const rotation = new THREE.Quaternion();

// Turn about the athlete's centre while the shared projectile carries them to the ring.
export function campaignStunt(p: PlayerSimState, tier: number, finale: number, reducedMotion: boolean): CampaignStunt | undefined {
  if (p.finishKind !== 'dunk' || !tier) return;
  const flight = dunkTiming(tier,p.dunkStyle);
  if (p.finishResolutionSec >= flight.rimResolutionSec) return;
  const airborneSec = dunkFlightClock(p, flight);
  const travel = airborneSec / flight.rimSec;
  // Use near-constant rotation through the middle so a triple flip can be counted.
  const easeWindow = .14;
  const ramp = (t: number) => t * t / (2 * easeWindow);
  const u = (travel < easeWindow ? ramp(travel) : travel > 1 - easeWindow
    ? 1 - easeWindow - ramp(1 - travel) : travel - easeWindow / 2) / (1 - easeWindow);
  const fullTurn = Math.PI * 2 * u;
  const [twists, flips, rolls] = TURNS[Math.min(tier, TURNS.length) - 1];
  const spin = reducedMotion ? 0 : fullTurn;
  lateralAxis.set(Math.cos(p.facingAngle), 0, -Math.sin(p.facingAngle));
  forwardAxis.set(Math.sin(p.facingAngle), 0, Math.cos(p.facingAngle));
  const turn = new THREE.Quaternion().setFromAxisAngle(yawAxis, twists * spin);
  turn.multiply(rotation.setFromAxisAngle(lateralAxis, flips * spin));
  turn.multiply(rotation.setFromAxisAngle(forwardAxis, rolls * spin));
  const extend = smoothMotion((travel - .77) / .23);
  // Compress the entire athlete into the carried ball, hold that form across the quiz,
  // then restore the ballhandler in time for the last fifth of the approach to the rim.
  const fireball = tier === finale
    ? smoothMotion((travel - .085) / .24) * (1 - smoothMotion((travel - .56) / .23)) : 0;
  let meteorWake: CampaignStunt['meteorWake'];
  if (fireball > 0) {
    const launch = dunkFlight(p);
    const vy = launch.verticalTakeoffMps - DUNK_GRAVITY_MPS2 * airborneSec;
    // Hot gas rises while the velocity wake points back along the flight path.
    const direction = new THREE.Vector3(-launch.vx - .4*Math.sin(p.facingAngle),
      .55 - vy, -launch.vz - .4*Math.cos(p.facingAngle)).normalize();
    meteorWake = { direction, seconds: reducedMotion ? 0 : airborneSec };
  }
  return {
    turn, pivotHeight: getAirPose(p).y + .95,
    fireball, meteorWake,
    legwork: {
      shape: rolls && !twists ? 'barrel' : twists && flips ? 'twistingFlip' : flips ? 'flip' : 'twist',
      weight: smoothMotion(travel / .25) * (1 - extend) * (reducedMotion ? .45 : 1),
      spot: smoothMotion((travel - .36) / .46),
      extraFold: Math.min(3, twists + flips + rolls) * .018,
    },
  };
}

type LegShape = 'twist' | 'flip' | 'twistingFlip' | 'barrel';

interface SignatureLegwork {
  shape: LegShape;
  weight: number;
  spot: number;
  extraFold: number;
}

// Ankle positions relative to the body, in metres. A straight flip brings
// both heels close; an axial twist draws up the lead knee and trails the other.
type Ankle = readonly [width: number, lift: number, depth: number];
const ANKLES: Record<LegShape, readonly [lead: Ankle, trail: Ankle]> = {
  twist: [[.135, .47, .18], [.15, .32, -.30]],
  flip: [[.16, .56, .13], [.17, .51, -.03]],
  twistingFlip: [[.11, .54, .16], [.155, .39, -.25]],
  barrel: [[.23, .29, .14], [.12, .58, -.19]],
};

export function poseSignatureAnkle(target: THREE.Vector3, side: number, airHeight: number, legs: SignatureLegwork): void {
  const lead = side > 0;
  const [width, lift, depth] = ANKLES[legs.shape][lead ? 0 : 1];
  // Open the first leg while spotting the rim; the trailing heel stays drawn in.
  const extend = lead ? legs.spot * .16 : -legs.spot * .025;
  target.x += (side * width - target.x) * legs.weight;
  target.y += (airHeight + .095 + lift + legs.extraFold - extend - target.y) * legs.weight;
  target.z += (depth + extend * .58 - target.z) * legs.weight;
}

// Full revolutions about the upright, lateral and forward axes for each signature.
const TURNS: readonly (readonly [number, number, number])[] = [
  [1,0,0], [2,0,0], [0,1,0], [1,1,0], [0,2,0], [0,3,0],
  [2,2,0], [0,2,2], [3,2,0], [1,3,1], [3,3,1], [2,3,1],
];

export function poseCampaignBody(body: THREE.Group, stunt?: CampaignStunt, baseScale = 1): void {
  const scale = 1 - (stunt?.fireball ?? 0);
  body.visible = scale > .001;
  // Keep the skinned transform invertible even while concealed inside the opaque core.
  body.scale.setScalar(baseScale * Math.max(.001,scale));
  if (!stunt) return;
  locations.set(0, stunt.pivotHeight, 0);
  body.position.sub(locations).applyQuaternion(stunt.turn).multiplyScalar(Math.max(.001,scale)).add(locations);
  body.quaternion.premultiply(stunt.turn);
}

export function moveHeldBall(pos: THREE.Vector3, stunt: CampaignStunt, root: THREE.Vector3): THREE.Vector3 {
  locations.set(root.x, stunt.pivotHeight, root.z);
  pos.sub(locations).applyQuaternion(stunt.turn).multiplyScalar(1 - stunt.fireball).add(locations);
  return pos;
}
