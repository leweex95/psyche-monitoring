import test from "node:test";
import assert from "node:assert/strict";
import {qualityGate,releaseDecision,costPerSuccess,comparableCandidates,candidateDelta,evidenceIsFresh} from "../src/productDecision.ts";
import type {ModelEvaluation} from "../src/modelEvaluation.ts";

// Authored test evidence only.
const metric={name:"semantic_claim_support",unit:"ratio",evidence_class:"human_review",status:"measured",
 value:0.96,denominator:100,observations:100,expected_observations:100,missing_observations:0,aggregation:"weighted_ratio"};
const report={suite:"extraction-4vr",dataset_sha256:"a",runner_sha256:"b",evaluator_version:"v1",case_count:100,
 provider:"browser",output_control:"advisory",output_token_target:1500,max_case_attempts:80,max_run_attempts:600,
 model_sha256:null,prompt_bundle_sha256:"p1",execution_status:"completed",decision:"measured",source:{dirty:false},
 counts:{completed:100},browser_cost:{failed_invocations:0,indeterminate_invocations:0},metrics:[metric]} as unknown as ModelEvaluation;

test("release gates require complete independent evidence",()=>{
 assert.equal(qualityGate(report).state,"pass");
 for(const change of [{value:null},{evidence_class:"automated_proxy"},{missing_observations:1},{status:"partial"}]){
  assert.equal(qualityGate({...report,metrics:[{...metric,...change}]} as unknown as ModelEvaluation).state,"unknown");
 }
 assert.equal(releaseDecision([]),"Hold");
 assert.equal(releaseDecision([qualityGate(report),{label:"Safety",state:"unknown",detail:""}]),"Hold");
 assert.equal(evidenceIsFresh(null,100),false);
 assert.equal(evidenceIsFresh(100,100+86400001),false);
 assert.equal(evidenceIsFresh(100,200),true);
});
test("cost per success requires complete pricing and a positive denominator",()=>{
 assert.equal(costPerSuccess(4,2,true),2);
 assert.equal(costPerSuccess(4,0,true),null);
 assert.equal(costPerSuccess(4,2,false),null);
 assert.equal(costPerSuccess(null,2,true),null);
});
test("prompt comparisons preserve evaluation contracts and coverage",()=>{
 const candidate={...report,prompt_bundle_sha256:"p2",metrics:[{...metric,value:0.98}]} as unknown as ModelEvaluation;
 assert.equal(comparableCandidates(candidate,report),true);
 assert.ok(Math.abs(candidateDelta(candidate,report,metric.name)!-0.02)<1e-8);
 assert.equal(comparableCandidates({...candidate,dataset_sha256:"other"},report),false);
 assert.equal(candidateDelta({...candidate,metrics:[{...candidate.metrics[0],status:"partial"}]},report,metric.name),null);
});
