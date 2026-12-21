import test from "node:test";
import assert from "node:assert/strict";
import { healthRows, workflowHealth } from "../src/workflowHealth.ts";
import type { Snapshot, Workflow } from "../src/direct";

const now = 1800000000000;
const workflow = {
  id: "1", name: "Synthetic", active: true, managed: true, fingerprint: "a",
  latest: { id: "2", status: "success", decision: "measured", output_available: true,
    workflow_fingerprint: "a", stopped_ms: now - 1000 },
} as Workflow;

test("health requires matching, recent evidence", () => {
  assert.equal(workflowHealth(workflow, now), "healthy");
  assert.equal(workflowHealth({...workflow, fingerprint: "b"}, now), "unverified");
  assert.equal(workflowHealth({...workflow, latest: null}, now), "unverified");
  assert.equal(workflowHealth({...workflow, latest: {...workflow.latest!, stopped_ms: now - 8 * 86400000}}, now), "stale");
  assert.equal(workflowHealth({...workflow, latest: {...workflow.latest!, status: "error"}}, now), "failed");
  assert.equal(workflowHealth({...workflow, latest: {...workflow.latest!, decision: "inconclusive"}}, now), "unverified");
});

test("stale or incomplete inventory remains unavailable", () => {
  const snapshot = {connected: true, limited: false, last_sync_ms: now, workflows: [workflow]} as Snapshot;
  assert.equal(healthRows(snapshot, true, now)?.length, 1);
  assert.equal(healthRows({...snapshot, limited: true}, true, now), null);
  assert.equal(healthRows(snapshot, false, now), null);
  assert.equal(healthRows(snapshot, true, now + 26000), null);
});
