import { normaliseAppearancePreset } from './appearance';
import type { RivalHair } from './rivalAppearance';

export const PLAYER_PROFILE_KEY = 'courtiq.player-profile.v1';

export const HAIR_STYLES: ReadonlyArray<readonly [RivalHair, string]> = [
  ['crop', 'Close crop'], ['curl', 'Natural curls'], ['high', 'High top'],
  ['swept', 'Side sweep'], ['tied', 'Ponytail'], ['braid', 'Twin braids'], ['bald', 'Shaved'],
];

export const HAIR_COLOURS = [
  ['#201916', 'Black'], ['#503023', 'Chestnut'], ['#ad612f', 'Copper'],
  ['#e6ba69', 'Golden blond'], ['#d8d4d2', 'Silver'], ['#7452ad', 'Violet'],
  ['#1d938a', 'Teal'], ['#e777a6', 'Bubblegum'],
] as const;

export const KIT_COLOURS = [
  ['#ffbd2d', 'Gold'], ['#f26b58', 'Coral'], ['#d33e57', 'Crimson'],
  ['#22385a', 'Navy'], ['#3869d2', 'Royal blue'], ['#23acaf', 'Lagoon'],
  ['#83d8b2', 'Mint'], ['#8659c0', 'Violet'], ['#f7f3e8', 'Ivory'], ['#272a32', 'Black'],
] as const;

export const JERSEY_PATTERNS = [
  ['solid', 'Classic solid'], ['pinstripe', 'Pinstripe'], ['diagonal', 'Diagonal stripes'],
  ['panel', 'Side panels'],
] as const;
export type JerseyPattern = (typeof JERSEY_PATTERNS)[number][0];

export interface PlayerProfile {
  version: 1;
  appearancePreset: number;
  hairStyle: RivalHair | '';
  hair: string;
  jersey: string;
  jerseyPattern: JerseyPattern | '';
  shorts: string;
  shoes: string;
  headband: string;
  armSleeve: string;
  jerseyNumber: number | null;
}

function option(value: unknown, values: ReadonlyArray<readonly [string, string]>): string {
  return typeof value === 'string' && values.some(([id]) => value === id) ? value : '';
}

export function normalisePlayerProfile(value?: unknown): PlayerProfile {
  const p = value as Partial<PlayerProfile> | null | undefined;
  const valid = p?.version === 1 ? p : null;
  return {
    version: 1,
    appearancePreset: normaliseAppearancePreset(valid?.appearancePreset),
    hairStyle: option(valid?.hairStyle, HAIR_STYLES) as PlayerProfile['hairStyle'],
    hair: option(valid?.hair, HAIR_COLOURS),
    jersey: option(valid?.jersey, KIT_COLOURS),
    jerseyPattern: option(valid?.jerseyPattern, JERSEY_PATTERNS) as PlayerProfile['jerseyPattern'],
    shorts: option(valid?.shorts, KIT_COLOURS),
    shoes: option(valid?.shoes, KIT_COLOURS),
    headband: valid?.headband === 'none' ? 'none' : option(valid?.headband, KIT_COLOURS),
    armSleeve: valid?.armSleeve === 'none' ? 'none' : option(valid?.armSleeve, KIT_COLOURS),
    jerseyNumber: typeof valid?.jerseyNumber === 'number' && Number.isInteger(valid.jerseyNumber)
      && valid.jerseyNumber >= 0 && valid.jerseyNumber <= 99 ? valid.jerseyNumber : null,
  };
}

export function loadPlayerProfile(storage?: Pick<Storage, 'getItem'>): PlayerProfile {
  try {
    return normalisePlayerProfile(JSON.parse((storage ?? localStorage).getItem(PLAYER_PROFILE_KEY) ?? 'null'));
  } catch {
    return normalisePlayerProfile();
  }
}

export function savePlayerProfile(profile: PlayerProfile, storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? localStorage).setItem(PLAYER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // The look stays active for the current session.
  }
}
