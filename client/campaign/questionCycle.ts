// Keep seen IDs when a weekly bank grows. The match engine drops IDs absent from the new version.
const keyFor = (packId: string, version: number) => `courtiq.question-cycle.${packId}.v${version}`;

export function readQuestionCycle(packId: string, version: number): string[] {
  try {
    const current = localStorage.getItem(keyFor(packId, version));
    const previous = version > 1 ? localStorage.getItem(keyFor(packId, version - 1)) : null;
    const saved: unknown = JSON.parse(current ?? previous ?? '[]');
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
