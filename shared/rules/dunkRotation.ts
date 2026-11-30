import { CAMPAIGN_DUNKS, FINAL_DUNK_LEVEL } from '../campaign/progression';
import { DUNK_STYLES, type DunkStyle } from './dunks';

export interface DunkFinish {
  readonly style: DunkStyle;
  readonly level: number;
}

export function chooseDunkFinish(
  unlockedWeek: number, debutWeek: number, meteorOnly: boolean, previous: DunkFinish | null, rng: () => number,
  coach = false,
): DunkFinish {
  if (meteorOnly) return { style: 'windmill', level: FINAL_DUNK_LEVEL };
  if (debutWeek > 0) return { style: 'windmill', level: debutWeek };
  const finishes: DunkFinish[] = [
    ...(coach ? [] : DUNK_STYLES.map(style => ({ style, level: 0 }))),
    ...CAMPAIGN_DUNKS.slice(coach ? FINAL_DUNK_LEVEL - 5 : 0, unlockedWeek).map(({ week }) => ({ style: 'windmill' as const, level: week })),
  ];
  const available = finishes.filter(finish => finish.level !== previous?.level || finish.style !== previous.style);
  return available[Math.floor(rng() * available.length)] ?? available[0];
}
