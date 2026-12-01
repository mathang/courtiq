import { describe, expect, it } from 'vitest';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry';
import { COURT_GEOMETRY } from '../../shared/config/balance';
import { createAiBasketballBrainState, stepAiBasketballDecision } from '../../shared/rules/aiOpponent';
import { chooseDunkFinish } from '../../shared/rules/dunkRotation';
import { evaluateQuestionDuel } from '../../shared/rules/timing';
import { resolveAuthoritativeShot } from '../../shared/rules/shot';
import { canAutoDunk } from '../../shared/rules/finishing';
import { AuthoritativeMatchEngine, type MatchEngineOptions } from '../../shared/rules/matchStateMachine';

function createMatch(campaignDunkLevel: number, mode: MatchEngineOptions['mode'] = 'solo', priorQuestionIds: string[] = [], selection?: Pick<MatchEngineOptions, 'practiceDunkStyle' | 'campaignRivalStyle'>) {
  const match = new AuthoritativeMatchEngine({
    ...selection, matchId: 'campaign-dunk', mode, campaignDunkUnlocked: campaignDunkLevel,
    campaignDunkDebut: campaignDunkLevel, priorQuestionIds, seed: 33,
    pack: BUNDLED_QUESTION_PACKS[0], roomPresetId: 'standard', sessionLengthId: 'quick',
    player0: { id: 'home', pseudonym: 'Home' },
    player1: { id: 'away', pseudonym: 'Away', isAi: true },
  });
  match.startMatch();
  return match;
}

describe('earned solo finishes', () => {
  it('lets a solo player practise a standard dunk without consuming a pending career debut', () => {
    const match = createMatch(6, 'solo', [], {practiceDunkStyle: 'two-hand-tomahawk'});
    Object.assign(match.players[0], { x: .8, z: -2.8, vx: 0, vz: -3 });
    match.initiateShotAttempt();
    expect(match.players[0]).toMatchObject({dunkStyle: 'two-hand-tomahawk', campaignDunkLevel: 0, campaignDunkDebut: 6});
    const career = createMatch(6, 'solo', [], {practiceDunkStyle: 'two-hand-tomahawk', campaignRivalStyle: 'driver'});
    Object.assign(career.players[0], {x: .8, z: -2.8, vx: 0, vz: -3});
    career.initiateShotAttempt();
    expect(career.players[0]).toMatchObject({campaignDunkLevel: 6, campaignDunkDebut: 0});
  });

  it.each([
    [0, 'jump'], [1, 'jump'], [6, 'jump'], [11, 'jump'], [12, 'dunk'],
    [13, 'jump'], [12.5, 'jump'],
  ] as const)('level %s from a stationary wing gives a %s', (level, finish) => {
    const match = createMatch(level);
    Object.assign(match.players[0], { x: 4, z: -2, vx: 0, vz: 0 });
    match.initiateShotAttempt();
    expect(match.players[0].finishKind).toBe(finish);
    expect(match.activeDuel?.releaseSnapshot.pointValue).toBe(2);
    expect(match.phase).toBe('QuestionReady');
    if (finish === 'dunk') expect(match.players[0].dunkStyle).toBe('windmill');
  });

  it.each([
    [0, COURT_GEOMETRY.hoopZ + 6.74, true], [0, COURT_GEOMETRY.hoopZ + 6.75, false],
    [0, COURT_GEOMETRY.hoopZ + 7, false], [6.59, -5.9, true], [-6.59, -5.9, true],
    [6.6, -5.9, false], [-6.65, -5.9, false], [5, 0, false],
  ] as const)('the final unlock respects the arc and corners at (%s, %s)', (x, z, inside) => {
    expect(canAutoDunk({ x, z, vx: 0, vz: 0, campaignDunkUnlocked: 12 })).toBe(inside);
  });

  it('debuts the new signature exactly once on a paint drive', () => {
    for (const level of [1, 6, 12]) {
      const match = createMatch(level);
      Object.assign(match.players[0], { x: 0, z: -2, vz: -2 });
      match.initiateShotAttempt();
      expect(match.players[0]).toMatchObject({ finishKind: 'dunk', dunkStyle: 'windmill', campaignDunkLevel: level, campaignDunkDebut: 0 });
      match.phase = 'Possession';
      Object.assign(match.players[0], { x: 0, z: -2, vz: -2 });
      match.initiateShotAttempt();
      expect(match.players[0].finishKind).toBe('dunk');
      expect(match.players[0].campaignDunkLevel).not.toBe(level);
    }
  });

  it('draws ordinary and earned finishes together and limits Ross to levels eight through twelve', () => {
    const simulate = (unlocked: number, coach = false) => Array.from({length: 120}, (_, i) =>
      chooseDunkFinish(unlocked, 0, false, null, () => i / 120, coach));
    expect(new Set(simulate(6).map(finish => finish.level))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
    expect(new Set(simulate(12, true).map(finish => finish.level))).toEqual(new Set([8, 9, 10, 11, 12]));
    expect(chooseDunkFinish(12, 0, true, null, () => 0).level).toBe(12);
  });

  it('resolves the coach’s deep shot as a make even when his coursework answer was wrong', () => {
    const match = createMatch(0);
    match.scoreState = { ...match.scoreState, currentAttacker: 1 };
    Object.assign(match.players[1], { x: 0, z: 2.5, vx: 0, vz: 0 });
    match.initiateShotAttempt();
    const { config, releaseSnapshot } = match.activeDuel!;
    expect(releaseSnapshot.pointValue).toBe(3);
    const unanswered = evaluateQuestionDuel(config, null, null);
    const params = { release: releaseSnapshot, duel: unanswered, randomDraw: .999, perfectThree: true };
    expect(resolveAuthoritativeShot(params)).toMatchObject({ outcome: 'basket', pointsAwarded: 3, finalProbability: 1 });
    expect(resolveAuthoritativeShot({ ...params, duel: { ...unanswered, shotBlocked: true } })).toMatchObject({
      outcome: 'block', pointsAwarded: 0, finalProbability: 0,
    });
    expect(resolveAuthoritativeShot({ ...params, perfectThree: false }).outcome).toBe('miss');
  });

  it('keeps CPU and online players on regular finishing rules', () => {
    const solo = createMatch(12);
    solo.scoreState = { ...solo.scoreState, currentAttacker: 1 };
    Object.assign(solo.players[1], { x: 4, z: -2, vx: 0, vz: 0 });
    solo.initiateShotAttempt();
    expect(solo.players[1].finishKind).toBe('jump');

    const online = createMatch(12, 'online');
    Object.assign(online.players[0], { x: 4, z: -2, vx: 0, vz: 0 });
    online.initiateShotAttempt();
    expect(online.players[0].finishKind).toBe('jump');
  });
});

describe('campaign question rotation', () => {
  it('resumes with the remaining questions and starts a fresh cycle after exhaustion', () => {
    const ids = BUNDLED_QUESTION_PACKS[0].questions.filter(q => q.status === 'approved').map(q => q.id);
    const remaining = ids[ids.length - 1];
    const first = createMatch(0, 'solo', [...ids.slice(0, -1), 'obsolete-question']);
    first.initiateShotAttempt();
    expect(first.activeDuel?.question.id).toBe(remaining);
    expect(first.getQuestionCycle().sort()).toEqual([...ids].sort());

    const second = createMatch(0, 'solo', first.getQuestionCycle());
    second.initiateShotAttempt();
    expect(second.getQuestionCycle()).toEqual([second.activeDuel?.question.id]);
    expect(ids).toContain(second.activeDuel?.question.id);
    expect(second.activeDuel?.question.id).not.toBe(remaining);
  });
});

describe('campaign opponent styles', () => {
  it('makes a driver attack the lane and a shooter set up outside the arc under the same conditions', () => {
    const driver = createAiBasketballBrainState(() => 0.52, 'driver');
    const shooter = createAiBasketballBrainState(() => 0.52, 'shooter');
    const distance = (p: { x: number; z: number }) => Math.hypot(p.x, p.z - COURT_GEOMETRY.hoopZ);
    expect(driver.wantsDunk).toBe(true);
    expect(distance(driver.targetSpot)).toBeLessThan(3.4);
    expect(shooter.wantsDunk).toBe(false);
    expect(distance(shooter.targetSpot)).toBeGreaterThan(COURT_GEOMETRY.threePointRadiusM);

    const params = { isAttacker: true, aiPos: shooter.targetSpot, opponentPos: { x: 0, z: -3 },
      difficulty: 'intermediate' as const, movementClockRemainingMs: 9500, deltaSec: 1.7, rng: () => 0.52 };
    expect(stepAiBasketballDecision({ ...params, brain: shooter }).shoot).toBe(true);
    expect(stepAiBasketballDecision({ ...params, brain: driver }).shoot).toBe(false);
  });

  it('brings the stopper closer to the ball without granting an out-of-reach steal', () => {
    const normal = createAiBasketballBrainState(() => 0.55);
    const stopper = createAiBasketballBrainState(() => 0.55, 'stopper');
    const params = { isAttacker: false, aiPos: { x: 0, z: -2 }, opponentPos: { x: 0, z: 0 },
      difficulty: 'intermediate' as const, movementClockRemainingMs: 8000, deltaSec: 0.1, rng: () => 0.55 };
    stepAiBasketballDecision({ ...params, brain: normal });
    expect(stepAiBasketballDecision({ ...params, brain: stopper }).defense).toBeUndefined();
    expect(Math.abs(stopper.targetSpot.z)).toBeLessThan(Math.abs(normal.targetSpot.z));
  });
});
