import test from "node:test";
import assert from "node:assert/strict";
import {parseReport} from "../src/report.ts";

function report(){
 const group={profile_id:"flash",provider:"deepseek",requested_model:"deepseek-flash",thinking:false,probe:"generation",
  planned:2,statuses:{passed:2},eligible_observed:2,success_rate:1,logical_calls_observed:2,latency_samples:2,
  latency_p50_ms:100,latency_p95_ms:120,ttft_samples:0,ttft_p50_ms:null,ttft_p95_ms:null,failure_classes:{},model_identity:{match:2},
  input_tokens:{reported_sum:20,observed_count:2,attempted_count:2},output_tokens:{reported_sum:4,observed_count:2,attempted_count:2},actual_cost_usd:null};
 return {schema_version:1,run_id:"n8n-test",mode:"live",fixture_only:false,execution_status:"completed",decision:"pass",
  planned_probes:2,status_counts:{passed:2},logical_calls_observed:2,indeterminate_call_count:0,actual_cost_usd:null,groups:[group],
  comparison:{baseline_run_id:null,regressions:[],missing_evidence:[]},workflow_transport:null,
  source:{commit:"a".repeat(40),dirty:false},contract:{probe_version:"v1",mode:"live",repetitions:2,timeout_seconds:30,max_output_tokens:64,suite:"support-triage-v1"},
  attention_required:false,latency_method:"nearest_rank",runner_sha256:"b".repeat(64),
  portfolio:{schema_version:1,suite:"support-triage-v1",thresholds:{quality:.9,reliability:.95,max_p95_increase_percent:20},
   baseline_run_id:null,profiles:[{profile_id:"flash",provider:"deepseek",model:"deepseek-flash",planned:2,returned:2,passed:2,
    quality:1,reliability:1,latency_samples:2,p50_ms:100,p95_ms:120,estimated_cost_usd:.002,cost_per_pass_usd:.001,
    eligible:true,exclusion_reasons:[],regressions:[]}],recommended_profile:"flash"}};
}
test("portfolio report retains suite and evidence",()=>{
 const parsed=parseReport(report());assert.equal(parsed.contract.suite,"support-triage-v1");
 assert.equal(parsed.portfolio?.recommended_profile,"flash");assert.equal(parsed.portfolio?.profiles[0].quality,1);
});
test("portfolio rejects mismatched identity, unsupported recommendations and fixture claims",()=>{
 const a=report();a.portfolio.profiles[0].model="other";assert.throws(()=>parseReport(a));
 const b=report();b.portfolio.recommended_profile="missing";assert.throws(()=>parseReport(b));
 const c=report();c.mode="fixture";assert.throws(()=>parseReport(c));
 const d=report();d.portfolio.profiles[0].quality=2;assert.throws(()=>parseReport(d));
});
