import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { campaignStunt, moveHeldBall, poseCampaignBody, poseSignatureAnkle } from '../../client/game/animation/campaignDunk';
import { AuthoritativeMatchEngine } from '../../shared/rules/matchStateMachine';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry';
import { DUNK_TAKEOFF_SEC } from '../../shared/rules/dunks';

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
    for (let n = 0; n <= 360; n++) {
      player.finishElapsedSec = Math.min(n / 150, DUNK_TAKEOFF_SEC);
      player.finishResolutionSec = n < 300 ? -1 : (n - 300) / 200;
      const rotation = campaignStunt(player, tier, 12, false)?.turn ?? new THREE.Quaternion();
      travelled += previous.angleTo(rotation);
      previous.copy(rotation);
    }
    expect(travelled).toBeCloseTo(revolutions * 2 * Math.PI, 3);
    expect(campaignStunt(player, tier, 12, false)).toBeUndefined();
  });

  it('holds a distinct articulated stance through the question and extends it before landing', () => {
    const p = finisher();
    p.finishElapsedSec = DUNK_TAKEOFF_SEC;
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
    p.finishResolutionSec = .2999;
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
    const finale = campaignStunt(p, 12, 12, false)!;
    poseCampaignBody(body, finale);
    expect(body.visible).toBe(false);
    poseCampaignBody(body);
    expect(body.visible).toBe(true);
    expect(campaignStunt(p, 6, 12, true)!.turn.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
  });
});
