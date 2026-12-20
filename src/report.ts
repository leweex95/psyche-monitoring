import {parseFinOpsLedger,type FinOpsLedger} from "./finops.ts";
// Browser-only projection of the n8n provider benchmark schema. Do not retain arbitrary fields.
export type Mode = "fixture" | "live";
export type Counts = Record<string, number>;
export interface Group {
  profile_id: string; provider: string; requested_model: string | null; thinking: boolean;
  probe: string; planned: number; statuses: Counts; eligible_observed: number;
  success_rate: number | null; logical_calls_observed: number; latency_samples: number;
  latency_p50_ms: number | null; latency_p95_ms: number | null; ttft_samples: number;
  ttft_p50_ms: number | null; ttft_p95_ms: number | null;
  failure_classes: Counts; model_identity: Counts;
  input_tokens: {reported_sum: number | null; observed_count: number; attempted_count: number};
  output_tokens: {reported_sum: number | null; observed_count: number; attempted_count: number};
  actual_cost_usd: number | null;
}
export interface PortfolioProfile {
  profile_id:string; provider:string; model:string|null; planned:number; returned:number; passed:number;
  quality:number|null; reliability:number|null; latency_samples:number; p50_ms:number|null; p95_ms:number|null;
  estimated_cost_usd:number|null; cost_per_pass_usd:number|null; eligible:boolean;
  exclusion_reasons:string[]; regressions:string[];
}
export interface Portfolio {
  schema_version:1; suite:"support-triage-v1"; thresholds:{quality:number;reliability:number;max_p95_increase_percent:number};
  baseline_run_id:string|null; profiles:PortfolioProfile[]; recommended_profile:string|null;
}
export interface Report {
  schema_version: 1; run_id: string; mode: Mode; fixture_only: boolean;
  execution_status: string; decision: string; planned_probes: number; status_counts: Counts;
  logical_calls_observed: number; indeterminate_call_count: number; actual_cost_usd: number | null;
  groups: Group[]; comparison: {baseline_run_id: string | null; regressions: string[]; missing_evidence: string[]};
  workflow_transport: {expected: number; observed: number; errors: number; statuses: Counts} | null;
  source: {commit: string; dirty: boolean}; contract: {probe_version: string; mode: Mode; repetitions: number; timeout_seconds: number; max_output_tokens: number; suite?:"support-triage-v1"};
  attention_required: boolean; latency_method: string; runner_sha256: string; finops?: FinOpsLedger|null; portfolio?:Portfolio;
}
type Obj = Record<string, unknown>;
function obj(x: unknown, name: string): Obj {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw Error(name + " must be an object");
  return x as Obj;
}
function str(x: unknown, name: string): string {
  if (typeof x !== "string" || !x.length || x.length > 512) throw Error("Invalid " + name);
  return x;
}
function bool(x: unknown, name: string): boolean {
  if (typeof x !== "boolean") throw Error("Invalid " + name);
  return x;
}
function num(x: unknown, name: string, integer = true): number {
  if (typeof x !== "number" || !Number.isFinite(x) || x < 0 || (integer && !Number.isSafeInteger(x))) throw Error("Invalid " + name);
  return x;
}
function nullable(x: unknown, name: string): number | null { return x === null ? null : num(x, name, false); }
function nullableString(x: unknown, name: string): string | null { return x === null ? null : str(x, name); }
function counts(x: unknown, name: string): Counts {
  const entries = Object.entries(obj(x, name));
  if (entries.length > 50) throw Error("Too many " + name);
  return Object.fromEntries(entries.map(([k,v])=>[str(k,name),num(v,name)]));
}
function strings(x: unknown, name: string): string[] {
  if (!Array.isArray(x) || x.length > 250) throw Error("Invalid " + name);
  return x.map(v=>str(v,name));
}
function tokens(x: unknown) {
  const t=obj(x,"tokens");
  return {reported_sum:nullable(t.reported_sum,"token sum"),observed_count:num(t.observed_count,"token observations"),attempted_count:num(t.attempted_count,"token attempts")};
}
function group(x: unknown): Group {
  const g=obj(x,"group"), n=(k:string)=>num(g[k],k), q=(k:string)=>nullable(g[k],k), s=(k:string)=>str(g[k],k);
  const rate=q("success_rate"); if(rate!==null && rate>1) throw Error("Invalid success rate");
  return {profile_id:s("profile_id"),provider:s("provider"),requested_model:nullableString(g.requested_model,"model"),thinking:bool(g.thinking,"thinking"),probe:s("probe"),planned:n("planned"),statuses:counts(g.statuses,"statuses"),eligible_observed:n("eligible_observed"),success_rate:rate,logical_calls_observed:n("logical_calls_observed"),latency_samples:n("latency_samples"),latency_p50_ms:q("latency_p50_ms"),latency_p95_ms:q("latency_p95_ms"),ttft_samples:n("ttft_samples"),ttft_p50_ms:q("ttft_p50_ms"),ttft_p95_ms:q("ttft_p95_ms"),failure_classes:counts(g.failure_classes,"failure classes"),model_identity:counts(g.model_identity,"model identity"),input_tokens:tokens(g.input_tokens),output_tokens:tokens(g.output_tokens),actual_cost_usd:q("actual_cost_usd")};
}
function parsePortfolio(x:unknown,groups:Group[]):Portfolio {
  const p=obj(x,"portfolio"), t=obj(p.thresholds,"portfolio thresholds");
  if(p.schema_version!==1||p.suite!=="support-triage-v1"||!Array.isArray(p.profiles)||!p.profiles.length||p.profiles.length>8) throw Error("Invalid portfolio");
  const rate=(v:unknown,n:string)=>{const a=num(v,n,false);if(a>1)throw Error("Invalid "+n);return a};
  const reasons=new Set(["quality_below_threshold","reliability_below_threshold","cost_evidence_incomplete","latency_evidence_missing","model_identity_unverified","regression_detected","comparison_evidence_incomplete"]);
  const profiles=p.profiles.map(v=>{
    const r=obj(v,"portfolio profile"), id=str(r.profile_id,"profile"), provider=str(r.provider,"provider"), model=nullableString(r.model,"model");
    const planned=num(r.planned,"planned"), returned=num(r.returned,"returned"), passed=num(r.passed,"passed"), samples=num(r.latency_samples,"latency samples");
    const matching=groups.filter(g=>g.profile_id===id);
    if(!matching.length||matching.some(g=>g.provider!==provider||g.requested_model!==model)||matching.reduce((n,g)=>n+g.planned,0)!==planned
      ||passed>returned||returned>planned||samples>returned) throw Error("Portfolio identity or count mismatch");
    const exclusions=strings(r.exclusion_reasons,"exclusions"), eligible=bool(r.eligible,"eligible");
    if(exclusions.some(e=>!reasons.has(e))||eligible!==(exclusions.length===0)) throw Error("Invalid portfolio eligibility");
    return {profile_id:id,provider,model,planned,returned,passed,quality:r.quality===null?null:rate(r.quality,"quality"),
      reliability:r.reliability===null?null:rate(r.reliability,"reliability"),latency_samples:samples,
      p50_ms:nullable(r.p50_ms,"p50"),p95_ms:nullable(r.p95_ms,"p95"),estimated_cost_usd:nullable(r.estimated_cost_usd,"cost"),
      cost_per_pass_usd:nullable(r.cost_per_pass_usd,"cost per pass"),eligible,exclusion_reasons:exclusions,regressions:strings(r.regressions,"regressions")};
  });
  const recommended=nullableString(p.recommended_profile,"recommended profile");
  if(new Set(profiles.map(r=>r.profile_id)).size!==profiles.length||recommended!==null&&!profiles.some(r=>r.profile_id===recommended&&r.eligible)) throw Error("Invalid portfolio recommendation");
  const max=num(t.max_p95_increase_percent,"p95 threshold",false);if(max>1000)throw Error("Invalid p95 threshold");
  return {schema_version:1,suite:"support-triage-v1",thresholds:{quality:rate(t.quality,"quality threshold"),reliability:rate(t.reliability,"reliability threshold"),max_p95_increase_percent:max},
    baseline_run_id:nullableString(p.baseline_run_id,"baseline"),profiles,recommended_profile:recommended};
}
export function parseReport(x: unknown): Report {
  const r=obj(x,"report"), c=obj(r.contract,"contract"), s=obj(r.source,"source"), cmp=obj(r.comparison,"comparison");
  if(r.schema_version!==1) throw Error("Only report schema version 1 is supported");
  const mode=r.mode; if(mode!=="fixture" && mode!=="live") throw Error("Invalid mode");
  if(c.suite!==undefined&&c.suite!=="support-triage-v1") throw Error("Invalid benchmark suite");
  if(r.portfolio!==undefined&&(mode!=="live"||c.suite!=="support-triage-v1")) throw Error("Portfolio requires a live triage report");
  if(c.mode!==mode || r.fixture_only!==(mode==="fixture")) throw Error("Inconsistent report mode");
  if(!Array.isArray(r.groups)||r.groups.length>120||!r.groups.length) throw Error("Invalid groups");
  const groups=r.groups.map(group), planned=num(r.planned_probes,"planned probes"), status_counts=counts(r.status_counts,"status counts");
  if(planned<1||planned>120||groups.reduce((a,g)=>a+g.planned,0)!==planned||Object.values(status_counts).reduce((a,b)=>a+b,0)!==planned) throw Error("Inconsistent probe totals");
  if(new Set(groups.map(g=>JSON.stringify([g.profile_id,g.probe]))).size!==groups.length) throw Error("Duplicate groups");
  if(mode==="live"&&groups.some(g=>!["deepseek","openai","vio","textgenhub.chatgpt"].includes(g.provider)||/^fixture(?:-|$)/i.test(g.profile_id)||/^fixture(?:-|$)/i.test(g.requested_model??""))) throw Error("Fixture identities are not live evidence");
  const t=r.workflow_transport == null ? null : obj(r.workflow_transport,"transport");
  const transport=t?{expected:num(t.expected,"expected"),observed:num(t.observed,"observed"),errors:num(t.errors,"transport errors"),statuses:counts(t.statuses,"transport statuses")}:null;
  if(transport && (transport.expected!==planned || transport.observed>planned)) throw Error("Inconsistent transport totals");
  const calls=num(r.logical_calls_observed,"logical calls"), cost=nullable(r.actual_cost_usd,"cost");
  if(groups.reduce((sum,g)=>sum+g.logical_calls_observed,0)!==calls)throw Error("Inconsistent observed call totals");
  if(mode==="fixture" && (calls!==0 || cost!==null || groups.some(g=>g.logical_calls_observed!==0 || g.latency_samples!==0 || g.ttft_samples!==0 || g.latency_p50_ms!==null || g.latency_p95_ms!==null || g.ttft_p50_ms!==null || g.ttft_p95_ms!==null || g.actual_cost_usd!==null))) throw Error("Fixture contains live measurement claims");
  const finops=r.finops==null?null:parseFinOpsLedger(r.finops);if(finops&&(mode!=="live"||finops.entries.length!==calls+num(r.indeterminate_call_count,"indeterminate calls")))throw Error("FinOps attempt count mismatch");
  return {finops,...(r.portfolio===undefined?{}:{portfolio:parsePortfolio(r.portfolio,groups)}),schema_version:1,run_id:str(r.run_id,"run ID"),mode,fixture_only:mode==="fixture",execution_status:str(r.execution_status,"execution status"),decision:str(r.decision,"decision"),planned_probes:planned,status_counts,logical_calls_observed:calls,indeterminate_call_count:num(r.indeterminate_call_count,"indeterminate calls"),actual_cost_usd:cost,groups,comparison:{baseline_run_id:nullableString(cmp.baseline_run_id,"baseline"),regressions:strings(cmp.regressions,"regressions"),missing_evidence:strings(cmp.missing_evidence,"missing evidence")},workflow_transport:transport,source:{commit:str(s.commit,"commit"),dirty:bool(s.dirty,"dirty")},contract:{...(c.suite==="support-triage-v1"?{suite:"support-triage-v1" as const}:{}),probe_version:str(c.probe_version,"probe version"),mode,repetitions:num(c.repetitions,"repetitions"),timeout_seconds:num(c.timeout_seconds,"timeout"),max_output_tokens:num(c.max_output_tokens,"max tokens")},attention_required:typeof r.attention_required==="boolean"?r.attention_required:mode==="fixture"||r.decision!=="pass",latency_method:str(r.latency_method,"latency method"),runner_sha256:str(r.runner_sha256,"runner hash")};
}
export function parseImport(raw: string): Report[] {
  if(raw.length>2_000_000) throw Error("Report exceeds 2 MB limit");
  let value:unknown; try{value=JSON.parse(raw)}catch{throw Error("Invalid JSON")}
  const list=Array.isArray(value)?value:[value];
  if(!list.length||list.length>100) throw Error("Import 1–100 reports at a time");
  return list.map(parseReport);
}
export function mergeReports(old: Report[], incoming: Report[]): Report[] {
  const map=new Map(old.map(r=>[r.run_id,r]));
  for(const r of incoming){
    const previous=map.get(r.run_id);
    if(previous&&JSON.stringify(previous)!==JSON.stringify(r)){
      // The persisted report and n8n envelope differ only in optional transport metadata.
      const core=(x:Report)=>JSON.stringify({...x,workflow_transport:null,attention_required:false});
      if(core(previous)!==core(r)) throw Error("Conflicting report for run "+r.run_id);
      map.set(r.run_id,r.workflow_transport?r:previous);
    }else map.set(r.run_id,r);
  }
  if(map.size>200) throw Error("Maximum 200 reports; clear history before importing more");
  return [...map.values()].reverse().sort((a,b)=>runTime(b)-runTime(a));
}
export function runTime(r:Report):number { const t=Number(r.run_id.split("-").at(-1));return Number.isSafeInteger(t)&&t>0&&t<8.64e15?t:0; }
export function eligibleRate(r:Report):number|null {const n=r.groups.reduce((s,g)=>s+g.eligible_observed,0);return n?(r.status_counts.passed??0)/n:null;}
export function displayDecision(r:Report):string {return r.fixture_only?"Fixture demonstration":r.decision==="regression"&&!r.comparison.baseline_run_id?"Threshold violation":r.decision;}
export function compatible(a:Report,b:Report):boolean{
  const groups=(r:Report)=>r.groups.map(g=>JSON.stringify([g.profile_id,g.provider,g.requested_model,g.thinking,g.probe,g.planned])).sort();
  return JSON.stringify(a.contract)===JSON.stringify(b.contract)&&JSON.stringify(groups(a))===JSON.stringify(groups(b))&&a.runner_sha256===b.runner_sha256;
}


export interface CostComparison {baseline_usd:number;current_usd:number;delta_usd:number;delta_percent:number|null;matched_probes:number;pricing_version:string}
export function compareRunCost(current:Report,baseline:Report):CostComparison|null{
 if([current,baseline].some(r=>r.mode!=="live"||r.fixture_only||r.execution_status!=="completed"||r.indeterminate_call_count!==0||r.logical_calls_observed!==r.planned_probes||r.status_counts.passed!==r.planned_probes)||!compatible(current,baseline)||current.planned_probes!==baseline.planned_probes||!current.planned_probes||! /^[a-f0-9]{64}$/.test(current.runner_sha256))return null;
 const a=current.finops,b=baseline.finops,n=current.planned_probes;
 if(!a||!b||a.coverage!=="complete"||b.coverage!=="complete"||a.priced_attempts!==n||b.priced_attempts!==n||a.unpriced_or_indeterminate_attempts!==0||b.unpriced_or_indeterminate_attempts!==0||!a.pricing_version||a.pricing_version!==b.pricing_version||a.pricing_effective_at!==b.pricing_effective_at||a.estimated_cost_usd===null||b.estimated_cost_usd===null)return null;
 const ordered=(l:FinOpsLedger)=>[...l.entries].sort((a,b)=>a.index-b.index);
 const x=ordered(a),y=ordered(b);
 if(x.length!==n||y.length!==n||x.some((e,i)=>e.index!==i||y[i].index!==i||e.status!=="passed"||y[i].status!=="passed"||e.estimated_cost_usd===null||y[i].estimated_cost_usd===null||e.logical_calls!==1||y[i].logical_calls!==1||e.retry_count!==0||y[i].retry_count!==0||e.usage_source!=="reported"||y[i].usage_source!=="reported"||!e.requested_model||!e.served_model||e.requested_model!==y[i].requested_model||e.served_model!==y[i].served_model||e.provider!==y[i].provider||e.probe!==y[i].probe||e.pricing_method!==y[i].pricing_method))return null;
 const delta=a.estimated_cost_usd-b.estimated_cost_usd;
 return {baseline_usd:b.estimated_cost_usd,current_usd:a.estimated_cost_usd,delta_usd:delta,delta_percent:b.estimated_cost_usd===0?null:100*delta/b.estimated_cost_usd,matched_probes:n,pricing_version:a.pricing_version};
}
