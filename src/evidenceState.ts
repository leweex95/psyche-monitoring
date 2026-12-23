export type EvidenceState = "loading" | "unavailable" | "stale" | "failed" | "ready";

// An empty collection is meaningful only after a successful, current response.
export function evidenceState(input: {
  received: boolean; connected: boolean; lastSync: number | null;
  failed?: boolean; loading?: boolean; now?: number;
}): EvidenceState {
  if (input.failed) return "failed";
  if (!input.received) return input.loading ? "loading" : "unavailable";
  if (!input.connected || input.lastSync === null) return "unavailable";
  const age = (input.now ?? Date.now()) - input.lastSync;
  return age < 0 || age >= 25000 ? "stale" : "ready";
}

export function evidenceMessage(state: EvidenceState, subject: string): string {
  if (state === "loading") return `Loading ${subject}…`;
  if (state === "stale") return `${subject} is stale. Refresh the local monitor to verify current evidence.`;
  if (state === "failed") return `${subject} could not be loaded. Check the local monitor connection and retry.`;
  return `${subject} is unavailable until the local monitor is connected and current.`;
}
