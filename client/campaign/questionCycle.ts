// Only question IDs are retained. Cycles are independent for different weekly pack versions.
const keyFor = (packId: string, version: number) => `courtiq.question-cycle.${packId}.v${version}`;

export function readQuestionCycle(packId: string, version: number): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyFor(packId, version)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveQuestionCycle(packId: string, version: number, ids: readonly string[]): void {
  try {
    localStorage.setItem(keyFor(packId, version), JSON.stringify(ids));
  } catch {
    // The match remains playable when device storage is unavailable.
  }
}
