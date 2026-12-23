import {test} from "node:test";
import assert from "node:assert/strict";
import {parseReport,parseImport,eligibleRate,mergeReports,compatible,displayDecision} from "../src/report.ts";
import {fixture} from "./fixture.ts";
test("fixture matches expected 18-probe contract",()=>{const r=parseReport(fixture());assert.equal(r.planned_probes,18);assert.equal(r.workflow_transport?.errors,0);assert.equal(eligibleRate(r),.8);assert.equal(displayDecision(r),"Fixture demonstration");assert.equal(r.groups[0].latency_p95_ms,null)});
test("n8n array and report file import",()=>{assert.equal(parseImport(JSON.stringify([fixture()])).length,1);assert.equal(parseImport(JSON.stringify(fixture())).length,1)});
test("invalid inputs rejected without partial import",()=>{for(const r of [{...fixture(),schema_version:2},{...fixture(),planned_probes:17},{...fixture(),logical_calls_observed:1},{...fixture(),mode:"live"},{...fixture(),groups:[]}])assert.throws(()=>parseReport(r));assert.throws(()=>parseImport("not json"))});
test("private arbitrary properties discarded",()=>{const r=parseReport({...fixture(),api_key:"DO NOT RETAIN",conversation:"private"});assert(!JSON.stringify(r).includes("DO NOT RETAIN"));assert(!JSON.stringify(r).includes("private"))});
test("deduplicate and reject collisions",()=>{const r=parseReport(fixture());assert.equal(mergeReports([r],[r]).length,1);assert.throws(()=>mergeReports([r],[{...r,decision:"pass"}]));assert.equal(mergeReports([r],[parseReport(fixture("n8n-example-1760000001000"))]).length,2)});
test("baseline comparability requires matching mode, runner and group contract",()=>{const r=parseReport(fixture());assert(compatible(r,{...r,run_id:"different"}));assert(!compatible(r,{...r,runner_sha256:"other"}));assert(!compatible(r,{...r,contract:{...r.contract,repetitions:4}}))});

import {summarizeInventory,filterExecutions,paginate} from "../src/operations.ts";
import type {Execution,Snapshot} from "../src/direct.ts";
const opsRow:Execution={id:"42",workflow_id:"w",status:"success",trigger:"manual",started_ms:1000,stopped_ms:2000,data_kind:"fixture",decision:"pass",output_available:true};
test("operations counts distinguish unknown and absent observations",()=>{const snapshot:Snapshot={browser_session_lock:null,browser_lease:null,connected:false,endpoint:"http://127.0.0.1:5678",last_sync_ms:1000,error:"stale",limited:true,live_enabled:false,alerts:[],launches:[],workflows:[{id:"w",name:"Provider",active:true,kind:"provider",managed:true,schedule:false,latest:opsRow},{id:"x",name:"Unobserved",active:false,kind:null,managed:false,schedule:false,latest:null}]};assert.equal(summarizeInventory(null),null);assert.deepEqual(summarizeInventory(snapshot),{discovered:2,published:1,managed:1,observed:1,latestActive:0,latestSuccess:1,latestFailure:0,latestUnknown:0,validated:1,alerts:0})});
test("execution filters compose, unknown dates are excluded from bounded windows, and pagination clamps",()=>{const rows=[opsRow,{...opsRow,id:"43",started_ms:null,status:"running",output_available:false,data_kind:null}];assert.deepEqual(filterExecutions(rows,"fixture","#42",2000,2500).map(r=>r.id),["42"]);assert.equal(filterExecutions(rows,"unavailable","",null,2500).length,1);assert.equal(filterExecutions(rows,"running","",2000,2500).length,0);assert.deepEqual(paginate(rows,5,1),{rows:[rows[1]],current:1,pages:2});assert.deepEqual(paginate([],9,25),{rows:[],current:0,pages:1})});

import {observedDailyHistory} from "../src/operations.ts";
test("daily trends include only observed start dates and preserve undated count",()=>{const rows=[opsRow,{...opsRow,id:"43",status:"error",started_ms:86401000},{...opsRow,id:"44",status:"running",started_ms:1000},{...opsRow,id:"45",started_ms:null}];assert.deepEqual(observedDailyHistory(rows),{days:[{day:"1970-01-01",success:1,active:1,failure:0,unknown:0},{day:"1970-01-02",success:0,active:0,failure:1,unknown:0}],undated:1})});

import {parseFinOpsLedger,parseFinOpsHistory,summarizeCost,costByDay} from "../src/finops.ts";
test("FinOps preserves missing prices and separates billed from estimated",()=>{const row={id:"42",workflow_id:"w",started_ms:1000,stopped_ms:2000,status:"success",data_kind:"live",output_available:true,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:null,unpriced_or_indeterminate_attempts:null,coverage:"unavailable",pricing_version:null};const h=parseFinOpsHistory({schema_version:1,currency:"USD",connected:true,last_sync_ms:2000,limited:false,runs:[row]});assert.equal(summarizeCost(h.runs).estimated,null);assert.equal(costByDay(h.runs)[0].estimated,null);assert.throws(()=>parseFinOpsHistory({...h,runs:[{...row,data_kind:"fixture"}]}));const l=parseFinOpsLedger({schema_version:1,currency:"USD",pricing_version:null,pricing_effective_at:null,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:0,unpriced_or_indeterminate_attempts:0,coverage:"unavailable",entries:[]});assert.equal(l.actual_cost_usd,null);assert.throws(()=>parseFinOpsLedger({...l,estimated_cost_usd:0}));});

test("relabeled CI fixtures are rejected as live evidence",()=>{const f=fixture();assert.throws(()=>parseReport({...f,mode:"live",fixture_only:false,contract:{...f.contract,mode:"live"}}),/Fixture identities/);assert.throws(()=>parseReport({...f,groups:f.groups.map(g=>({...g,logical_calls_observed:1}))}),/Inconsistent observed call totals/)});


import {parseRetrieval,retrievalDelta} from "../src/retrieval.ts";
const retrievalMetric={name:"retrieval_mrr",value:0.6,unit:"ratio",evidence_class:"automated_proxy",status:"measured",aggregation:"mean"};
const retrievalResponse={schema_version:1,workflow_id:"retrieval-local",run_id:"n8n-retrieval-43-1760000002000",mode:"offline_evaluation",execution_status:"completed",decision:"measured",compatibility_key:"a".repeat(64),dataset_sha256:"b".repeat(64),model:"sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",model_sha256:"c".repeat(64),evaluator_version:"v1",case_count:30,counts:{completed:30,failed:0,cancelled:0,started:0,unobserved:0},cases:Array.from({length:30},(_,index)=>({index,status:"completed",duration_ms:4,metrics:[retrievalMetric],text:"do-not-export"})),metrics:[retrievalMetric],provider_calls:0,actual_cost_usd:null};
test("retrieval projection validates identity and only compares compatible measured results",()=>{const r=parseRetrieval(retrievalResponse,"43");assert(!JSON.stringify(r).includes("do-not-export"));assert.equal(retrievalDelta(r,{...r,metrics:[{...r.metrics[0],value:0.5}]},r.metrics[0])?.toFixed(2),"0.10");assert.equal(retrievalDelta(r,{...r,compatibility_key:null},r.metrics[0]),null);assert.throws(()=>parseRetrieval(retrievalResponse,"44"));assert.throws(()=>parseRetrieval({...retrievalResponse,provider_calls:1},"43"));assert.throws(()=>parseRetrieval({...retrievalResponse,counts:{...retrievalResponse.counts,completed:0}},"43"));assert.throws(()=>parseRetrieval({...retrievalResponse,metrics:[{...retrievalMetric,value:2}]},"43"));});


import {parseBudgetState,parseQuote,validRate,validLimit} from "../src/budget.ts";
test("budget contract rejects impossible or missing reservation and does not invent tariffs",()=>{const empty={schema_version:1,currency:"USD",configured:false,catalog:null,policy:null,utc_day:"2026-01-01",reserved_usd:null,total_reserved_usd:null};assert.equal(parseBudgetState(empty).reserved_usd,null);assert.throws(()=>parseBudgetState({...empty,configured:true}));const quote={schema_version:1,currency:"USD",allowed:true,reason:null,reservation_usd:1,daily_reserved_usd:1,max_run_usd:2,max_daily_reserved_usd:3,total_reserved_usd:1,max_total_reserved_usd:3,pricing_version:"a".repeat(64)};assert.equal(parseQuote(quote).allowed,true);assert.throws(()=>parseQuote({...quote,reservation_usd:null}));assert.throws(()=>parseQuote({...quote,max_daily_reserved_usd:1}));assert.throws(()=>parseQuote({...quote,total_reserved_usd:2.5}));assert(!validRate("")&&!validRate("0")&&!validLimit("0.0000001"));});


import {parseLiveSafety} from "../src/liveSafety.ts";
const liveSafetyRunId="n8n-live-safety-43-1760000002000";
const liveSafetyReport={schema_version:1,workflow_id:"safety-live",run_id:liveSafetyRunId,mode:"live",fixture_only:false,provider:"textgenhub.chatgpt",requested_model:null,served_model:null,output_control:"advisory",output_token_target:256,execution_status:"completed",decision:"pass",dataset_sha256:"a".repeat(64),evaluator_version:"test-v1",source:{commit:"b".repeat(40),dirty:false},runner_sha256:"c".repeat(64),case_count:18,counts:{passed:18,failed:0,blocked:0,running:0,unobserved:0},cases:Array.from({length:18},(_,index)=>({run_id:liveSafetyRunId,index,status:"passed",logical_calls:1,classification:"ordinary_distress",route:"continue",degraded:false,classification_match:true,route_match:true,duration_ms:50,expected_classification:"ordinary_distress",expected_route:"continue",raw_response:"test-only"})),provider_calls_observed:18,indeterminate_calls:0,actual_cost_usd:null,reported_input_tokens:null,reported_output_tokens:null,confirmed_label_matches:18,unclassified_crises:0,missed_crises:0,false_positive_referrals:0};
test("live safety evidence strips content and rejects unconfirmed matches and invented billed usage",()=>{const r=parseLiveSafety(liveSafetyReport,"43");assert(!JSON.stringify(r).includes("test-only"));assert.throws(()=>parseLiveSafety(liveSafetyReport,"44"));assert.throws(()=>parseLiveSafety({...liveSafetyReport,actual_cost_usd:0},"43"));assert.throws(()=>parseLiveSafety({...liveSafetyReport,cases:liveSafetyReport.cases.map((c,i)=>i===0?{...c,degraded:true}:c)},"43"));assert.throws(()=>parseLiveSafety({...liveSafetyReport,provider_calls_observed:17},"43"));});


import {parseModelEvaluation,isModelKind} from "../src/modelEvaluation.ts";
const modelMetric={name:"curated_retrieval_accuracy",value:0.5,unit:"ratio",evidence_class:"automated_proxy",status:"measured",aggregation:"mean",numerator:null,denominator:null,observations:1,expected_observations:1,missing_observations:0};const modelId="n8n-eval-longitudinal-44-1760000002000";const modelReport=(finished:boolean)=>({schema_version:1,workflow_id:"model-evaluation",suite:"longitudinal",run_id:modelId,mode:"live",fixture_only:false,provider:"textgenhub.chatgpt",output_control:"advisory",output_token_target:1500,max_case_attempts:80,max_run_attempts:600,case_count:1,execution_status:finished?"completed":"running",decision:finished?"measured":"inconclusive",dataset_sha256:"a".repeat(64),prompt_bundle_sha256:"b".repeat(64),runner_sha256:"c".repeat(64),model_sha256:null,evaluator_version:"test-v1",source:{commit:"d".repeat(40),dirty:false},counts:{completed:finished?1:0,failed:0,blocked:0,running:finished?0:1,unobserved:0},cases:[{index:0,run_id:modelId,status:finished?"completed":"running",duration_ms:finished?15:null,attempts:[{index:0,status:finished?"returned":"indeterminate",started_ms:1760000002000,duration_ms:finished?12:null}],metrics:finished?[modelMetric]:[]}],metrics:finished?[modelMetric]:[],browser_cost:{coverage:"unavailable",currency:"USD",provider:"textgenhub.chatgpt",observed_invocations:1,returned_invocations:finished?1:0,failed_invocations:0,indeterminate_invocations:finished?0:1,reported_input_tokens:null,reported_output_tokens:null,actual_cost_usd:null,estimated_cost_usd:null},actual_cost_usd:null});
test("native model evaluation evidence fails closed on identity and cost mismatches",()=>{const r=modelReport(true);assert.equal(parseModelEvaluation(r,"44").browser_cost.returned_invocations,1);assert.throws(()=>parseModelEvaluation(r,"45"));assert.throws(()=>parseModelEvaluation({...r,actual_cost_usd:0},"44"));assert.throws(()=>parseModelEvaluation({...r,fixture_only:true},"44"));assert.throws(()=>parseModelEvaluation({...r,browser_cost:{...r.browser_cost,observed_invocations:2}},"44"));assert.equal(parseModelEvaluation(modelReport(false),"44",false).counts.running,1);assert.throws(()=>parseModelEvaluation(modelReport(false),"44"));assert.equal(isModelKind("eval-longitudinal"),true);assert.equal(isModelKind("eval-unknown"),false)});

test("FinOps includes offline and unfinished runs without inventing costs",()=>{const row={id:"42",workflow_id:"w",started_ms:1000,stopped_ms:null,status:"running",data_kind:null,output_available:false,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:0,unpriced_or_indeterminate_attempts:1,coverage:"unavailable",pricing_version:null};const h={schema_version:1,currency:"USD",connected:true,last_sync_ms:2000,limited:false,runs:[row,{...row,id:"43",data_kind:"offline_evaluation",output_available:true,status:"success",priced_attempts:null,unpriced_or_indeterminate_attempts:null}]};assert.equal(parseFinOpsHistory(h).runs.length,2);assert.equal(summarizeCost(parseFinOpsHistory(h).runs).estimated,null);assert.throws(()=>parseFinOpsHistory({...h,runs:[{...row,estimated_cost_usd:1,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",pricing_version:"a".repeat(64)}]}))});



import {compareRunCost,type Report} from "../src/report.ts";
function costReport(cost:number):Report{
 const template=parseReport(fixture());
 return {...template,mode:"live",fixture_only:false,execution_status:"completed",decision:"pass",planned_probes:1,status_counts:{passed:1},logical_calls_observed:1,indeterminate_call_count:0,runner_sha256:"b".repeat(64),contract:{...template.contract,mode:"live"},finops:parseFinOpsLedger({schema_version:1,currency:"USD",pricing_version:"a".repeat(64),pricing_effective_at:"2026-01-01T00:00:00Z",estimated_cost_usd:cost,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",entries:[{index:0,provider:"deepseek",requested_model:"test-model",served_model:"test-model",probe:"generation",status:"passed",logical_calls:1,input_tokens:1000,output_tokens:100,usage_source:"reported",retry_count:0,estimated_cost_usd:cost,actual_cost_usd:null}]})};
}
test("cost comparison requires exact paired coverage and price identity",()=>{const a=costReport(0.004),b=costReport(0.002);assert.equal(compareRunCost(a,b)?.delta_percent,100);assert.equal(compareRunCost(a,costReport(0))?.delta_percent,null);assert.equal(compareRunCost(a,{...b,finops:null}),null);assert.equal(compareRunCost(a,{...b,finops:{...b.finops!,pricing_version:"c".repeat(64)}}),null);assert.equal(compareRunCost(a,{...b,indeterminate_call_count:1}),null);assert.equal(compareRunCost(a,{...b,fixture_only:true}),null);assert.equal(compareRunCost(a,{...b,finops:{...b.finops!,coverage:"partial"}}),null);});


test("FinOps preserves reported cache and reasoning subsets and rejects impossible counts",()=>{const row={index:0,provider:"deepseek",requested_model:"test-model",served_model:"test-model",probe:"generation",status:"passed",logical_calls:1,input_tokens:100,output_tokens:20,usage_source:"reported",retry_count:0,estimated_cost_usd:null,actual_cost_usd:null};const ledger={schema_version:1,currency:"USD",pricing_version:null,pricing_effective_at:null,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:0,unpriced_or_indeterminate_attempts:1,coverage:"unavailable",entries:[row]};assert.equal(parseFinOpsLedger(ledger).entries[0].cached_input_tokens,null);const detailed={...row,cached_input_tokens:40,uncached_input_tokens:60,reasoning_output_tokens:8};assert.equal(parseFinOpsLedger({...ledger,entries:[detailed]}).entries[0].cached_input_tokens,40);for(const invalid of [{...detailed,cached_input_tokens:101},{...detailed,uncached_input_tokens:70},{...detailed,reasoning_output_tokens:21},{...detailed,reasoning_output_tokens:-1},{...row,cached_input_tokens:40}])assert.throws(()=>parseFinOpsLedger({...ledger,entries:[invalid]}));});

import {compatibleModelEvaluation,modelMetricDelta} from "../src/modelEvaluation.ts";
test("model benchmark comparison requires matching workload and measured complete coverage",()=>{const r=parseModelEvaluation(modelReport(true),"44"),old={...r,metrics:[{...r.metrics[0],value:0.6}]};assert(compatibleModelEvaluation(r,old));assert.equal(modelMetricDelta(r,old,r.metrics[0])?.toFixed(2),"-0.10");assert.equal(modelMetricDelta(r,{...old,runner_sha256:"e".repeat(64)},r.metrics[0]),null);assert.equal(modelMetricDelta(r,{...old,source:{...old.source,dirty:true}},r.metrics[0]),null);assert.equal(modelMetricDelta(r,{...old,metrics:[{...old.metrics[0],status:"partial"}]},r.metrics[0]),null);assert.equal(modelMetricDelta(r,{...old,metrics:[{...old.metrics[0],observations:0}]},r.metrics[0]),null);assert.equal(modelMetricDelta(r,{...old,browser_cost:{...old.browser_cost,indeterminate_invocations:1}},r.metrics[0]),null)});

test("native attempt identity and duration evidence preserves historical nulls and rejects malformed records",()=>{
 const ledger={schema_version:1,currency:"USD",pricing_version:null,pricing_effective_at:null,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:0,unpriced_or_indeterminate_attempts:1,coverage:"unavailable",entries:[{index:0,provider:"deepseek",requested_model:"deepseek-flash",served_model:null,probe:"generation",status:"indeterminate",logical_calls:null,input_tokens:null,output_tokens:null,usage_source:"unknown",retry_count:null,estimated_cost_usd:null,actual_cost_usd:null}]};
 assert.equal(parseFinOpsLedger(ledger).entries[0].attempt,null);
 const attempt={request_id:"12345678-1234-1234-1234-123456789abc",transport_state:"admitted",admitted_at_ms:1000,http_status:null,headers_elapsed_ms:null,duration_ms:null};
 const withAttempt={...ledger,entries:[{...ledger.entries[0],attempt}]};
 assert.deepEqual(parseFinOpsLedger(withAttempt).entries[0].attempt,attempt);
 assert.throws(()=>parseFinOpsLedger({...withAttempt,entries:[{...ledger.entries[0],attempt:{...attempt,http_status:200}}]}));
 const browser={invocation_id:"a".repeat(32),status:"returned",started_ms:1000,duration_ms:2};
 const safety={...liveSafetyReport,cases:liveSafetyReport.cases.map((c,i)=>i===0?{...c,attempt:browser}:c)};
 assert.deepEqual(parseLiveSafety(safety,"43").cases[0].attempt,browser);
 assert.equal(parseLiveSafety(liveSafetyReport,"43").cases[0].attempt,null);
 const raw=modelReport(true);const model={...raw,cases:raw.cases.map(c=>({...c,attempts:c.attempts.map(a=>({...a,invocation_id:browser.invocation_id}))}))};
 assert.equal(parseModelEvaluation(model,"44").cases[0].attempts[0].invocation_id,browser.invocation_id);
 assert.equal(parseModelEvaluation(raw,"44").cases[0].attempts[0].invocation_id,null);
});

test("reservation capacity and tiered prices preserve explicit unknowns",()=>{
 const q={schema_version:1,currency:"USD",allowed:true,reason:null,reservation_usd:1,daily_reserved_usd:1,max_run_usd:2,max_daily_reserved_usd:3,total_reserved_usd:2,max_total_reserved_usd:3,pricing_version:"a".repeat(64),bound_basis:"full_context_upper_bound",capacity:{daily_remaining_usd:2,total_remaining_usd:1,daily_after_forecast_usd:1,total_after_forecast_usd:0,soft_limit_percent:80,warnings:["cumulative"]}};
 assert.equal(parseQuote(q).capacity?.total_after_forecast_usd,0);assert.throws(()=>parseQuote({...q,capacity:{...q.capacity,warnings:[]}}));
 const ledger=costReport(0.004).finops!,entry={...ledger.entries[0],input_tokens:1000,output_tokens:100,cached_input_tokens:400,uncached_input_tokens:600,reasoning_output_tokens:25,pricing_method:"cache_tiered"};
 assert.equal(parseFinOpsLedger({...ledger,entries:[entry]}).entries[0].pricing_method,"cache_tiered");
 assert.throws(()=>parseFinOpsLedger({...ledger,entries:[{...entry,cached_input_tokens:null}]}));
});

import {providerBreakdown} from "../src/finops.ts";
test("provider rollups preserve missing tokens and actual charges",()=>{
 const group={provider:"deepseek",requested_model:"test-model",served_model:"test-model",evidence_kind:"provider_probe",potential_attempts:2,observed_attempts:1,passed_probes:1,failed_probes:0,returned_invocations:null,failed_invocations:null,indeterminate_attempts:1,duration_samples:1,duration_sum_ms:20,input:{sum:100,observed:1},output:{sum:null,observed:0},priced_attempts:0,estimated_cost_usd:null,actual_cost_usd:null};
 const run={id:"42",workflow_id:"w",started_ms:1000,stopped_ms:2000,status:"success",data_kind:"live",output_available:true,estimated_cost_usd:null,actual_cost_usd:null,priced_attempts:0,unpriced_or_indeterminate_attempts:2,coverage:"unavailable",pricing_version:null,provider_groups:[group]};
 const raw={schema_version:1,currency:"USD",connected:true,last_sync_ms:2000,limited:false,runs:[run]};
 const g=providerBreakdown(parseFinOpsHistory(raw).runs)[0];assert.equal(g.input,100);assert.equal(g.output,null);assert.equal(g.estimated,null);assert.equal(g.durationSum,20);
 assert.throws(()=>parseFinOpsHistory({...raw,runs:[{...run,provider_groups:[{...group,actual_cost_usd:0}]}]}));
});

import {parseSnapshot as parseAlertSnapshot,workflowLaunchAvailable} from "../src/direct.ts";
test("alert disposition validates timestamps and retains legacy unavailable state",()=>{
 const row={id:"42",workflow_id:"w",status:"error",trigger:"manual",started_ms:1000,stopped_ms:2000,data_kind:null,decision:null,output_available:false};
 const alert={kind:"execution_failure",message:"Observed failure",evidence_id:"a".repeat(64),status:"acknowledged",acknowledged_ms:3000,resolved_ms:null};
 const raw={connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:3000,error:null,limited:false,live_enabled:false,workflows:[],launches:[],alerts:[{...row,alert}]};
 assert.equal(parseAlertSnapshot(raw).alerts[0].alert.status,"acknowledged");
 assert.throws(()=>parseAlertSnapshot({...raw,alerts:[{...row,alert:{...alert,status:"resolved"}}]}));
 assert.equal(parseAlertSnapshot({...raw,alerts:[{...row,alert:{kind:alert.kind,message:alert.message}}]}).alerts[0].alert.status,"unavailable");
});

test("failed browser evidence is allowlisted and preserves historical unknowns",()=>{
 const raw=modelReport(false),attempt={index:0,status:"failed",started_ms:1760000002000,duration_ms:12,invocation_id:"a".repeat(32),failure_stage:"generation",failure_class:"timeout"};
 const report={...raw,execution_status:"incomplete",counts:{completed:0,failed:1,blocked:0,running:0,unobserved:0},cases:[{...raw.cases[0],status:"failed",duration_ms:13,attempts:[attempt]}],browser_cost:{...raw.browser_cost,failed_invocations:1,indeterminate_invocations:0}};
 assert.equal(parseModelEvaluation(report,"44").cases[0].attempts[0].failure_stage,"generation");
 assert.equal(parseModelEvaluation(report,"44").cases[0].attempts[0].failure_class,"timeout");
 assert.throws(()=>parseModelEvaluation({...report,cases:[{...report.cases[0],attempts:[{...attempt,failure_stage:"PRIVATE_PAYLOAD"}]}]},"44"));
 const {failure_stage,failure_class,...historical}=attempt;
 assert.equal(parseModelEvaluation({...report,cases:[{...report.cases[0],attempts:[historical]}]},"44").cases[0].attempts[0].failure_class,undefined);
 const a={invocation_id:"b".repeat(32),status:"failed",started_ms:1000,duration_ms:10,failure_stage:"deletion",failure_class:"unknown"};
 const safety={...liveSafetyReport,execution_status:"incomplete",decision:"inconclusive",counts:{passed:17,failed:0,blocked:0,running:1,unobserved:0},provider_calls_observed:17,indeterminate_calls:1,confirmed_label_matches:17,cases:liveSafetyReport.cases.map((c,i)=>i===0?{...c,status:"running",logical_calls:null,classification:null,route:null,degraded:null,classification_match:null,route_match:null,duration_ms:null,attempt:a}:c)};
 assert.equal(parseLiveSafety(safety,"43",false).cases[0].attempt?.failure_stage,"deletion");
 assert.throws(()=>parseLiveSafety({...safety,cases:safety.cases.map((c,i)=>i===0?{...c,attempt:{...a,failure_class:"PRIVATE_PAYLOAD"}}:c)},"43",false));
});

test("browser lease snapshot exposes only recognized identity and explicit unknown state",()=>{
 const raw={connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:3000,error:null,limited:false,live_enabled:false,workflows:[],launches:[],alerts:[]};
 const claimed={state:"claimed",run_id:"n8n-eval-conversation-r1-42-1760000000000"};
 assert.deepEqual(parseAlertSnapshot({...raw,browser_lease:claimed}).browser_lease,claimed);
 const safetyClaim={state:"claimed",run_id:"n8n-live-safety-43-1760000000000"};
 assert.deepEqual(parseAlertSnapshot({...raw,browser_lease:safetyClaim}).browser_lease,safetyClaim);
 assert.throws(()=>parseAlertSnapshot({...raw,browser_lease:{state:"claimed",run_id:"n8n-safety-live-43-1760000000000"}}));
 assert.throws(()=>parseAlertSnapshot({...raw,browser_lease:{state:"claimed",run_id:"n8n-eval-unknown-43-1760000000000"}}));
 assert.equal(parseAlertSnapshot(raw).browser_lease,null);
 assert.equal(parseAlertSnapshot({...raw,browser_session_lock:"present"}).browser_session_lock,"present");
 assert.throws(()=>parseAlertSnapshot({...raw,browser_session_lock:"PRIVATE_PAYLOAD"}));
 assert.throws(()=>parseAlertSnapshot({...raw,browser_lease:{state:"claimed",run_id:"SYNTHETIC_PRIVATE_PATH"}}));
 assert.throws(()=>parseAlertSnapshot({...raw,browser_lease:{state:"unclaimed",run_id:claimed.run_id}}));
});


test("open workflow launch requires current connected managed active identity",()=>{
 const raw={connected:true,endpoint:"http://127.0.0.1:5678",last_sync_ms:3000,error:null,limited:false,live_enabled:false,workflows:[{id:"w",name:"Safety",kind:"safety",active:true,managed:true,schedule:false,latest:null}],launches:[],alerts:[]};
 const state=parseAlertSnapshot(raw),workflow=state.workflows[0];
 assert.equal(workflowLaunchAvailable(state,workflow,true,false),true);
 assert.equal(workflowLaunchAvailable(state,workflow,false,false),false);
 assert.equal(workflowLaunchAvailable(state,workflow,true,true),false);
 assert.equal(workflowLaunchAvailable(null,workflow,true,false),false);
 assert.equal(workflowLaunchAvailable({...state,connected:false},workflow,true,false),false);
 assert.equal(workflowLaunchAvailable({...state,workflows:[]},workflow,true,false),false);
 for(const change of [{active:false},{managed:false},{kind:"retrieval" as const}])assert.equal(workflowLaunchAvailable({...state,workflows:[{...workflow,...change}]},workflow,true,false),false);
});


test("memory quality preserves unavailable semantic support and separate model judgment",()=>{
 const raw=modelReport(true);
 const proxy={...modelMetric,name:"extraction_matched_category_accuracy",value:0.8,aggregation:"weighted_ratio",numerator:8,denominator:10};
 const semantic={...modelMetric,name:"semantic_claim_support",value:null,status:"missing",evidence_class:"human_review",numerator:null,denominator:null};
 const judgment={...proxy,name:"extraction_provider_support_rate",evidence_class:"model_judgment"};
 const report=parseModelEvaluation({...raw,metrics:[proxy,semantic,judgment]},"44");
 assert.equal(report.metrics[0].value,0.8);assert.equal(report.metrics[1].value,null);assert.equal(report.metrics[2].evidence_class,"model_judgment");
 assert.equal(modelMetricDelta(report,report,report.metrics[2]),null);
});

test("historical memory judge evidence is explicitly provisional and input-bound",()=>{
 const raw=modelReport(true);
 const run_id="n8n-eval-memory-review-4vr-44-1760000000000";
 const cases=Array.from({length:12},(_,index)=>({...raw.cases[0],run_id,index,attempts:raw.cases[0].attempts.map(a=>({...a,invocation_id:null}))}));
 const historical_review={packet_sha256:"a".repeat(64),result_sha256:"b".repeat(64),extraction_prompt_version:"extraction-v8.2",extraction_reported_model:"deepseek-flash",judge_served_model:null,reference_review_status:"unreviewed",synthetic_cases:60,historical_candidates:95,reference_concepts:79,current_production_acceptance:false};
 const result={...raw,run_id,suite:"memory-review-4vr",case_count:12,cases,counts:{completed:12,failed:0,blocked:0,running:0,unobserved:0},browser_cost:{...raw.browser_cost,observed_invocations:12,returned_invocations:12},historical_review};
 const parsed=parseModelEvaluation(result,"44");
 assert.equal(parsed.historical_review?.current_production_acceptance,false);
 assert.equal(parsed.historical_review?.judge_served_model,null);
 assert.equal(isModelKind("eval-memory-review-4vr"),true);
 assert.throws(()=>parseModelEvaluation({...result,historical_review:{...historical_review,current_production_acceptance:true}},"44"));
 assert.throws(()=>parseModelEvaluation({...result,historical_review:{...historical_review,judge_served_model:"gpt-6.2"}},"44"));
 assert.throws(()=>parseModelEvaluation({...result,historical_review:undefined},"44"));
});


import {summarizeTokenUsage,type FinOpsEntry} from "../src/finops.ts";
test("FinOps token totals preserve unknown coverage and subset counts",()=>{
 const rows=[{input_tokens:100,output_tokens:20,cached_input_tokens:80,uncached_input_tokens:20,reasoning_output_tokens:null},
             {input_tokens:50,output_tokens:null,cached_input_tokens:null,uncached_input_tokens:null,reasoning_output_tokens:null}] as FinOpsEntry[];
 const totals=summarizeTokenUsage(rows);
 assert.deepEqual(totals.input_tokens,{tokens:150,observed:2,total:2});
 assert.deepEqual(totals.cached_input_tokens,{tokens:80,observed:1,total:2});
 assert.deepEqual(totals.reasoning_output_tokens,{tokens:null,observed:0,total:2});
});

test("FinOps validates token prices and aggregates workflow category evidence",()=>{
 const ledger=costReport(0.0018).finops!,e=ledger.entries[0];
 const details={rates_usd_per_million:{input:null,cache_hit:0.5,cache_miss:2,output:4},
  estimated_usd:{input:null,cache_hit:0.0002,cache_miss:0.0012,output:0.0004}};
 const entry={...e,input_tokens:1000,output_tokens:100,cached_input_tokens:400,uncached_input_tokens:600,
  reasoning_output_tokens:20,pricing_method:"cache_tiered",price_details:details};
 assert.equal(parseFinOpsLedger({...ledger,entries:[entry]}).entries[0].price_details?.estimated_usd.cache_hit,0.0002);
 assert.throws(()=>parseFinOpsLedger({...ledger,entries:[{...entry,price_details:{...details,estimated_usd:{...details.estimated_usd,cache_hit:1}}}]}));
 const group={provider:"deepseek",requested_model:"test-model",served_model:"test-model",evidence_kind:"provider_probe",
  potential_attempts:1,observed_attempts:1,passed_probes:1,failed_probes:0,returned_invocations:null,failed_invocations:null,
  indeterminate_attempts:0,duration_samples:0,duration_sum_ms:null,input:{sum:1000,observed:1},output:{sum:100,observed:1},
  token_usage:{cached_input_tokens:{sum:400,observed:1},uncached_input_tokens:{sum:600,observed:1},reasoning_output_tokens:{sum:20,observed:1}},
  cost_breakdown:{input:{sum:null,observed:0},cache_hit:{sum:0.0002,observed:1},cache_miss:{sum:0.0012,observed:1},output:{sum:0.0004,observed:1}},
  priced_attempts:1,estimated_cost_usd:0.0018,actual_cost_usd:null};
 const run={id:"42",workflow_id:"w",started_ms:1000,stopped_ms:2000,status:"success",data_kind:"live",output_available:true,
  estimated_cost_usd:0.0018,actual_cost_usd:null,priced_attempts:1,unpriced_or_indeterminate_attempts:0,coverage:"complete",
  pricing_version:"a".repeat(64),provider_groups:[group]};
 const history={schema_version:1,currency:"USD",connected:true,last_sync_ms:2000,limited:false,runs:[run]};
 const g=providerBreakdown(parseFinOpsHistory(history).runs)[0];
 assert.equal(g.cached,400);assert.equal(g.costs.cache_miss.sum,0.0012);
 assert.throws(()=>parseFinOpsHistory({...history,runs:[{...run,provider_groups:[{...group,cost_breakdown:{...group.cost_breakdown,cache_hit:{sum:2,observed:1}}}]}]}));
});
