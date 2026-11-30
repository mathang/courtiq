import w01PackJson from './approved-packs/spx101-w01-professional-practice.json';
import w02PackJson from './approved-packs/spx101-w02-apss-screening.json';
import w03PackJson from './approved-packs/spx101-w03-coaching-science.json';
import w04PackJson from './approved-packs/spx101-w04-biomechanics.json';
import w05PackJson from './approved-packs/spx101-w05-measurement-quality.json';
import w06PackJson from './approved-packs/spx101-w06-cardiorespiratory-physiology.json';
import w07PackJson from './approved-packs/spx101-w07-physiology-2.json';
import w08PackJson from './approved-packs/spx101-w08-practice-reflection.json';
import w09PackJson from './approved-packs/spx101-w09-performance-analysis.json';
import w10PackJson from './approved-packs/spx101-w10-training-principles.json';
import w11PackJson from './approved-packs/spx101-w11-sport-exercise-psychology.json';
import w12PackJson from './approved-packs/spx101-w12-careers.json';
import {
  QuestionPack,
  validateQuestionPack,
} from '../shared/content/question-schema';

function assertValidPack(raw: unknown, label: string): QuestionPack {
  const result = validateQuestionPack(raw);
  if (!result.valid) {
    throw new Error(
      `Bundled question pack "${label}" failed validation:\n${result.errors.join('\n')}`
    );
  }
  return raw as QuestionPack;
}

const WEEKLY_PACKS: readonly QuestionPack[] = Object.freeze([
  assertValidPack(w01PackJson, 'spx101-w01-professional-practice'),
  assertValidPack(w02PackJson, 'spx101-w02-apss-screening'),
  assertValidPack(w03PackJson, 'spx101-w03-coaching-science'),
  assertValidPack(w04PackJson, 'spx101-w04-biomechanics'),
  assertValidPack(w05PackJson, 'spx101-w05-measurement-quality'),
  assertValidPack(w06PackJson, 'spx101-w06-cardiorespiratory-physiology'),
  assertValidPack(w07PackJson, 'spx101-w07-physiology-2'),
  assertValidPack(w08PackJson, 'spx101-w08-practice-reflection'),
  assertValidPack(w09PackJson, 'spx101-w09-performance-analysis'),
  assertValidPack(w10PackJson, 'spx101-w10-training-principles'),
  assertValidPack(w11PackJson, 'spx101-w11-sport-exercise-psychology'),
  assertValidPack(w12PackJson, 'spx101-w12-careers'),
]);

export function getCampaignWeekPack(week: number): QuestionPack {
  const pack = WEEKLY_PACKS[week - 1];
  if (!pack) throw new RangeError(`Unknown campaign week ${week}`);
  return pack;
}

// The first two entries preserve the default pack and existing host integrations.
export const BUNDLED_QUESTION_PACKS: readonly QuestionPack[] = Object.freeze([
  getCampaignWeekPack(9), getCampaignWeekPack(5),
  ...WEEKLY_PACKS.filter(pack => ![5, 9].includes(pack.questions[0].week)),
]);

export function getBundledPackById(packId: string): QuestionPack | undefined {
  return BUNDLED_QUESTION_PACKS.find((p) => p.packId === packId);
}
