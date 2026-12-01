import { COURT_GEOMETRY } from '../config/balance';
import type { PlayerSimState } from './matchStateMachine';
import type { Vector3D } from './shot';
import { DUNK_FINISH_HAND, DUNK_GRAVITY_MPS2, dunkAirPose, dunkFlightClock, dunkTiming } from './dunkFlight';
import { smoothMotion, unit } from './motionCurves';

export type DunkHands = 'right' | 'left' | 'both' | 'free';
export type DunkMovePhase = 'carry' | 'transfer' | 'cock' | 'toss' | 'bank' | 'catch' | 'released';
export type DunkContact = { hands: DunkHands; phase: DunkMovePhase };
type Key = readonly [time: number, x: number, y: number, z: number];

function path(keys: readonly Key[], u: number): Vector3D {
  let i=1;
  while (i<keys.length-1 && u>keys[i][0]) i++;
  const a=keys[i-1], b=keys[i], w=smoothMotion((u-a[0])/(b[0]-a[0]));
  return { x:a[1]+(b[1]-a[1])*w, y:a[2]+(b[2]-a[2])*w, z:a[3]+(b[3]-a[3])*w };
}
const rim: Key = [1,DUNK_FINISH_HAND.x,DUNK_FINISH_HAND.y,DUNK_FINISH_HAND.z];
// Athlete-local locations of the ball centre in metres, toe-off through rim.
const transferKeys: readonly Key[] = [
  [0,-.30,1.04,.30], [.20,-.36,1.13,.32], [.38,-.26,1.00,.27],
  [.53,.015,.98,.26], [.68,.34,1.04,.28], [.84,.38,1.62,.42], rim,
];
const tomahawkKeys: readonly Key[] = [
  [0,0,1.08,.34], [.23,0,1.58,.43], [.42,0,2.03,.20],
  [.54,0,2.03,-.26], [.65,0,1.99,-.29], [.77,0,2.12,.02], [1,0,rim[2],rim[3]],
];
const tossAt=.10, catchAt=.58;
const releaseHand: Vector3D={x:.22,y:1.82,z:.41};
const catchHand: Vector3D={x:.25,y:2.00,z:.39};
const oopKeys: readonly Key[] = [
  [0,.26,1.12,.27], [tossAt,releaseHand.x,releaseHand.y,releaseHand.z],
  [.22,.30,1.54,.46], [.38,.36,1.33,.32], [catchAt,catchHand.x,catchHand.y,catchHand.z],
  [.70,.30,1.86,.30], rim,
];
export const isNewStandardDunk = (style: PlayerSimState['dunkStyle']) =>
  style==='between-the-legs' || style==='backboard-self-oop' || style==='two-hand-tomahawk';

export function standardDunkProgress(p: PlayerSimState) {
  const flight=dunkTiming(p.campaignDunkLevel,p.dunkStyle);
  return unit(dunkFlightClock(p,flight)/flight.rimSec);
}

export function standardCarryPoint(p: PlayerSimState, u: number) {
  if (p.dunkStyle==='between-the-legs') return path(transferKeys,u);
  if (p.dunkStyle==='two-hand-tomahawk') return path(tomahawkKeys,u);
  return path(oopKeys,u);
}

export function handToCourt(p: PlayerSimState, body: Vector3D, local: Vector3D): Vector3D {
  const c=Math.cos(p.facingAngle), s=Math.sin(p.facingAngle);
  return {x:body.x+c*local.x+s*local.z,y:body.y+local.y,z:body.z-s*local.x+c*local.z};
}

// On the positive-Z face the ball centre touches one radius in front of the 46 mm panel.
export const BOARD_BALL_Z=COURT_GEOMETRY.backboardZ+.046/2+.125;
const restitution=.78;
export function selfOopFlight(p: PlayerSimState) {
  const f=dunkTiming(p.campaignDunkLevel,p.dunkStyle);
  const releaseSec=tossAt*f.rimSec, catchSec=catchAt*f.rimSec;
  const airborneBody=(sec:number)=>dunkAirPose({...p,finishElapsedSec:f.gatherSec+sec/f.playbackRate,finishResolutionSec:-1});
  const release=handToCourt(p,airborneBody(releaseSec),releaseHand);
  const caught=handToCourt(p,airborneBody(catchSec),catchHand);
  const duration=catchSec-releaseSec;
  const incomingZ=release.z-BOARD_BALL_Z, outgoingZ=caught.z-BOARD_BALL_Z;
  const toBoard=duration*incomingZ/(incomingZ+outgoingZ/restitution);
  const vx=(caught.x-release.x)/duration, vy=(caught.y-release.y)/duration + .5*DUNK_GRAVITY_MPS2*duration;
  const vz=-incomingZ/toBoard;
  return {release,caught,releaseSec,catchSec,boardSec:releaseSec+toBoard,vx,vy,vz};
}
export function selfOopBall(p: PlayerSimState): Vector3D | undefined {
  const t=dunkFlightClock(p,dunkTiming(p.campaignDunkLevel,p.dunkStyle));
  const f=selfOopFlight(p);
  if(t<f.releaseSec || t>f.catchSec) return;
  const dt=t-f.releaseSec;
  return {x:f.release.x+dt*f.vx, y:f.release.y+dt*(f.vy-.5*DUNK_GRAVITY_MPS2*dt),
    z:t<f.boardSec?f.release.z+dt*f.vz:BOARD_BALL_Z-(t-f.boardSec)*f.vz*restitution};
}

export function dunkContact(p: PlayerSimState): DunkContact {
  const flight=dunkTiming(p.campaignDunkLevel,p.dunkStyle);
  if (p.finishKind!=='dunk' || p.finishResolutionSec>=flight.rimResolutionSec) return {hands:'free',phase:'released'};
  const u=standardDunkProgress(p);
  if (p.dunkStyle==='between-the-legs') {
    if(u<.48) return {hands:'left',phase:'carry'};
    if(u<=.56) return {hands:'both',phase:'transfer'};
    return {hands:'right',phase:'carry'};
  }
  if (p.dunkStyle==='two-hand-tomahawk') return {hands:'both',phase:u>=.50&&u<=.69?'cock':'carry'};
  if (p.dunkStyle==='backboard-self-oop') {
    if(u<tossAt) return {hands:'right',phase:'carry'};
    if(u>=catchAt) return {hands:'right',phase:'catch'};
    return {hands:'free',phase:u*flight.rimSec<selfOopFlight(p).boardSec?'toss':'bank'};
  }
  return {hands:'right',phase:'carry'};
}

// Hand targets remain anatomical during the pass and when neither palm owns the lob.
// Positive local X is the ball side of the GLB, whose exported bone is named hand_l.
export function standardPalmTargets(p:PlayerSimState, ball:Vector3D, u:number) {
  const transfer=p.dunkStyle==='between-the-legs', both=p.dunkStyle==='two-hand-tomahawk';
  const receive=transfer?smoothMotion((u-.26)/.22):1;
  const support=both?1:transfer?1-smoothMotion((u-.56)/.17):0;
  const grip=(side:number,weight:number,offset:number)=>{
    const open={x:side*.36,y:1.18+.13*Math.sin(u*Math.PI),z:.18};
    return {x:open.x+(ball.x+side*offset-open.x)*weight,y:open.y+(ball.y-open.y)*weight,z:open.z+(ball.z-open.z)*weight};
  };
  const seam=both?.085:transfer?.05*receive*support:0;
  return {right:grip(1,receive,seam),left:grip(-1,support,seam)};
}

export function standardAnkles(style:PlayerSimState['dunkStyle'],u:number,side:number) {
  const weight=smoothMotion((u-.07)/.29)*(1-smoothMotion((u-.70)/.29));
  if(style==='between-the-legs') return {weight,x:side*(side>0?.19:.24),
    y:side>0?1.02:.27,z:side>0?-.20:-.30,poleY:side>0?1.48:.55};
  if(style==='two-hand-tomahawk') return {weight,x:side*.17,y:.91,z:-.19,poleY:.75};
}
