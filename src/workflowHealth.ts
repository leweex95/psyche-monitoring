import type { Snapshot, Workflow } from "./direct";

export type HealthState = "healthy" | "failed" | "attention" | "running" | "unverified" | "stale";

// This summarizes retained execution evidence. It never launches a workflow.
export function workflowHealth(workflow: Workflow, now: number): HealthState {
  if (!workflow.active) return "attention";
  const run = workflow.latest;
  if (!run) return "unverified";
  if (["error", "crashed", "canceled"].includes(run.status)) return "failed";
  if (["new", "running", "waiting"].includes(run.status)) return "running";
  if (run.decision === "attention_required") return "attention";
  if (run.status !== "success" || !run.output_available ||
      !["pass", "measured"].includes(run.decision ?? "") ||
      !workflow.fingerprint || run.workflow_fingerprint !== workflow.fingerprint ||
      run.stopped_ms === null || run.stopped_ms > now) return "unverified";
  return now - run.stopped_ms > 7 * 86400000 ? "stale" : "healthy";
}

export function healthRows(snapshot: Snapshot | null, connected: boolean, now: number) {
  if (!snapshot || !connected || !snapshot.connected || snapshot.limited ||
      snapshot.last_sync_ms === null || now - snapshot.last_sync_ms > 25000 ||
      snapshot.last_sync_ms > now) return null;
  return snapshot.workflows.filter(w => w.managed).map(workflow => ({
    workflow, state: workflowHealth(workflow, now),
  }));
}
