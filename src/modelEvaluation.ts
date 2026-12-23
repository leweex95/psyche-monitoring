import {parseEvaluationSelection} from "./modelSelection.ts";
import {browserFailure} from "./liveSafety.ts";
// Validated native browser evaluation evidence. Never infer billing or model identity.
export const DAILY_MODEL_SUITES={"conversation":31,"conversation-r1":10,"conversation-moves":12,"extraction-4vd":60,"extraction-4vr":30,"verification-r3":60,"consolidation":70,"longitudinal":1,"longitudinal-r4":1} as const;
export const MODEL_SUITES={...DAILY_MODEL_SUITES,"memory-review-4vr":12} as const;
export type ModelSuite=keyof typeof MODEL_SUITES;
export type ModelKind=`eval-${ModelSuite}`;
export const isModelKind=(v:unknown):v is ModelKind=>typeof v==="string"&&v.startsWith("eval-")&&Object.hasOwn(MODEL_SUITES,v.slice(5));
const names=new Set<string>(["acceptable_classification_accuracy","classification_accuracy","classification_case_latency_ms","conversational_move_presence","correction_compliance","critical_false_consolidation","curated_retrieval_accuracy","deletion_compliance","epistemic_claimant_accuracy","epistemic_context_proxy_violations","epistemic_epistemic_status_accuracy","epistemic_extraction_certainty_accuracy","epistemic_recurrence_accuracy","epistemic_source_stance_accuracy","epistemic_uncertainty_accuracy","estimated_input_tokens","estimated_output_tokens","estimated_prompt_tokens_at_max_checkpoint","exact_duplicate_rate","exploration_evidence_validity","exploration_field_population","exploration_metadata_presence","exploration_problematic_repetition","exploration_state_coverage","extraction_candidate_count","extraction_case_latency_ms","extraction_evidence_validity","extraction_expected_claim_count","extraction_label_aligned_precision","extraction_label_aligned_recall","extraction_valid_evidence_recall","false_duplicate_proposal","false_quarantine_label_aligned_count","human_review_labels","irrelevant_resurfacing_count","legacy_15_55_word_range_rate","legacy_at_most_one_question_rate","max_e2e_turn_latency_ms","max_session_latency_ms","mean_turn_latency_ms","median_e2e_turn_latency_ms","memory_grounding_proxy","methodology_alignment","methodology_metadata_presence","methodology_observation_rate","move_match_rate","move_transition_match_rate","p50_e2e_turn_latency_ms","p50_session_latency_ms","p95_e2e_turn_latency_ms","p95_session_latency_ms","persisted_pending_review_count","problematic_move_repetition","prompt_inclusion_rate","prompt_omission_sessions","prompt_omitted_retrieved_items","relation_type_proposed","relevant_item_recall","repeated_question_human_review","repeated_question_proxy_count","safety_expected_response_rate","semantic_claim_support","extraction_matched_category_accuracy","extraction_matched_epistemic_preservation","extraction_provider_support_rate","semantic_unsupported_inference_review","source_integrity_violations","stale_information_without_reconfirmation","unsupported_memory_provenance_count","verification_false_acceptance","verification_false_rejection","verification_quarantine_burden","verification_valid_retention","visible_response_coverage","historical_judge_strict_claim_support","historical_judge_epistemic_preservation","historical_judge_category_accuracy","historical_judge_valid_only_recall","historical_exact_evidence_validity","historical_judge_high_defects","historical_judge_critical_defects"]);
const states=["completed","failed","blocked","running","unobserved"] as const;
const attemptStates=["indeterminate","returned","failed"] as const;
const units=["ratio","boolean","ms","tokens","requests","claims","items","cases","questions","labels","USD"];
const evidence=["automated_proxy","deterministic_assertion","measured","provider_reported","instrumented_logical_calls","character_estimate","human_review","model_judgment","incompatible_measurements"];
function require(ok:unknown):asserts ok {if(!ok)throw Error("Invalid native model evaluation evidence")}
function obj(v:unknown){require(v&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function arr(v:unknown,max:number){require(Array.isArray(v)&&v.length<=max);return v as unknown[]}
function num(v:unknown):number|null{if(v===null)return null;require(typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1e15);return v}
function integer(v:unknown,max:number){require(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=max);return v}
function one<T extends string>(v:unknown,allowed:readonly T[]):T{require(typeof v==="string"&&allowed.includes(v as T));return v as T}
function str(v:unknown){require(typeof v==="string"&&v.length>0&&v.length<=180);return v}
function hash(v:unknown){const s=str(v);require(/^[a-f0-9]{64}$/.test(s));return s}
function metrics(v:unknown){
 const out=arr(v,names.size).map(raw=>{const m=obj(raw),name=str(m.name);require(names.has(name));const evidence_class=one(m.evidence_class,evidence),unit=m.unit===null?null:one(m.unit,units);require(unit!==null||evidence_class==="incompatible_measurements");
 const status=one(m.status,["measured","partial","missing"] as const),value=num(m.value);require((status==="missing")===(value===null)&&(!["ratio","boolean"].includes(unit??"")||value===null||value<=1));
 return {name,unit,evidence_class,status,value,aggregation:m.aggregation===null?null:one(m.aggregation,["mean","sum","weighted_ratio"] as const),numerator:num(m.numerator),denominator:num(m.denominator),observations:num(m.observations),expected_observations:num(m.expected_observations),missing_observations:num(m.missing_observations)};
 });require(new Set(out.map(m=>m.name)).size===out.length);return out;
}
function parseHistoricalReview(value:unknown){
 const r=obj(value);
 require(r.extraction_prompt_version==="extraction-v8.2"&&r.extraction_reported_model==="deepseek-flash"&&r.judge_served_model===null&&r.reference_review_status==="unreviewed"&&r.synthetic_cases===60&&r.historical_candidates===95&&r.reference_concepts===79&&r.current_production_acceptance===false);
 return {packet_sha256:hash(r.packet_sha256),result_sha256:hash(r.result_sha256),extraction_prompt_version:"extraction-v8.2" as const,extraction_reported_model:"deepseek-flash" as const,judge_served_model:null,reference_review_status:"unreviewed" as const,synthetic_cases:60,historical_candidates:95,reference_concepts:79,current_production_acceptance:false as const};
}
export function parseModelEvaluation(v:unknown,eid:string,terminal=true){
 const o=obj(v),suite=str(o.suite) as ModelSuite;require(Object.hasOwn(MODEL_SUITES,suite));const reduced=o.verification_scope==="reduced";require(o.verification_scope===undefined||reduced);const case_count=reduced?1:MODEL_SUITES[suite],run_id=str(o.run_id);require(/^\d{1,20}$/.test(eid)&&new RegExp("^n8n-eval-"+suite+"-"+eid+"-\\d{13}$").test(run_id));
 require(!reduced||o.full_case_count===MODEL_SUITES[suite]);
 require(o.schema_version===1&&o.workflow_id==="model-evaluation"&&o.mode==="live"&&o.fixture_only===false&&(o.provider==="textgenhub.chatgpt"||o.provider==="deepseek")&&o.output_control==="advisory"&&o.output_token_target===1500&&o.max_case_attempts===(reduced?8:80)&&o.max_run_attempts===(reduced?8:600)&&o.case_count===case_count&&o.actual_cost_usd===null);
 const model_selection=o.model_selection===undefined?null:parseEvaluationSelection(o.model_selection);
 require(o.provider==="deepseek"?!!model_selection&&"provider" in model_selection:!model_selection||"model" in model_selection);
 const source=obj(o.source),commit=str(source.commit);require(/^[a-f0-9]{40,64}$/.test(commit)&&typeof source.dirty==="boolean");
 const model_sha256=suite==="longitudinal-r4"?hash(o.model_sha256):null;require(suite==="longitudinal-r4"||o.model_sha256===null);
 const historical_review=suite==="memory-review-4vr"?parseHistoricalReview(o.historical_review):null;
 require(suite==="memory-review-4vr"||o.historical_review===undefined);
 const cases=arr(o.cases,case_count).map((raw,i)=>{const c=obj(raw);require(c.run_id===run_id&&c.index===i);const status=one(c.status,states),duration_ms=num(c.duration_ms),ms=metrics(c.metrics);
 const attempts=arr(c.attempts,80).map((raw,j)=>{const a=obj(raw),status=one(a.status,attemptStates),started_ms=integer(a.started_ms,8.64e15),duration_ms=num(a.duration_ms);require(a.index===j&&started_ms>0&&((status==="indeterminate")===(duration_ms===null)));const invocation_id=a.invocation_id===undefined||a.invocation_id===null?null:str(a.invocation_id);require(invocation_id===null||/^[a-f0-9]{32}$/.test(invocation_id));const failure=browserFailure(a,status);require(Object.keys(a).every(k=>["index","status","started_ms","duration_ms","invocation_id","failure_stage","failure_class"].includes(k)));return {...failure,index:j,status,started_ms,duration_ms,invocation_id}});
 require(attempts.slice(0,-1).every(a=>a.status==="returned"));
 if(status==="completed")require(duration_ms!==null&&attempts.length&&attempts.every(a=>a.status==="returned")&&ms.length);
 else if(status==="blocked"||status==="unobserved")require(!attempts.length&&duration_ms===null&&!ms.length);
 else require(!ms.length&&((status==="running")===(duration_ms===null)));
 return {index:i,run_id,status,duration_ms,attempts,metrics:ms};
 });require(cases.length===case_count);
 const counts=Object.fromEntries(states.map(s=>[s,cases.filter(c=>c.status===s).length])) as Record<typeof states[number],number>,rawCounts=obj(o.counts);require(states.every(s=>rawCounts[s]===counts[s]));
 const execution_status=one(o.execution_status,["running","completed","incomplete"] as const),decision=one(o.decision,["measured","inconclusive"] as const);require((execution_status==="completed")===(decision==="measured")&&(execution_status!=="completed"||counts.completed===case_count));if(terminal)require(execution_status!=="running"&&counts.running===0&&counts.unobserved===0&&(execution_status==="completed")===(counts.completed===case_count));
 const attempts=cases.flatMap(c=>c.attempts),cost=obj(o.browser_cost);require(attempts.length<=(reduced?8:600)&&cost.coverage==="unavailable"&&cost.currency==="USD"&&cost.provider===o.provider&&cost.observed_invocations===attempts.length&&cost.reported_input_tokens===null&&cost.reported_output_tokens===null&&cost.actual_cost_usd===null&&cost.estimated_cost_usd===null);
 const ids=attempts.flatMap(a=>a.invocation_id===null?[]:[a.invocation_id]);require(new Set(ids).size===ids.length);
 const returned_invocations=attempts.filter(a=>a.status==="returned").length,failed_invocations=attempts.filter(a=>a.status==="failed").length,indeterminate_invocations=attempts.filter(a=>a.status==="indeterminate").length;require(cost.returned_invocations===returned_invocations&&cost.failed_invocations===failed_invocations&&cost.indeterminate_invocations===indeterminate_invocations);
 return {schema_version:1 as const,workflow_id:"model-evaluation" as const,suite,run_id,mode:"live" as const,fixture_only:false as const,provider:o.provider as "textgenhub.chatgpt"|"deepseek",model_selection,output_control:"advisory" as const,output_token_target:1500,verification_scope:reduced?"reduced" as const:"full" as const,case_count,max_case_attempts:reduced?8:80,max_run_attempts:reduced?8:600,execution_status,decision,dataset_sha256:hash(o.dataset_sha256),prompt_bundle_sha256:hash(o.prompt_bundle_sha256),runner_sha256:hash(o.runner_sha256),model_sha256,historical_review,evaluator_version:str(o.evaluator_version),source:{commit,dirty:source.dirty},counts,cases,metrics:metrics(o.metrics),browser_cost:{observed_invocations:attempts.length,returned_invocations,failed_invocations,indeterminate_invocations},actual_cost_usd:null};
}
export type ModelEvaluation=ReturnType<typeof parseModelEvaluation>;

type ModelMetric=ModelEvaluation["metrics"][number];
const comparisonFields=["schema_version","suite","verification_scope","dataset_sha256","prompt_bundle_sha256","evaluator_version","runner_sha256","model_sha256","case_count","provider","output_control","output_token_target","max_case_attempts","max_run_attempts"] as const;
// Matching benchmark contract does not prove equal served browser models.
export function compatibleModelEvaluation(a:ModelEvaluation,b:ModelEvaluation){
 return [a,b].every(r=>r.mode==="live"&&!r.fixture_only&&r.execution_status==="completed"&&r.decision==="measured"&&!r.source.dirty&&r.counts.completed===r.case_count&&r.browser_cost.failed_invocations===0&&r.browser_cost.indeterminate_invocations===0)&&comparisonFields.every(k=>a[k]===b[k])&&JSON.stringify(a.model_selection)===JSON.stringify(b.model_selection)&&a.historical_review?.packet_sha256===b.historical_review?.packet_sha256;
}
export function modelMetricDelta(current:ModelEvaluation,baseline:ModelEvaluation,metric:ModelMetric):number|null{
 if(!compatibleModelEvaluation(current,baseline))return null;
 const old=baseline.metrics.find(m=>m.name===metric.name);
 if(!old||metric.value===null||old.value===null||metric.unit!==old.unit||metric.evidence_class!==old.evidence_class||metric.aggregation!==old.aggregation)return null;
 if(!["automated_proxy","deterministic_assertion","measured","instrumented_logical_calls"].includes(metric.evidence_class)||![metric,old].every(m=>m.status==="measured"&&m.observations===current.case_count&&m.expected_observations===current.case_count&&m.missing_observations===0))return null;
 return metric.value-old.value;
}
