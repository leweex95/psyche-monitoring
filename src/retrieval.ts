// Real local retrieval benchmark projection. No source text or embeddings.
const metricKinds={
 retrieval_recall_at_1:["ratio","automated_proxy"],
 retrieval_recall_at_5:["ratio","automated_proxy"],
 retrieval_precision_at_5:["ratio","automated_proxy"],
 retrieval_mrr:["ratio","automated_proxy"],
 retrieval_ndcg_at_5:["ratio","automated_proxy"],
 retrieval_distractor_surfaced:["items","automated_proxy"],
 retrieval_query_latency_ms:["ms","measured"],
 retrieval_local_embedding_dimension:["dimensions","deterministic_assertion"],
 retrieval_provider_request_count:["requests","instrumented_logical_calls"],
 retrieval_semantic_review:["cases","human_review"],
} as const;
type MetricName=keyof typeof metricKinds;
export type RetrievalCaseState="completed"|"failed"|"cancelled"|"started"|"unobserved";
export interface RetrievalMetric {name:MetricName;value:number|null;unit:string;evidence_class:string;status:"measured"|"partial"|"missing";aggregation:"mean"|"sum"|"weighted_ratio"}
export interface RetrievalCase {index:number;status:RetrievalCaseState;duration_ms:number|null;metrics:RetrievalMetric[]}
export interface RetrievalReport {schema_version:1;workflow_id:"retrieval-local";run_id:string;mode:"offline_evaluation";verification_scope:"reduced"|"full";execution_status:"running"|"completed"|"partial"|"interrupted"|"budget_exceeded";decision:"measured"|"inconclusive";compatibility_key:string|null;dataset_sha256:string;model:string;model_sha256:string;evaluator_version:string;case_count:3|30;counts:Record<RetrievalCaseState,number>;cases:RetrievalCase[];metrics:RetrievalMetric[];provider_calls:0;actual_cost_usd:null}
const states=["completed","failed","cancelled","started","unobserved"] as const;
function require(v:unknown){if(!v)throw Error("Invalid retrieval evidence")}
function obj(v:unknown){require(v&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function arr(v:unknown,max:number){require(Array.isArray(v)&&v.length<=max);return v as unknown[]}
function str(v:unknown,pattern:RegExp){require(typeof v==="string"&&pattern.test(v));return v as string}
function choice<T extends string>(v:unknown,values:readonly T[]):T{require(typeof v==="string"&&values.includes(v as T));return v as T}
function number(v:unknown){if(v===null)return null;require(typeof v==="number"&&Number.isFinite(v)&&v>=0);return v as number}
const hash=/^[a-f0-9]{64}$/;
function metrics(v:unknown):RetrievalMetric[]{
 const rows=arr(v,10).map(raw=>{const m=obj(raw),name=choice(m.name,Object.keys(metricKinds) as MetricName[]),kind=metricKinds[name],value=number(m.value),status=choice(m.status,["measured","partial","missing"] as const);
 require(m.unit===kind[0]&&m.evidence_class===kind[1]&&(status==="missing")===(value===null));require(kind[0]!=="ratio"||value===null||value<=1);
 require(name!=="retrieval_provider_request_count"||value===0);require(name!=="retrieval_semantic_review"||value===null);
 return {name,value,unit:kind[0],evidence_class:kind[1],status,aggregation:choice(m.aggregation,["mean","sum","weighted_ratio"] as const)}});
 require(new Set(rows.map(m=>m.name)).size===rows.length);return rows;
}
export function parseRetrieval(v:unknown,executionId:string,terminal=true):RetrievalReport{
 const r=obj(v),reduced=r.verification_scope==="reduced",caseCount=reduced?3:30;require((r.verification_scope===undefined||reduced)&&(!reduced||r.full_case_count===30));require(r.schema_version===1&&r.workflow_id==="retrieval-local"&&r.mode==="offline_evaluation"&&r.provider_calls===0&&r.actual_cost_usd===null&&r.case_count===caseCount);
 require(/^\d{1,20}$/.test(executionId));const runId=str(r.run_id,new RegExp("^n8n-retrieval-"+executionId+"-\\d{13}$"));
 const status=choice(r.execution_status,["running","completed","partial","interrupted","budget_exceeded"] as const);
 const decision=choice(r.decision,["measured","inconclusive"] as const);require((decision==="measured")===(status==="completed"));require(!terminal||status!=="running");
 const cases=arr(r.cases,caseCount).map((raw,i)=>{const c=obj(raw);require(c.index===i);return {index:i,status:choice(c.status,states),duration_ms:number(c.duration_ms),metrics:metrics(c.metrics)}});
 require(cases.length===caseCount);const counts=Object.fromEntries(states.map(s=>[s,cases.filter(c=>c.status===s).length])) as Record<RetrievalCaseState,number>;
 const rawCounts=obj(r.counts);require(states.every(s=>rawCounts[s]===counts[s]));require(status!=="completed"||counts.completed===caseCount);
 return {schema_version:1,workflow_id:"retrieval-local",run_id:runId,mode:"offline_evaluation",verification_scope:reduced?"reduced":"full",execution_status:status,decision,compatibility_key:r.compatibility_key===null?null:str(r.compatibility_key,hash),dataset_sha256:str(r.dataset_sha256,hash),model:str(r.model,/^sentence-transformers\/paraphrase-multilingual-MiniLM-L12-v2$/),model_sha256:str(r.model_sha256,hash),evaluator_version:str(r.evaluator_version,/^[A-Za-z0-9_.-]{1,120}$/),case_count:caseCount,counts,cases,metrics:metrics(r.metrics),provider_calls:0,actual_cost_usd:null};
}
export function retrievalDelta(current:RetrievalReport,baseline:RetrievalReport,metric:RetrievalMetric):number|null{
 if(!current.compatibility_key||current.compatibility_key!==baseline.compatibility_key||current.dataset_sha256!==baseline.dataset_sha256||current.model_sha256!==baseline.model_sha256||current.evaluator_version!==baseline.evaluator_version||current.execution_status!=="completed"||baseline.execution_status!=="completed")return null;
 const old=baseline.metrics.find(m=>m.name===metric.name);
 if(!old||metric.value===null||old.value===null||metric.status!=="measured"||old.status!=="measured"||metric.unit!==old.unit||metric.evidence_class!==old.evidence_class||metric.aggregation!==old.aggregation)return null;
 return metric.value-old.value;
}
