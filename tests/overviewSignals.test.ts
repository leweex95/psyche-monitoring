import test from "node:test";
import assert from "node:assert/strict";
import {formatDuration,overviewSignal} from "../src/overviewSignals.ts";
import type {Output} from "../src/direct";

test("duration uses readable seconds and minutes",()=>{
 assert.equal(formatDuration(43495.4),"43.5 s");
 assert.equal(formatDuration(60000),"60.0 s");
 assert.equal(formatDuration(72000),"1 min 12.0 s");
 assert.equal(formatDuration(120000),"2 min");
});
test("quality describes the measured test and excludes missing evidence",()=>{
 const output={workflow_id:"model-evaluation",metrics:[{name:"curated_retrieval_accuracy",status:"measured",value:1,numerator:10,denominator:10}]} as unknown as Output;
 assert.deepEqual(overviewSignal(output,"quality"),{value:"100.0%",description:"of test cases retrieved the expected memory (10 of 10)."});
 assert.equal(overviewSignal(output,"safety"),null);
 const missing={workflow_id:"model-evaluation",metrics:[{name:"curated_retrieval_accuracy",status:"missing",value:null}]} as unknown as Output;
 assert.equal(overviewSignal(missing,"quality"),null);
});
test("turn timing identifies the percentile and workload",()=>{
 const output={workflow_id:"model-evaluation",metrics:[{name:"p95_e2e_turn_latency_ms",status:"measured",value:72000}]} as unknown as Output;
 assert.deepEqual(overviewSignal(output,"latency"),{value:"1 min 12.0 s",description:"95% of measured conversation turns finished within this time."});
});
