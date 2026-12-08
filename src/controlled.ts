// Private controlled-evaluation evidence. No raw manifests, content or paths.
export type ControlledState="running"|"completed"|"partial"|"interrupted"|"budget_exceeded"|"failed"|"timed_out";
export type CaseState="completed"|"failed"|"cancelled"|"started"|"unobserved";
export interface ControlledMetric {name:string;value:number|null;unit:string|null;evidence_class:string;status:"measured"|"partial"|"missing";aggregation:string|null;observations:number|null;expected_observations:number|null}
export interface ControlledCase {index:number;status:CaseState;duration_ms:number|null;metrics:ControlledMetric[]}
export interface ControlledRun {id:string;suite:string;started_ms:number;finished_ms:number|null;state:ControlledState;output_available:boolean;data_kind:"controlled_evaluation"}
export interface ControlledReport {schema_version:1;suite:string;data_kind:"controlled_evaluation";run_status:ControlledState;compatibility_key:string;dataset_sha256:string;evaluator_version:string;case_count:number;counts:Record<CaseState,number>;cases:ControlledCase[];metrics:ControlledMetric[];budget:Record<string,number|null>;estimate:Record<string,number|null>}
export interface ControlledHistory {schema_version:1;history_limit:number;runs:ControlledRun[]}
const runStates=["running","completed","partial","interrupted","budget_exceeded","failed","timed_out"];
const caseStates=["completed","failed","cancelled","started","unobserved"] as const;
const evidence=["automated_proxy","deterministic_assertion","measured","provider_reported","instrumented_logical_calls","character_estimate","human_review","incompatible_measurements"];
const check=(condition:unknown,message="Invalid controlled evaluation contract")=>{if(!condition)throw Error(message)};
function obj(v:unknown){check(v!==null&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function arr(v:unknown,limit:number){check(Array.isArray(v)&&v.length<=limit);return v as unknown[]}
function ident(v:unknown){check(typeof v==="string"&&/^[A-Za-z0-9_.-]{1,120}$/.test(v));return v as string}
function hash(v:unknown){check(typeof v==="string"&&/^[0-9a-f]{64}$/.test(v));return v as string}
export function controlledId(v:unknown){check(typeof v==="string"&&/^eval-[0-9a-f]{24}$/.test(v));return v as string}
function number(v:unknown):number|null{if(v===null)return null;check(typeof v==="number"&&Number.isFinite(v));return v as number}
function integer(v:unknown,max:number){check(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=max);return v as number}
function time(v:unknown){const n=integer(v,8640000000000000);check(n>0);return n}
function boolean(v:unknown){check(typeof v==="boolean");return v as boolean}
function choice<T extends string>(v:unknown,values:readonly T[]):T{check(typeof v==="string"&&values.includes(v as T));return v as T}
function metrics(v:unknown):ControlledMetric[]{
 const rows=arr(v,300).map(raw=>{const m=obj(raw),status=choice(m.status,["measured","partial","missing"] as const),value=number(m.value);check((status==="missing")===(value===null));return {name:ident(m.name),value,unit:m.unit===null?null:ident(m.unit),evidence_class:choice(m.evidence_class,evidence),status,aggregation:m.aggregation===null?null:choice(m.aggregation,["mean","sum","weighted_ratio"]),observations:number(m.observations),expected_observations:number(m.expected_observations)}});
 check(new Set(rows.map(m=>m.name)).size===rows.length);return rows;
}
function numericFields(v:unknown,keys:string[]){const o=obj(v);return Object.fromEntries(keys.map(k=>[k,number(o[k])]))}
export function parseControlledHistory(raw:unknown):ControlledHistory{
 const o=obj(raw);check(o.schema_version===1);const limit=integer(o.history_limit,100);check(limit>0);
 const runs=arr(o.runs,limit).map(raw=>{const r=obj(raw);check(r.data_kind==="controlled_evaluation");const started=time(r.started_ms),finished=r.finished_ms===null?null:time(r.finished_ms),state=choice(r.state,runStates) as ControlledState;check(state==="running"?finished===null:finished!==null);check(finished===null||finished>=started);return {id:controlledId(r.id),suite:ident(r.suite),started_ms:started,finished_ms:finished,state,output_available:boolean(r.output_available),data_kind:"controlled_evaluation" as const}});
 check(new Set(runs.map(r=>r.id)).size===runs.length);return {schema_version:1,history_limit:limit,runs};
}
export function parseControlledDetail(raw:unknown,expected:string):ControlledReport|null{
 const o=obj(raw);check(o.schema_version===1&&controlledId(o.id)===expected,"Controlled run identity mismatch");
 if(o.report===null)return null;
 const r=obj(o.report);check(r.schema_version===1&&r.data_kind==="controlled_evaluation");const caseCount=integer(r.case_count,100);check(caseCount>0);
 const cases=arr(r.cases,caseCount).map((raw,i)=>{const c=obj(raw);check(c.index===i+1);return {index:i+1,status:choice(c.status,caseStates),duration_ms:number(c.duration_ms),metrics:metrics(c.metrics)}});
 check(cases.length===caseCount);const count=obj(r.counts);const counts=Object.fromEntries(caseStates.map(s=>[s,integer(count[s],caseCount)])) as Record<CaseState,number>;
 check(caseStates.every(s=>counts[s]===cases.filter(c=>c.status===s).length));
 const state=choice(r.run_status,["completed","partial","interrupted","budget_exceeded"] as const);check(state!=="completed"||counts.completed===caseCount);
 return {schema_version:1,suite:ident(r.suite),data_kind:"controlled_evaluation",run_status:state,compatibility_key:hash(r.compatibility_key),dataset_sha256:hash(r.dataset_sha256),evaluator_version:ident(r.evaluator_version),case_count:caseCount,counts,cases,metrics:metrics(r.metrics),budget:numericFields(r.budget,["max_cases","max_requests","max_estimated_tokens","max_cost_usd"]),estimate:numericFields(r.estimate,["cases","logical_requests","estimated_total_tokens","estimated_cost_usd"])};
}
export function controlledDelta(current:ControlledReport,baseline:ControlledReport,metric:ControlledMetric):number|null{
 if(current.suite!==baseline.suite||current.compatibility_key!==baseline.compatibility_key||current.dataset_sha256!==baseline.dataset_sha256||current.case_count!==baseline.case_count||current.run_status!=="completed"||baseline.run_status!=="completed")return null;
 const prior=baseline.metrics.find(m=>m.name===metric.name);
 if(!prior||prior.status!=="measured"||metric.status!=="measured"||prior.value===null||metric.value===null||prior.unit!==metric.unit||prior.evidence_class!==metric.evidence_class||prior.aggregation!==metric.aggregation)return null;
 return metric.value-prior.value;
}
