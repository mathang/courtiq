import { describe, expect, it } from 'vitest';
import { createMovementTracker, trackBallHandler } from '../../shared/rules/movementForecast';
import { resolvePlayerContact } from '../../shared/rules/contact';
import { replayDrive } from '../../scripts/playtest-defence';

const guard = { x: 0, z: 0 };
describe('Causal defensive forecasts', () => {
  it('cannot see a cut until a full sample has passed through the reaction delay', () => {
    const left = createMovementTracker(), right = createMovementTracker();
    for (let frame = 0; frame <= 22; frame++) {
      const t = frame * 0.05;
      const cut = frame >= 20 ? (frame - 19) * 0.35 : 0;
      const a = trackBallHandler(left, t, { x: cut, z: 2 }, guard, 'advanced', false);
      const b = trackBallHandler(right, t, { x: -cut, z: 2 }, guard, 'advanced', false);
      expect(a.forecast.guardTarget).toEqual(b.forecast.guardTarget);
    }
    const a = trackBallHandler(left, 1.15, { x: 1.4, z: 2 }, guard, 'advanced', false);
    const b = trackBallHandler(right, 1.15, { x: -1.4, z: 2 }, guard, 'advanced', false);
    expect(a.forecast.guardTarget.x).toBeGreaterThan(b.forecast.guardTarget.x);
  });

  it('scores the saved prediction at its original horizon, after the outcome becomes visible', () => {
    const tracker = createMovementTracker();
    for (let i = 0; i < 52; i++) {
      const { forecast } = trackBallHandler(tracker, i / 100, { x: i / 100 * 2, z: 2 }, guard, 'advanced', false);
      expect(forecast.lastCheck).toBeNull();
    }
    for (let i = 52; i < 150; i++) {
      const { forecast } = trackBallHandler(tracker, i / 100, { x: i / 100 * 2, z: 2 }, guard, 'advanced', false);
      const clip = forecast.lastCheck!;
      expect(clip.actual.x - clip.observed.x).toBeCloseTo(2 * clip.horizonSec, 8);
      expect(clip.baselineErrorM).toBeCloseTo(0.8);
      expect(clip.errorM).toBeCloseTo(Math.hypot(clip.actual.x - clip.predicted.x, clip.actual.z - clip.predicted.z));
    }
    expect(tracker.loss[0]).toBeLessThan(tracker.loss[1]);
    expect(tracker.forecast!.lastCheck!.errorM).toBeLessThan(0.25);
  });

  it.each([1000 / 60, 1000 / 30, 100])('holds a predictable wide drive but can be beaten by an early pull-up at a %s-ms step', dt => {
    let wideContested = 0, pullupOpen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const wide = replayDrive('wide', seed, 'advanced', dt);
      const pullup = replayDrive('early-pullup', seed, 'advanced', dt);
      if (wide.contested || wide.stolen) wideContested++;
      if (!pullup.contested && !pullup.stolen) pullupOpen++;
    }
    expect(wideContested).toBeGreaterThanOrEqual(8);
    expect(pullupOpen).toBeGreaterThanOrEqual(6);
  });

  it('a set chest absorbs more direct pressure, without changing the tangential velocity', () => {
    const body = { x: 0, z: 0, vx: 2, vz: 0, facingAngle: 0, wrongFootSec: 0,
      defenseAction: null, defenseRecoverySec: 0 };
    const square = { ...body };
    const side = { ...body, facingAngle: Math.PI / 2 };
    for (const defender of [square, side]) {
      resolvePlayerContact({ ...body, z: 0.65, vz: -5 }, defender, 1 / 120, defender);
      expect(defender.vx).toBe(2);
    }
    expect(Math.abs(square.z)).toBeLessThan(Math.abs(side.z));
    expect(Math.abs(square.vz)).toBeLessThan(Math.abs(side.vz));
  });
});
