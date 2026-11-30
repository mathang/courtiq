import spx100Week1 from './approved-packs/spx100-w01-movement-and-professional-roles.json';
import spx100Week2 from './approved-packs/spx100-w02-measuring-activity.json';
import spx100Week3 from './approved-packs/spx100-w03-movement-guidelines.json';
import spx100Week4 from './approved-packs/spx100-w04-initial-consultation.json';
import spx100Week5 from './approved-packs/spx100-w05-activity-and-prevention.json';
import spx100Week6 from './approved-packs/spx100-w06-sedentary-behaviour.json';
import spx100Week7 from './approved-packs/spx100-w07-behaviour-change.json';
import spx100Week8 from './approved-packs/spx100-w08-social-determinants.json';
import spx100Week9 from './approved-packs/spx100-w09-movement-equity.json';
import spx100Week10 from './approved-packs/spx100-w10-behaviour-change-models.json';
import spx100Week11 from './approved-packs/spx100-w11-lifespan-and-inclusion.json';
import spx100Week12 from './approved-packs/spx100-w12-integrated-programming.json';
import type { CourseCode } from '../shared/content/courses';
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

const SPX101_PACKS: readonly QuestionPack[] = Object.freeze([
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

const SPX100_PACKS: readonly QuestionPack[] = Object.freeze([
  assertValidPack(spx100Week1, 'spx100-w01-movement-and-professional-roles'),
  assertValidPack(spx100Week2, 'spx100-w02-measuring-activity'),
  assertValidPack(spx100Week3, 'spx100-w03-movement-guidelines'),
  assertValidPack(spx100Week4, 'spx100-w04-initial-consultation'),
  assertValidPack(spx100Week5, 'spx100-w05-activity-and-prevention'),
  assertValidPack(spx100Week6, 'spx100-w06-sedentary-behaviour'),
  assertValidPack(spx100Week7, 'spx100-w07-behaviour-change'),
  assertValidPack(spx100Week8, 'spx100-w08-social-determinants'),
  assertValidPack(spx100Week9, 'spx100-w09-movement-equity'),
  assertValidPack(spx100Week10, 'spx100-w10-behaviour-change-models'),
  assertValidPack(spx100Week11, 'spx100-w11-lifespan-and-inclusion'),
  assertValidPack(spx100Week12, 'spx100-w12-integrated-programming'),
]);

export function getCampaignWeekPack(week: number, course: CourseCode = 'SPX101'): QuestionPack {
  const pack = (course === 'SPX101' ? SPX101_PACKS : SPX100_PACKS)[week - 1];
  if (!pack) throw new RangeError(`Unknown campaign week ${week}`);
  return pack;
}

// The first two entries preserve the default pack and existing host integrations.
export const BUNDLED_QUESTION_PACKS: readonly QuestionPack[] = Object.freeze([
  getCampaignWeekPack(9), getCampaignWeekPack(5),
  ...SPX101_PACKS.filter(pack => ![5, 9].includes(pack.questions[0].week)),
  ...SPX100_PACKS,
]);

export function getBundledPackById(packId: string): QuestionPack | undefined {
  return BUNDLED_QUESTION_PACKS.find((p) => p.packId === packId);
}
