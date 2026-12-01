import { describe, expect, it } from 'vitest';
import { InputGuardController } from '../../client/game/input/controls';
import { QuestionOption } from '../../shared/content/question-schema';

describe('Input & Accessibility Safeguards (Sections 4, 10 & 22)', () => {
  const shuffledOptions: QuestionOption[] = [
    { id: 'brand', text: 'Equipment brand' },
    { id: 'error', text: 'Measurement error' },
    { id: 'order', text: 'Name order' },
    { id: 'pref', text: 'Athlete preference' },
  ];

  it('prevents a held shoot key or pre-held answer key from submitting an answer', () => {
    const submissions: Array<{ duelId: string; optionId: string }> = [];
    const input = new InputGuardController(undefined, {
      onAnswer: (duelId, optionId) => submissions.push({ duelId, optionId }),
    });

    // In Possession phase, player holds Digit1 and presses J to shoot
    input.syncDuelContext({
      phase: 'Possession',
      duelId: null,
      readingProtected: false,
      displayedOptions: [],
    });
    input.handleKeyDown({ code: 'Digit1' });
    input.handleKeyDown({ code: 'KeyJ' });

    const move = input.consumeMoveInput('Possession');
    expect(move.shoot).toBe(true);

    // Question begins in protected reading period
    input.syncDuelContext({
      phase: 'Duel',
      duelId: 'duel-101',
      readingProtected: true,
      displayedOptions: shuffledOptions,
    });

    // Movement inputs must return 0 during Duel
    expect(input.consumeMoveInput('Duel')).toEqual({
      moveX: 0,
      moveZ: 0,
      sprint: false,
      shoot: false,
    });

    // Clicking or pressing an answer during reading period is blocked
    expect(input.trySelectDisplayedOptionIndex(1)).toBe(false);
    expect(submissions.length).toBe(0);

    // Reading period ends -> Answer buttons unlock
    input.syncDuelContext({
      phase: 'Duel',
      duelId: 'duel-101',
      readingProtected: false,
      displayedOptions: shuffledOptions,
    });

    // Autorepeat from held J or held Digit1 must NOT submit an answer
    input.handleKeyDown({ code: 'KeyJ', repeat: true });
    input.handleKeyDown({ code: 'Digit1', repeat: true });
    expect(submissions.length).toBe(0);

    // Even trying to trigger Digit1 while it was held from before unlock is blocked until keyup
    expect(input.trySelectDisplayedOptionIndex(0, 'Digit1')).toBe(false);

    // Releasing Digit1 and pressing Digit2 fresh selects shuffledOptions[1] ('error')
    input.handleKeyUp({ code: 'Digit1' });
    input.handleKeyDown({ code: 'Digit2', repeat: false });
    expect(submissions).toEqual([{ duelId: 'duel-101', optionId: 'error' }]);

    // Double clicks or pressing another option for the same duelId are ignored
    input.handleKeyDown({ code: 'Digit3', repeat: false });
    expect(input.trySelectDisplayedOptionIndex(2)).toBe(false);
    expect(submissions.length).toBe(1);
  });
});


describe('Camera-relative movement', () => {
  function possession(attacking = true) {
    const input = new InputGuardController();
    input.syncDuelContext({ phase: 'Possession', duelId: null, displayedOptions: [],
      readingProtected: false, isAttacker: attacking });
    return input;
  }

  it('keeps the original broadcast diagonals and orients held keys immediately when the view changes', () => {
    const input = possession();
    input.handleKeyDown({ code: 'KeyD' });
    input.handleKeyDown({ code: 'ArrowUp' });
    expect(input.consumeMoveInput('Possession', 16, null)).toMatchObject({ moveX: 1, moveZ: -1 });
    const side = input.consumeMoveInput('Possession', 16, { x: 0, z: -1 });
    expect(side.moveX).toBeCloseTo(-Math.SQRT1_2);
    expect(side.moveZ).toBeCloseTo(-Math.SQRT1_2);
    const reverse = input.consumeMoveInput('Possession', 16, { x: -1, z: 0 });
    expect(reverse.moveX).toBeCloseTo(-Math.SQRT1_2);
    expect(reverse.moveZ).toBeCloseTo(Math.SQRT1_2);
  });

  it('retains partial stick travel and the selected trick at an oblique camera angle', () => {
    const input = possession();
    input.setTouchMove(.3, -.4);
    input.setTouchSprint(true);
    input.triggerTouchTrick();
    input.triggerTouchTrick();
    input.setTouchPrimary(true);
    const move = input.consumeMoveInput('Possession', 16, { x: .8, z: -.6 });
    expect(move.moveX).toBeCloseTo(0);
    expect(move.moveZ).toBeCloseTo(-.5);
    expect(move).toMatchObject({ sprint: true, trick: 'spin', shoot: true });
  });

  it('preserves neutral and locked movement, including a defender jumping during the shot', () => {
    const input = possession(false);
    const sideline = { x: 0, z: -1 };
    expect(input.consumeMoveInput('Possession', 16, sideline)).toMatchObject({ moveX: 0, moveZ: 0 });
    input.setTouchMove(1, 0);
    input.setGameplayLocked(true);
    expect(input.consumeMoveInput('Possession', 16, sideline)).toMatchObject({ moveX: 0, moveZ: 0 });
    input.syncDuelContext({ phase: 'QuestionReady', duelId: 'shot', displayedOptions: [],
      readingProtected: true, isAttacker: false });
    input.setTouchPrimary(true);
    expect(input.consumeMoveInput('QuestionReady', 16, sideline)).toEqual({
      moveX: 0, moveZ: 0, sprint: false, shoot: false, defense: 'jump',
    });
  });
});
