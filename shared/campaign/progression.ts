import type { AiDifficultyId } from '../config/balance';
import type { CampaignRivalStyle } from '../rules/aiOpponent';
import { appearanceFor } from '../config/appearance';
import { RIVAL_IDENTITIES } from '../config/rivalAppearance';
import { COURSE_WEEKS, type CourseCode } from '../content/courses';

export const FINAL_DUNK_LEVEL = COURSE_WEEKS;
export const COACH_JERSEY_NUMBER = 15;
export const COACH_EMAIL = 'rclark@usc.edu.au';
export const COACH_CONCESSION = 'You got me. You should be the one teaching this course.';
export function completionCode(course: CourseCode): string { return course + 'MAXXED'; }
export const CAMPAIGN_KEY = 'courtiq.campaign.v1';
export function campaignStorageKey(course: CourseCode): string {
  return course === 'SPX101' ? CAMPAIGN_KEY : 'courtiq.campaign.SPX100.v1';
}

export type GearSlot = 'jersey' | 'shoes' | 'hair';
export type RewardHair = 'hawk' | 'puffs' | 'crest';
export interface CampaignBoss {
  week: number; index: number; name: string; difficulty: AiDifficultyId;
  style: CampaignRivalStyle; appearancePreset: number;
}
const rivals = [
  ['Scout','Pace','First Light'], ['Vale','Dot','Gatekeeper'], ['Cruz','Pivot','Switch'],
  ['Flux','Banks','Torque'], ['Gauge','Delta','Calibre'], ['Pulse','Tempo','Redline'],
  ['Surge','Twitch','Voltage'], ['Reef','Forge','Atlas'], ['Echo','Trace','Vector'],
  ['Dash','Relay','Overdrive'], ['Onyx','Talon','Eclipse'], ['Nova','Comet','Ross Clark'],
];
export const CAMPAIGN_OPPONENTS: readonly CampaignBoss[] = rivals.flatMap((names, i) => names.map((name, index) => ({
  week: i + 1, index, name, difficulty: (i < 3 ? ['beginner','beginner','intermediate'] : i < 7 ?
    ['beginner','intermediate','advanced'] : ['intermediate','advanced','advanced'])[index] as AiDifficultyId,
  style: i + 1 === COURSE_WEEKS && index === 2 ? 'coach' : (['driver', 'shooter', 'stopper'] as const)[(i + index) % 3],
  appearancePreset: i + 1 === COURSE_WEEKS && index === 2 ? appearanceFor(0, 3)
    : appearanceFor((i * 3 + index) % 2 === 0 ? 1 : 0, (i + index) % 4),
})));
export function campaignOpponent(week: number, index: number): CampaignBoss | undefined {
  return CAMPAIGN_OPPONENTS.find(b => b.week === week && b.index === index);
}
export const CAMPAIGN_DUNKS = ["360 Windmill","720 Windmill","Forward Somersault","Twisting Somersault","Double Somersault","Triple Somersault","Double-Twist Double Flip","Barrel-Roll Double Flip","Triple-Twist Double Flip","Twisting Triple Flip","Triple-Twist Triple Flip","Meteor Dunk"].map((name,i) => ({week:i+1,name}));
export function getCampaignDunk(week: number) {return CAMPAIGN_DUNKS.find(d => d.week === week);}
const shades = [
  ['Coral','#fb775d'],['Lagoon','#16c4ca'],['Lilac','#b79af9'],['Sunrise','#ffb83e'],
  ['Cobalt','#638dff'],['Mint','#67e3b5'],['Plum','#ac6bc7'],['Flame','#e84748'],
  ['Lemon','#e7d658'],['Ice','#96d6fa'],['Rose','#fa84c7'],['Silver','#c4c9d1'],
];
const rewardHairStyles = ['hawk', 'puffs', 'crest'] as const;
const rewardHairNames = { hawk: 'mohawk', puffs: 'twin puffs', crest: 'swept crest' };
export interface CampaignCosmetic {
  id: string;
  name: string;
  slot: GearSlot;
  colour: string;
  rewardHair?: RewardHair;
}
export const COSMETICS: readonly CampaignCosmetic[] = shades.flatMap(([name, colour], i) => {
  const rewardHair = name === 'Rose' ? 'puffs' : rewardHairStyles[Number.parseInt(colour.slice(1), 16) % 3];
  return [
    { id: 'jersey-' + i, name: name + ' jersey', slot: 'jersey', colour },
    { id: 'shoes-' + i, name: name + ' high-tops', slot: 'shoes', colour },
    { id: 'hair-' + i, name: name + ' ' + rewardHairNames[rewardHair], slot: 'hair', colour, rewardHair },
  ];
});
export interface CampaignProgress {
  version: 1;
  items: string[];
  equipped: Partial<Record<GearSlot, string>>;
  nextDunkWeek: number;
}

export function newCampaign(): CampaignProgress {
  return { version: 1, items: [], equipped: {}, nextDunkWeek: 0 };
}

export function canChallenge(progress: CampaignProgress, boss: CampaignBoss): boolean {
  return boss.week >= 1 && boss.week <= COURSE_WEEKS && boss.index >= 0 && boss.index < 3
    && (boss.week - 1) * 3 + boss.index <= progress.items.length;
}

export function equipItem(progress: CampaignProgress, id: string): CampaignProgress {
  const item = COSMETICS.find(c => c.id === id && progress.items.includes(id));
  return item ? { ...progress, equipped: { ...progress.equipped, [item.slot]: id } } : progress;
}

export function unequipItem(progress: CampaignProgress, slot: GearSlot): CampaignProgress {
  if (!progress.equipped[slot]) return progress;
  const equipped = { ...progress.equipped };
  delete equipped[slot];
  return { ...progress, equipped };
}

export function unlockedDunkWeek(progress: CampaignProgress): number {
  return Math.floor(progress.items.length / 3);
}

export function clearDunkDebut(progress: CampaignProgress, throughWeek: number): CampaignProgress {
  return progress.nextDunkWeek > 0 && progress.nextDunkWeek <= throughWeek
    ? { ...progress, nextDunkWeek: 0 }
    : progress;
}

export function recordWin(
  progress: CampaignProgress, boss: CampaignBoss, won: boolean, rng = Math.random,
  previouslyUnlockedWeek = unlockedDunkWeek(progress),
) {
  const fresh = won && (boss.week - 1) * 3 + boss.index === progress.items.length;
  const remaining = COSMETICS.filter(item => !progress.items.includes(item.id));
  const cosmetic = fresh ? remaining[Math.min(remaining.length - 1, Math.floor(rng() * remaining.length))] : undefined;
  if (!cosmetic) return { progress, cosmetic, dunk: undefined };
  const earned: CampaignProgress = { ...progress, items: [...progress.items, cosmetic.id] };
  const dunk = boss.index === 2 && boss.week > previouslyUnlockedWeek ? getCampaignDunk(boss.week) : undefined;
  return { progress: dunk ? { ...earned, nextDunkWeek: dunk.week } : earned, cosmetic, dunk };
}

export function loadCampaign(storage?: Pick<Storage, 'getItem'>, course: CourseCode = 'SPX101'): CampaignProgress {
  try {
    const raw = JSON.parse((storage ?? localStorage).getItem(campaignStorageKey(course)) ?? 'null');
    if (raw?.version !== 1 || !Array.isArray(raw.items)) return newCampaign();
    const items: string[] = [];
    for (const id of raw.items) {
      if (items.includes(id) || !COSMETICS.some(item => item.id === id)) break;
      items.push(id);
    }
    let progress: CampaignProgress = { ...newCampaign(), items };
    for (const item of COSMETICS) {
      if (raw.equipped?.[item.slot] === item.id) progress = equipItem(progress, item.id);
    }
    if (Number.isInteger(raw.nextDunkWeek) && raw.nextDunkWeek > 0 && raw.nextDunkWeek <= unlockedDunkWeek(progress)) {
      progress.nextDunkWeek = raw.nextDunkWeek;
    }
    return progress;
  } catch {
    return newCampaign();
  }
}

export function saveCampaign(
  progress: CampaignProgress, storage?: Pick<Storage, 'setItem'>, course: CourseCode = 'SPX101',
): void {
  try {
    (storage ?? localStorage).setItem(campaignStorageKey(course), JSON.stringify(progress));
  } catch {
    // Session play remains available when browser storage is unavailable.
  }
}

export function bossLook(boss: CampaignBoss) {
  if (boss.style === 'coach') {
    return {
      jersey: '#1948a2', trim: '#fbc644', skin: '#d59b70', hair: '#8d572f',
      hairStyle: 'crop' as const, shoes: '#f3e9cf', jerseyNumber: COACH_JERSEY_NUMBER, heightScale: .86,
    };
  }
  const index = (boss.week - 1) * 3 + boss.index;
  const [skin, hair, hairStyle] = RIVAL_IDENTITIES[index];
  return { jersey: shades[index % 12][1], shoes: shades[(index + 3) % 12][1], skin, hair, hairStyle };
}
