import test from "node:test";
import assert from "node:assert/strict";
import {parseDailyAcceptance} from "../src/direct.ts";
import {DAILY_MODEL_SUITES} from "../src/modelEvaluation.ts";

const end=1765789200000;
const start=end-86400000;
function evidence(){
 const suites=Object.entries(DAILY_MODEL_SUITES).map(([suite,expected_cases],i)=>({suite,expected_cases,workflow_id:"w"+i,scheduled_executions:[String(i+1)],status:"completed"}));
 const cases=suites.reduce((n,s)=>n+s.expected_cases,0);
 return {schema_version:1,timezone:"Europe/Budapest",window_start_ms:start,window_end_ms:end,last_sync_ms:end+1000,discovery_complete:true,expected_suites:9,completed_suites:9,expected_cases:cases,completed_suite_cases:cases,decision:"pass",suites};
}
test("daily audit validates full suite catalog and totals",()=>{assert.equal(parseDailyAcceptance(evidence())?.completed_suites,9);assert.equal(parseDailyAcceptance(undefined),null);});
test("daily audit rejects inconsistent pass and missing execution evidence",()=>{const r=evidence();r.suites[0].status="missing_scheduled_execution";assert.throws(()=>parseDailyAcceptance(r));const s=evidence();s.suites[0].scheduled_executions=[];assert.throws(()=>parseDailyAcceptance(s));assert.throws(()=>parseDailyAcceptance({...evidence(),discovery_complete:false}));});
test("daily audit accepts explicit incomplete status, not a pass",()=>{const r=evidence();r.suites[0].status="terminal_evidence_incomplete";r.completed_suites--;r.completed_suite_cases-=r.suites[0].expected_cases;r.decision="not_verified";assert.equal(parseDailyAcceptance(r)?.decision,"not_verified");});

test("on-demand historical review never counts as a daily acceptance suite",()=>{const r=evidence();r.suites[0].suite="memory-review-4vr";r.suites[0].expected_cases=12;assert.throws(()=>parseDailyAcceptance(r));});
