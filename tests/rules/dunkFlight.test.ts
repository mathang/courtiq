import { BOARD_BALL_Z, selfOopFlight } from '../../shared/rules/standardDunkMoves';
import { describe, expect, it } from 'vitest';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry';
import { CAMPAIGN_DUNKS } from '../../shared/campaign/progression';
import { COURT_GEOMETRY } from '../../shared/config/balance';
import { DUNK_STYLES, dunkBallPosition, dunkReboundPosition, dunkContact } from '../../shared/rules/dunks';
import { dunkTiming, dunkFlight, dunkFlightClock, DUNK_GRAVITY_MPS2, DUNK_RELEASE_HEIGHT_M } from '../../shared/rules/dunkFlight';
import { AuthoritativeMatchEngine } from '../../shared/rules/matchStateMachine';
import { getAirPose } from '../../shared/rules/streetMoves';

const still = { moveX: 0, moveZ: 0, sprint: false, shoot: false };
function start(level: number) {
  const match = new AuthoritativeMatchEngine({
    matchId: 'flight', mode: 'solo', seed: 34, pack: BUNDLED_QUESTION_PACKS[0], roomPresetId: 'standard',
    sessionLengthId: 'quick', campaignDunkUnlocked: level, campaignDunkDebut: level,
    player0: {id:'a',pseudonym:'A'}, player1: {id:'b',pseudonym:'B',isAi:true},
  });
  match.startMatch();
  Object.assign(match.players[0], { x: 1.2, z: -2.6, vz: -2 });
  match.initiateShotAttempt();
  return match;
}
describe('dunk projectile motion', () => {
  it('gives all standard styles the same rise and each earned level one equal step towards fivefold height', () => {
    const base = dunkTiming().peakRiseM;
    for (const style of DUNK_STYLES) {
      const p = start(0).players[0];
      p.dunkStyle = style;
      delete p.campaignDunkLevel;
      expect(dunkFlight(p).peakRiseM).toBe(base);
    }
    for (const {week} of CAMPAIGN_DUNKS) {
      const flight = dunkTiming(week);
      expect(flight.peakRiseM / base).toBeCloseTo(1 + 4 * week / 12, 10);
      expect(flight.peakRiseM).toBeGreaterThan(dunkTiming(week - 1).peakRiseM);
      expect(flight.verticalTakeoffMps * flight.playbackRate).toBeCloseTo(dunkTiming().verticalTakeoffMps, 10);
    }
    expect(dunkTiming(12).peakRiseM / base).toBe(5);
    expect(dunkTiming(12).airtimeSec / dunkTiming().airtimeSec).toBeCloseTo(Math.sqrt(5));
  });
  it('matches displayed positions, rim release and takeoff-to-landing distance for every finish', () => {
    for (const tier of [0, ...CAMPAIGN_DUNKS.map(d=>d.week)]) {
      const p = start(tier).players[0];
      for (const style of tier ? ['windmill'] as const : DUNK_STYLES) {
        p.dunkStyle = style;
        const f = dunkFlight(p);
        expect(p.campaignDunkLevel).toBe(tier);
        for (const fraction of [0, .1, .5, .65, .9, 1]) {
          const sec = f.airtimeSec * fraction;
          p.finishElapsedSec = f.gatherSec + sec / f.playbackRate;
          p.finishResolutionSec = fraction <= .5 ? -1 : (sec - f.apexSec) / f.playbackRate;
          const body = getAirPose(p);
          expect(body.y).toBeCloseTo(f.verticalTakeoffMps * sec - .5 * DUNK_GRAVITY_MPS2 * sec * sec, 9);
          expect(Math.hypot(body.x - f.launchX, body.z - f.launchZ)).toBeCloseTo(f.horizontalTakeoffMps * sec, 9);
          if (fraction === .5) expect(body.y).toBeCloseTo(f.peakRiseM, 9);
          if (fraction === 1) expect(Math.hypot(body.x - f.launchX, body.z - f.launchZ)).toBeCloseTo(f.distanceM, 9);
        }
        p.finishElapsedSec = 20; p.finishResolutionSec = f.rimResolutionSec;
        const held = dunkBallPosition(p, getAirPose(p));
        expect(held.x).toBeCloseTo(COURT_GEOMETRY.hoopX, 8);
        expect(held.z).toBeCloseTo(COURT_GEOMETRY.hoopZ, 8);
        expect(held.y).toBeCloseTo(DUNK_RELEASE_HEIGHT_M, 8);
        for (const result of ['basket','miss','block'] as const) {
          const released = dunkReboundPosition(p, result);
          expect(Math.hypot(held.x-released.x, held.y-released.y, held.z-released.z)).toBeLessThan(1e-8);
        }
      }
    }
  });
  it('banks a genuinely free self-pass off the glass above the rim, with continuous release, impact and catch', () => {
    const p=start(0).players[0];
    p.dunkStyle='backboard-self-oop';
    const board=COURT_GEOMETRY;
    for (const [x,z] of [[0,-2.4],[0,-5.25],[.16,-6.15],[-2.45,-5.9],[2.4,-.8]]) {
      p.x=x; p.z=z;
      const f=dunkFlight(p);
      p.facingAngle=Math.atan2(board.hoopX-f.launchX,board.hoopZ-f.launchZ);
      const arc=selfOopFlight(p);
      expect(f.launchZ).toBeGreaterThan(board.hoopZ+1.5);
      expect(arc.releaseSec).toBeLessThan(arc.boardSec);
      expect(arc.boardSec).toBeLessThan(arc.catchSec);
      const sample=(t:number)=>{
        p.finishResolutionSec=-1;
        p.finishElapsedSec=f.gatherSec+t;
        const pos=dunkBallPosition(p,getAirPose(p));
        return {...pos,...dunkContact(p)};
      };
      const h=.00001;
      const hit=sample(arc.boardSec);
      expect(hit.z).toBeCloseTo(BOARD_BALL_Z,8);
      expect(hit.y).toBeGreaterThan(3.30); expect(hit.y).toBeLessThan(3.78);
      expect(Math.abs(hit.x-board.hoopX)).toBeLessThan(.77);
      const inbound=(hit.z-sample(arc.boardSec-h).z)/h;
      const outbound=(sample(arc.boardSec+h).z-hit.z)/h;
      expect(inbound).toBeLessThan(0);
      expect(outbound/-inbound).toBeCloseTo(.78,6);
      for(const t of [arc.releaseSec,arc.boardSec,arc.catchSec]){
        const a=sample(t-h),b=sample(t+h);
        expect(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)).toBeLessThan(.001);
      }
      for(let t=arc.releaseSec+h;t<arc.catchSec;t+=.004){
        const b=sample(t);
        expect(b.hands).toBe('free');
        expect(b.phase).toBe(t<arc.boardSec?'toss':'bank');
        expect(b.z).toBeGreaterThanOrEqual(BOARD_BALL_Z-1e-6);
        // Ball radius plus the rim tube. A bank pass cannot pass through the front iron.
        const gap=Math.hypot(Math.hypot(b.x-board.hoopX,b.z-board.hoopZ)-board.rimRadiusM,b.y-board.hoopY);
        expect(gap).toBeGreaterThan(.138);
      }
      expect(sample(arc.catchSec+h)).toMatchObject({hands:'right',phase:'catch'});
    }
  });
  it('waits for Meteor apex, stops the flight clock for the question and shows feedback after touchdown', () => {
    const e = start(12), p = e.players[0], f = dunkFlight(p);
    const step = (ms:number) => {
      for (let t=0;t<ms;t+=10) e.step(Math.min(10, ms-t),[still,still]);
    };
    step(f.holdElapsedSec*1000 - 25);
    expect(e.phase).toBe('QuestionReady');
    step(40);
    expect(e.phase).toBe('Duel');
    const frozen = getAirPose(p), q = e.activeDuel!;
    step(q.config.readingMs+20);
    expect(getAirPose(p)).toEqual(frozen);
    expect(dunkFlightClock(p)).toBe(f.apexSec);
    for (const slot of [0,1] as const) e.submitAnswer({slot,duelId:q.duelId,optionId:q.question.correctOptionId});
    step(10);
    expect(e.phase).toBe('Resolution');
    step(f.rimResolutionSec * 1000 - 40);
    expect(e.phase).toBe('Resolution');
    expect(getAirPose(p).y).toBeGreaterThan(1);
    step((f.landingResolutionSec - f.rimResolutionSec)*1000 + 400);
    expect(e.phase).toBe('Feedback');
    expect(getAirPose(p).y).toBe(0);
    expect(dunkFlightClock(p)).toBe(f.airtimeSec);
    expect(e.attemptEvents).toHaveLength(1);
    expect(e.getBallPosition3D()).toEqual(dunkReboundPosition(p, p.finishOutcome));
    step(800);
    expect(e.getBallPosition3D().y).toBeCloseTo(.18);
  });
});
