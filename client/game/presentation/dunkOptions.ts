import { DUNK_LABELS, DUNK_STYLES } from '../../../shared/rules/dunks';

export function populateDunkOptions(select: HTMLSelectElement): void {
  for (const style of DUNK_STYLES) {
    const label = DUNK_LABELS[style];
    select.add(new Option(label[0] + label.slice(1).toLowerCase(), style));
  }
}
