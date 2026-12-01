import * as THREE from 'three';
import { DUNK_TAKEOFF_SEC } from '../../../shared/rules/dunks';
import { smoothMotion } from '../../../shared/rules/motionCurves';
import { getAirPose } from '../../../shared/rules/streetMoves';
import type { PlayerSimState } from '../../../shared/rules/matchStateMachine';

export interface CampaignStunt {
  turn: THREE.Quaternion;
  pivotHeight: number;
  lift: number;
  fireball: number;
  legwork: SignatureLegwork;
}

const locations = new THREE.Vector3();
const yawAxis = new THREE.Vector3(0, 1, 0);
const lateralAxis = new THREE.Vector3();
const forwardAxis = new THREE.Vector3();
const rotation = new THREE.Quaternion();

// Complete the final part of the trick on the way from the held question pose to the rim.
export function campaignStunt(p: PlayerSimState, tier: number, finale: number, reducedMotion: boolean): CampaignStunt | undefined {
  if (p.finishKind !== 'dunk' || !tier || p.finishResolutionSec >= .30) return;
  const takeoff = smoothMotion((p.finishElapsedSec - .12) / (DUNK_TAKEOFF_SEC - .12));
  const finish = smoothMotion(Math.max(0, p.finishResolutionSec) / .30);
  const u = .72 * takeoff + .28 * finish;
  const arc = Math.sin(Math.PI * u);
  const fullTurn = Math.PI * 2 * u;
  const [twists, flips, rolls] = TURNS[Math.min(tier, TURNS.length) - 1];
  const spin = reducedMotion ? 0 : fullTurn;
  lateralAxis.set(Math.cos(p.facingAngle), 0, -Math.sin(p.facingAngle));
  forwardAxis.set(Math.sin(p.facingAngle), 0, Math.cos(p.facingAngle));
  const turn = new THREE.Quaternion().setFromAxisAngle(yawAxis, twists * spin);
  turn.multiply(rotation.setFromAxisAngle(lateralAxis, flips * spin));
  turn.multiply(rotation.setFromAxisAngle(forwardAxis, rolls * spin));
  const fireball = tier === finale ? smoothMotion(takeoff / .40) * (1 - finish) : 0;
  return {
    turn, pivotHeight: getAirPose(p).y + .95,
    lift: reducedMotion ? 0 : arc * (.07 + .038 * tier),
    fireball,
    legwork: {
      shape: rolls && !twists ? 'barrel' : twists && flips ? 'twistingFlip' : flips ? 'flip' : 'twist',
      weight: smoothMotion((p.finishElapsedSec - .15) / .24) * (1 - finish) * (reducedMotion ? .45 : 1),
      spot: smoothMotion((p.finishElapsedSec - .39) / .45),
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
  barrel: [[.23, .37, .14], [.12, .56, -.19]],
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

export function poseCampaignBody(body: THREE.Group, stunt?: CampaignStunt): void {
  body.visible = !stunt || stunt.fireball < .65;
  if (!stunt) return;
  locations.set(0, stunt.pivotHeight, 0);
  body.position.sub(locations).applyQuaternion(stunt.turn).add(locations);
  body.position.y += stunt.lift;
  body.quaternion.premultiply(stunt.turn);
}

export function moveHeldBall(pos: THREE.Vector3, stunt: CampaignStunt, root: THREE.Vector3): THREE.Vector3 {
  locations.set(root.x, stunt.pivotHeight, root.z);
  pos.sub(locations).applyQuaternion(stunt.turn).add(locations);
  pos.y += stunt.lift;
  return pos;
}
