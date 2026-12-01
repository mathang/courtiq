import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry';
import { AuthoritativeMatchEngine, type MatchPhase } from '../../shared/rules/matchStateMachine';
import { COURT_GEOMETRY } from '../../shared/config/balance';
import { CourtCameraController, gameplayViews } from '../../client/game/camera/courtCamera';

function players() {
  return new AuthoritativeMatchEngine({
    matchId:'angles',mode:'solo',seed:10,pack:BUNDLED_QUESTION_PACKS[0],roomPresetId:'standard',
    sessionLengthId:'quick',player0:{id:'p0',pseudonym:'Home'},player1:{id:'p1',pseudonym:'Away',isAi:false},
  }).players;
}

describe('live camera angles', () => {
  it('switches to three distinct physical positions and leaves the default court controls alone', () => {
    const camera=new CourtCameraController(16/9);
    camera.resize(1280,720);
    const pair=players(), tick=()=>camera.update({phase:'Possession',players:pair,
      ballPos:{x:pair[0].x,y:1,z:pair[0].z},reducedMotion:false,deltaSec:1/60});
    expect(gameplayViews).toEqual(['broadcast','sideline','baseline']);
    expect(camera.movementBasis()).toBe(null);
    for(const angle of ['sideline','baseline'] as const) {
      camera.setGameplayView(angle); tick();
      const eye=camera.camera.position;
      expect(angle==='sideline'?eye.x< -7.5:eye.z< -6.5).toBe(true);
      expect(camera.snapshot().gameplayView).toBe(angle);
      const basis=camera.movementBasis()!;
      expect(Math.hypot(basis.x,basis.z)).toBeCloseTo(1);
      const middle=new THREE.Vector3(0,1,0), right=middle.clone().add(new THREE.Vector3(basis.x,0,basis.z));
      expect(right.project(camera.camera).x).toBeGreaterThan(middle.project(camera.camera).x);
    }
    const rim=new THREE.Vector3(COURT_GEOMETRY.hoopX,COURT_GEOMETRY.hoopY,COURT_GEOMETRY.hoopZ);
    const toEye=camera.camera.position.clone().sub(rim);
    const atGlass=rim.clone().addScaledVector(toEye,(COURT_GEOMETRY.backboardZ-rim.z)/toEye.z);
    expect(Math.abs(atGlass.x)).toBeGreaterThan(.92);
    camera.setGameplayView('broadcast'); tick();
    expect(camera.camera.position.z).toBeGreaterThan(2);
    expect(camera.movementBasis()).toBe(null);
  });
  it('frames athletes, the live ball and basket during cuts, shot flight, feedback and recovery', () => {
    for(const [width,height] of [[1280,720],[390,844],[844,390]]) {
      const split=width>height && height<560;
      for(const coastalCourt of [true,false]) for(const angle of ['sideline','baseline'] as const) {
        const camera=new CourtCameraController(width/height), pair=players();
        camera.resize(width,height);camera.setGameplayView(angle);
        for(const phase of ['Possession','Duel','Resolution','Feedback','Possession'] as MatchPhase[]) {
          for(const wing of [-1,1]) {
            pair[0].x=5.35*wing;pair[0].z=phase==='Possession'?4.2:-4;
            pair[1].x=-1.3*wing;pair[1].z=-2.3;
            const ballPos=phase==='Duel'?{x:wing*1.4,y:4.3,z:-4.5}:{x:pair[0].x,y:.55,z:pair[0].z};
            camera.update({phase,players:pair,ballPos,reducedMotion:false,deltaSec:1/60,safeTop:.16,safeBottom:.51,coastalCourt});
            const answering=phase!=='Possession';
            for(const point of camera.snapshot().subjects) {
              expect(point.x).toBeGreaterThan(.035);
              expect(point.x).toBeLessThan(answering&&split?.475:.965);
              expect(point.y).toBeGreaterThan(.16);
              expect(point.y).toBeLessThan(answering&&!split?.51:.91);
            }
          }
        }
      }
    }
  });
  it('keeps the indoor portrait broadcast lens inside the fieldhouse on a deep jumper', () => {
    const camera=new CourtCameraController(390/844),pair=players();
    camera.resize(390,844);
    pair[0].x=4.8;pair[0].z=5.2;
    pair[0].finishKind='jump';pair[0].finishElapsedSec=.84;
    pair[1].x=4.1;pair[1].z=4.3;
    for(let frame=0;frame<120;frame++) {
      camera.update({phase:'Duel',players:pair,ballPos:{x:3.2,y:4.8,z:2.4},
        safeTop:.16,safeBottom:.48,reducedMotion:false,deltaSec:1/60,coastalCourt:false});
    }
    expect(camera.camera.position.y).toBeLessThan(7.26);
    expect(camera.camera.position.z).toBeLessThan(11.71);
    for(const p of camera.snapshot().subjects) {
      expect(p.y).toBeGreaterThan(.16);
      expect(p.y).toBeLessThan(.48);
    }
  });
  it('keeps each reduced-motion mount stationary while the players move and shots trigger impact', () => {
    for(const angle of ['sideline','baseline'] as const) {
      const camera=new CourtCameraController(16/9), pair=players();
      camera.resize(1280,720);camera.setGameplayView(angle);
      const tick=()=>camera.update({phase:'Possession',players:pair,ballPos:{x:pair[0].x,y:1,z:pair[0].z},
        reducedMotion:true,deltaSec:1/60,coastalCourt:false});
      tick();
      const original=camera.camera.matrixWorld.clone();
      pair[0].x=-5.8;pair[0].z=6.5; camera.triggerImpact('basket');tick();
      expect(camera.camera.matrixWorld.elements).toEqual(original.elements);
      const afterReframe=camera.camera.projectionMatrix.clone();
      camera.triggerImpact('block');tick();
      expect(camera.camera.projectionMatrix.elements).toEqual(afterReframe.elements);
      expect(camera.snapshot().mode).toBe('steady');
    }
  });
});
