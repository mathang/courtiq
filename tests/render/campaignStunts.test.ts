import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { campaignStunt, moveHeldBall, poseCampaignBody, poseSignatureAnkle } from '../../client/game/animation/campaignDunk';
import { AuthoritativeMatchEngine } from '../../shared/rules/matchStateMachine';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry';
import { MeteorFireball, METEOR_RADIUS_M } from '../../client/game/animation/meteorFireball';
import { dunkTiming } from '../../shared/rules/dunkFlight';

function finisher() {
  const engine = new AuthoritativeMatchEngine({
    matchId: 'campaign-move', mode: 'solo', seed: 8, pack: BUNDLED_QUESTION_PACKS[0],
    roomPresetId: 'standard', sessionLengthId: 'quick',
    player0: { id: 'a', pseudonym: 'A' }, player1: { id: 'b', pseudonym: 'B', isAi: true },
  });
  const player = engine.players[0];
  player.finishKind = 'dunk';
  player.dunkStyle = 'windmill';
  return player;
}

describe('campaign dunk presentation', () => {
  it.each([[1, 1], [6, 3]])('turns through every revolution of tier %i before letting go of the ball', (tier, revolutions) => {
    const player = finisher();
    const previous = new THREE.Quaternion();
    let travelled = 0;
    // Include the time spent holding the question pose before finishing at the rim.
    const flight = dunkTiming(tier);
    player.campaignDunkLevel = tier;
    for (let n = 0; n <= 600; n++) {
      player.finishElapsedSec = n / 600 * (flight.holdElapsedSec + 1 + flight.rimResolutionSec + .01);
      const sinceAnswer = player.finishElapsedSec - flight.holdElapsedSec - 1;
      player.finishResolutionSec = sinceAnswer >= 0 ? sinceAnswer : -1;
      const rotation = campaignStunt(player, tier, 12, false)?.turn ?? new THREE.Quaternion();
      travelled += previous.angleTo(rotation);
      previous.copy(rotation);
    }
    expect(travelled).toBeCloseTo(revolutions * 2 * Math.PI, 3);
    expect(campaignStunt(player, tier, 12, false)).toBeUndefined();
  });

  it('holds a distinct articulated stance through the question and extends it before landing', () => {
    const p = finisher();
    p.finishElapsedSec = 10;
    p.finishResolutionSec = -1;
    const ankle = (tier: number, side: number, reduced = false) => {
      const resting = new THREE.Vector3(side * .16, .095, 0);
      const stunt = campaignStunt(p, tier, 12, reduced);
      if (stunt) poseSignatureAnkle(resting, side, 0, stunt.legwork);
      return resting;
    };
    const twist = ankle(1, 1), flip = ankle(3, 1), barrel = ankle(8, 1);
    expect(twist.distanceTo(flip)).toBeGreaterThan(.08);
    expect(flip.distanceTo(barrel)).toBeGreaterThan(.16);
    expect(ankle(8, -1).y - barrel.y).toBeGreaterThan(.30);
    expect(ankle(3, -1).y).toBeGreaterThan(.5);
    expect(ankle(3, -1, true).y).toBeLessThan(ankle(3, -1).y);
    p.finishResolutionSec = dunkTiming(3).rimResolutionSec - 1e-5;
    expect(ankle(3, 1).distanceTo(new THREE.Vector3(.16, .095, 0))).toBeLessThan(1e-5);
  });

  it('keeps the held ball attached through a flip, and the avatar visible once it lands', () => {
    const p = finisher();
    p.finishElapsedSec = .47;
    p.finishResolutionSec = -1;
    const stunt = campaignStunt(p, 6, 12, false)!;
    const root = new THREE.Group();
    root.position.set(2, 0, -3);
    const body = new THREE.Group();
    root.add(body);
    body.position.y = stunt.pivotHeight - .95;
    const hand = new THREE.Vector3(.24, 1.75, .18);
    const ball = body.localToWorld(hand.clone());
    poseCampaignBody(body, stunt);
    expect(moveHeldBall(ball, stunt, root.position).distanceTo(body.localToWorld(hand.clone()))).toBeLessThan(1e-5);
    p.finishElapsedSec = dunkTiming(12).holdElapsedSec;
    const finale = campaignStunt(p, 12, 12, false)!;
    expect(finale.fireball).toBeGreaterThan(.9);
    poseCampaignBody(body, finale);
    expect(body.visible).toBe(false);
    poseCampaignBody(body);
    expect(body.visible).toBe(true);
    expect(campaignStunt(p, 6, 12, true)!.turn.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  });
  it('merges the final athlete and ball continuously, holds one sphere, then restores both before rim contact', () => {
    const p=finisher();p.campaignDunkLevel=12;
    const flight=dunkTiming(12), form=new MeteorFireball(), root=new THREE.Group(), body=new THREE.Group();
    root.add(body);root.position.set(-1.1,0,-3.5);
    let previous=0, maxChange=0, sawPartialRise=false, sawPartialReturn=false;
    for (let frame=0; frame<Math.ceil((flight.holdElapsedSec+flight.rimResolutionSec)*60); frame++) {
      const wall=frame/60;
      p.finishElapsedSec=wall;p.finishResolutionSec=wall>=flight.holdElapsedSec?wall-flight.holdElapsedSec:-1;
      const s=campaignStunt(p,12,12,false)!;
      body.rotation.set(0,0,0);body.position.set(0,s.pivotHeight-.95,0);body.scale.setScalar(1);
      const palm=new THREE.Vector3(.34,1.7,.2), ball=body.localToWorld(palm.clone());
      poseCampaignBody(body,s);
      moveHeldBall(ball,s,root.position);
      form.update(s,ball,false);
      expect(ball.distanceTo(body.localToWorld(palm.clone()))).toBeLessThan(.0011);
      maxChange=Math.max(maxChange,Math.abs(previous-s.fireball));previous=s.fireball;
      if (s.fireball>0 && s.fireball<1) {
        if (p.finishResolutionSec<0) sawPartialRise=true;else sawPartialReturn=true;
      }
      if (s.fireball===1) {
        expect(body.visible).toBe(false);expect(form.group.visible).toBe(true);
        const core=form.group.getObjectByName('Meteor molten core') as THREE.Mesh<THREE.SphereGeometry>;
        expect(core.geometry.parameters.radius).toBe(METEOR_RADIUS_M);
        expect(form.bounds.containsPoint(ball)).toBe(true);
      }
      if(p.finishResolutionSec>=flight.rimResolutionSec-.65) {
        expect(s.fireball).toBe(0);expect(body.visible).toBe(true);expect(form.group.visible).toBe(false);
      }
    }
    expect(sawPartialRise && sawPartialReturn).toBe(true);
    expect(maxChange).toBeLessThan(.05);
    p.finishElapsedSec=flight.holdElapsedSec;p.finishResolutionSec=-1;
    const held=campaignStunt(p,12,12,true)!;
    expect(held.fireball).toBe(1);
    expect(held.meteorWake!.seconds).toBe(0);
    form.update(held,new THREE.Vector3(1,10,-3),true);
    expect(form.group.children.find(o=>o.type==='Points')!.visible).toBe(false);
    p.finishElapsedSec+=18;
    expect(campaignStunt(p,12,12,false)!.meteorWake!.seconds).toBeCloseTo(flight.apexSec);
    expect(campaignStunt(p,11,12,false)!.fireball).toBe(0);
  });

});
