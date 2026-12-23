// Validated local FinOps projections: unknown is never zero.
export type Coverage="complete"|"partial"|"unavailable";
export interface HttpAttempt {request_id:string;transport_state:"not_observed"|"admitted"|"headers_received";admitted_at_ms:number|null;http_status:number|null;headers_elapsed_ms:number|null;duration_ms:number|null}
export type PriceCategory="input"|"cache_hit"|"cache_miss"|"output";
export interface PriceDetails {rates_usd_per_million:Record<PriceCategory,number|null>;estimated_usd:Record<PriceCategory,number|null>}
export interface ObservedSum {sum:number|null;observed:number}
export interface FinOpsEntry {price_details?:PriceDetails|null;attempt:HttpAttempt|null;pricing_method:"flat"|"cache_tiered"|null;index:number;provider:string;requested_model:string|null;served_model:string|null;probe:string;status:string;logical_calls:number|null;input_tokens:number|null;output_tokens:number|null;cached_input_tokens:number|null;uncached_input_tokens:number|null;reasoning_output_tokens:number|null;usage_source:string;retry_count:number|null;estimated_cost_usd:number|null;actual_cost_usd:null}
export interface FinOpsLedger {schema_version:1;currency:"USD";pricing_version:string|null;pricing_effective_at:string|null;estimated_cost_usd:number|null;actual_cost_usd:null;priced_attempts:number;unpriced_or_indeterminate_attempts:number;coverage:Coverage;entries:FinOpsEntry[]}
export interface ProviderGroup {token_usage?:Record<"cached_input_tokens"|"uncached_input_tokens"|"reasoning_output_tokens",ObservedSum>|null;cost_breakdown?:Record<PriceCategory,ObservedSum>|null;provider:string;requested_model:string|null;served_model:string|null;evidence_kind:"provider_probe"|"browser_invocation";potential_attempts:number;observed_attempts:number|null;passed_probes:number|null;failed_probes:number|null;returned_invocations:number|null;failed_invocations:number|null;indeterminate_attempts:number;duration_samples:number;duration_sum_ms:number|null;input:{sum:number|null;observed:number};output:{sum:number|null;observed:number};priced_attempts:number;estimated_cost_usd:number|null;actual_cost_usd:null}
export interface FinOpsRun {provider_groups:ProviderGroup[]|null;data_kind:"live"|"offline_evaluation"|null;output_available:boolean;id:string;workflow_id:string;started_ms:number|null;stopped_ms:number|null;status:string;estimated_cost_usd:number|null;actual_cost_usd:null;priced_attempts:number|null;unpriced_or_indeterminate_attempts:number|null;coverage:Coverage;pricing_version:string|null}
export interface FinOpsHistory {schema_version:1;currency:"USD";connected:boolean;last_sync_ms:number|null;limited:boolean;runs:FinOpsRun[]}
const require=(ok:unknown)=>{if(!ok)throw Error("Invalid FinOps evidence")};
function object(v:unknown){require(v&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function array(v:unknown,max:number){require(Array.isArray(v)&&v.length<=max);return v as unknown[]}
function string(v:unknown,pattern:RegExp){require(typeof v==="string"&&pattern.test(v));return v as string}
function nullableString(v:unknown,pattern:RegExp){return v===null?null:string(v,pattern)}
function nonnegative(v:unknown,integer=false){require(typeof v==="number"&&Number.isFinite(v)&&v>=0&&(!integer||Number.isSafeInteger(v)));return v as number}
function nullable(v:unknown,integer=false){return v===null?null:nonnegative(v,integer)}
function bool(v:unknown){require(typeof v==="boolean");return v as boolean}
const hash=/^[a-f0-9]{64}$/,model=/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/,ident=/^[A-Za-z0-9_-]{1,96}$/;
function coverage(v:unknown):Coverage{require(["complete","partial","unavailable"].includes(v as string));return v as Coverage}
function expectedCoverage(priced:number,unknown:number):Coverage{return priced?unknown?"partial":"complete":"unavailable"}
function base(r:Record<string,unknown>){require(r.actual_cost_usd===null);return {estimated_cost_usd:nullable(r.estimated_cost_usd),actual_cost_usd:null,pricing_version:nullableString(r.pricing_version,hash),coverage:coverage(r.coverage)} as const}
const priceKeys=["input","cache_hit","cache_miss","output"] as const;
const subsetKeys=["cached_input_tokens","uncached_input_tokens","reasoning_output_tokens"] as const;
function parsePriceDetails(v:unknown,method:unknown,cost:number|null,input:number|null,output:number|null,cached:number|null,uncached:number|null):PriceDetails|null{
 if(v===undefined||v===null)return null;
 const d=object(v),r=object(d.rates_usd_per_million),c=object(d.estimated_usd);
 require(Object.keys(d).length===2&&Object.keys(r).length===4&&Object.keys(c).length===4&&cost!==null&&(method==="flat"||method==="cache_tiered"));
 const counts:Record<PriceCategory,number|null>={input:method==="flat"?input:null,cache_hit:method==="cache_tiered"?cached:null,cache_miss:method==="cache_tiered"?uncached:null,output};
 const rates={} as PriceDetails["rates_usd_per_million"],costs={} as PriceDetails["estimated_usd"];
 for(const k of priceKeys){rates[k]=nullable(r[k]);costs[k]=nullable(c[k]);const n=counts[k];
  require(n===null?rates[k]===null&&costs[k]===null:rates[k]!==null&&costs[k]!==null&&Math.abs(n*rates[k]!/1e6-costs[k]!)<=1e-12);
 }
 require(Math.abs(priceKeys.reduce((n,k)=>n+(costs[k]??0),0)-cost!)<=1e-12);
 return {rates_usd_per_million:rates,estimated_usd:costs};
}
function parseHttpAttempt(v:unknown):HttpAttempt|null{
 if(v===undefined||v===null)return null;
 const a=object(v),request_id=string(a.request_id,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
 const transport_state=string(a.transport_state,/^(not_observed|admitted|headers_received)$/) as HttpAttempt["transport_state"];
 const admitted_at_ms=nullable(a.admitted_at_ms,true),http_status=nullable(a.http_status,true),headers_elapsed_ms=nullable(a.headers_elapsed_ms),duration_ms=nullable(a.duration_ms);
 require(Object.keys(a).length===6&&(transport_state==="not_observed"?admitted_at_ms===null:admitted_at_ms!==null&&admitted_at_ms>0));
 require(transport_state==="headers_received"?http_status!==null&&http_status>=100&&http_status<=599&&headers_elapsed_ms!==null:http_status===null&&headers_elapsed_ms===null);
 return {request_id,transport_state,admitted_at_ms,http_status,headers_elapsed_ms,duration_ms};
}
export function parseFinOpsLedger(v:unknown):FinOpsLedger{
 const o=object(v),b=base(o);require(o.schema_version===1&&o.currency==="USD");
 const effective=nullableString(o.pricing_effective_at,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);require((effective===null)===(b.pricing_version===null));
 const entries=array(o.entries,120).map(raw=>{const r=object(raw);require(r.actual_cost_usd===null);const index=nonnegative(r.index,true),calls=nullable(r.logical_calls,true),cost=nullable(r.estimated_cost_usd);require(index<120&&(calls===null||calls===1));const usage=string(r.usage_source,/^(reported|partial_reported|estimated|unknown)$/),retry=nullable(r.retry_count,true),input=nullable(r.input_tokens,true),output=nullable(r.output_tokens,true),requested=nullableString(r.requested_model,model),served=nullableString(r.served_model,model);
 const subsetKeys=["cached_input_tokens","uncached_input_tokens","reasoning_output_tokens"];const present=subsetKeys.filter(key=>Object.hasOwn(r,key));require(present.length===0||present.length===3);
 const cached=nullable(r.cached_input_tokens??null,true),uncached=nullable(r.uncached_input_tokens??null,true),reasoning=nullable(r.reasoning_output_tokens??null,true);
 require((cached===null||input!==null&&cached<=input)&&(uncached===null||input!==null&&uncached<=input)&&(reasoning===null||output!==null&&reasoning<=output));require(cached===null||uncached===null||cached+uncached===input);
 require(cost===null||(b.pricing_version!==null&&calls===1&&usage==="reported"&&retry===0&&input!==null&&output!==null&&requested!==null&&served!==null&&requested.toLowerCase()===served.toLowerCase()));
 const pricing_method=r.pricing_method===undefined?(cost===null?null:"flat"):r.pricing_method;require((cost===null?pricing_method===null:pricing_method==="flat"||pricing_method==="cache_tiered")&&(pricing_method!=="cache_tiered"||cached!==null&&uncached!==null));
 return {price_details:parsePriceDetails(r.price_details,pricing_method,cost,input,output,cached,uncached),pricing_method,attempt:parseHttpAttempt(r.attempt),index,provider:string(r.provider,/^(deepseek|openai|vio|textgenhub\.chatgpt)$/),requested_model:requested,served_model:served,probe:string(r.probe,/^(generation|streaming|structured)$/),status:string(r.status,/^(passed|failed|unsupported|blocked|executor_error|indeterminate|missing)$/),logical_calls:calls,input_tokens:input,output_tokens:output,cached_input_tokens:cached,uncached_input_tokens:uncached,reasoning_output_tokens:reasoning,usage_source:usage,retry_count:retry,estimated_cost_usd:cost,actual_cost_usd:null} as FinOpsEntry});
 require(new Set(entries.map(e=>e.index)).size===entries.length);
 const ids=entries.flatMap(e=>e.attempt?[e.attempt.request_id]:[]);require(new Set(ids).size===ids.length);
 const priced=entries.filter(e=>e.estimated_cost_usd!==null),unknown=entries.length-priced.length;
 require(o.priced_attempts===priced.length&&o.unpriced_or_indeterminate_attempts===unknown&&b.coverage===expectedCoverage(priced.length,unknown));
 const sum=priced.reduce((a,e)=>a+(e.estimated_cost_usd??0),0);
 require(priced.length?b.estimated_cost_usd!==null&&Math.abs(b.estimated_cost_usd-sum)<=1e-9:b.estimated_cost_usd===null);
 return {...b,schema_version:1,currency:"USD",pricing_effective_at:effective,priced_attempts:priced.length,unpriced_or_indeterminate_attempts:unknown,entries};
}
function providerGroup(v:unknown):ProviderGroup{
 const g=object(v),potential=nonnegative(g.potential_attempts,true),observed=nullable(g.observed_attempts,true),passed=nullable(g.passed_probes,true),failed=nullable(g.failed_probes,true),returned=nullable(g.returned_invocations,true),browserFailed=nullable(g.failed_invocations,true),uncertain=nonnegative(g.indeterminate_attempts,true),samples=nonnegative(g.duration_samples,true),duration=nullable(g.duration_sum_ms),priced=nonnegative(g.priced_attempts,true),cost=nullable(g.estimated_cost_usd);
 const provider=string(g.provider,/^(deepseek|openai|vio|textgenhub\.chatgpt)$/),requested=nullableString(g.requested_model,model),served=nullableString(g.served_model,model),kind=string(g.evidence_kind,/^(provider_probe|browser_invocation)$/) as ProviderGroup["evidence_kind"];
 const usage=(v:unknown)=>{const u=object(v),observed=nonnegative(u.observed,true),sum=nullable(u.sum,true);require(observed<=potential&&(sum===null)===(observed===0));return {observed,sum}};
 const input=usage(g.input),output=usage(g.output);
 const token_usage=g.token_usage==null?null:Object.fromEntries(subsetKeys.map(k=>[k,usage(object(g.token_usage)[k])])) as NonNullable<ProviderGroup["token_usage"]>;
 const cost_breakdown=g.cost_breakdown==null?null:Object.fromEntries(priceKeys.map(k=>{
  const v=object(object(g.cost_breakdown)[k]),sum=nullable(v.sum),observed=nonnegative(v.observed,true);
  require(observed<=priced&&(sum===null)===(observed===0));return [k,{sum,observed}];
 })) as NonNullable<ProviderGroup["cost_breakdown"]>;
 if(token_usage){for(const k of ["cached_input_tokens","uncached_input_tokens"] as const){const u=token_usage[k];require(u.observed<=input.observed&&(u.sum===null||input.sum!==null&&u.sum<=input.sum));}
  const u=token_usage.reasoning_output_tokens;require(u.observed<=output.observed&&(u.sum===null||output.sum!==null&&u.sum<=output.sum));}
 if(cost_breakdown){const parts=priceKeys.map(k=>cost_breakdown[k]);require(parts.every(p=>p.observed<=priced)&&
  (cost===null||parts.reduce((n,p)=>n+(p.sum??0),0)<=cost+1e-9));}
 require(potential>0&&potential<=24000&&[observed,passed,failed,returned,browserFailed,uncertain,samples,priced].every(n=>n===null||n<=potential)&&(duration===null)===(samples===0)&&(cost===null)===(priced===0)&&g.actual_cost_usd===null);
 if(kind==="browser_invocation")require(provider==="textgenhub.chatgpt"&&requested===null&&served===null&&passed===null&&failed===null&&priced===0&&input.observed===0&&output.observed===0);
 else require(passed!==null&&failed!==null&&passed+failed<=potential&&returned===null&&browserFailed===null);
 return {provider,requested_model:requested,served_model:served,evidence_kind:kind,potential_attempts:potential,observed_attempts:observed,passed_probes:passed,failed_probes:failed,returned_invocations:returned,failed_invocations:browserFailed,indeterminate_attempts:uncertain,duration_samples:samples,duration_sum_ms:duration,input,output,token_usage,cost_breakdown,priced_attempts:priced,estimated_cost_usd:cost,actual_cost_usd:null};
}
export function parseFinOpsHistory(v:unknown):FinOpsHistory{
 const o=object(v);require(o.schema_version===1&&o.currency==="USD");const runs=array(o.runs,1000).map(raw=>{const r=object(raw),b=base(r);require(r.data_kind===null||r.data_kind==="live"||r.data_kind==="offline_evaluation");const output_available=bool(r.output_available);const data_kind=r.data_kind as FinOpsRun["data_kind"];require(output_available?data_kind!==null:data_kind===null);require(b.estimated_cost_usd===null||output_available&&data_kind==="live");const priced=nullable(r.priced_attempts,true),unknown=nullable(r.unpriced_or_indeterminate_attempts,true);
 require((priced===null)===(unknown===null));require(priced===null?b.coverage==="unavailable"&&b.estimated_cost_usd===null:b.coverage===expectedCoverage(priced,unknown!)&&(priced>0)===(b.estimated_cost_usd!==null));require(b.estimated_cost_usd===null||b.pricing_version!==null);
 const provider_groups=r.provider_groups===undefined||r.provider_groups===null?null:array(r.provider_groups,120).map(providerGroup);
 if(provider_groups!==null){require(new Set(provider_groups.map(g=>JSON.stringify([g.provider,g.requested_model,g.served_model,g.evidence_kind]))).size===provider_groups.length);require(provider_groups.reduce((n,g)=>n+g.potential_attempts,0 )<=24000);const amounts=provider_groups.filter(g=>g.estimated_cost_usd!==null);if(amounts.length)require(b.estimated_cost_usd!==null&&Math.abs(amounts.reduce((n,g)=>n+g.estimated_cost_usd!,0)-b.estimated_cost_usd)<1e-8);}
 return {...b,provider_groups,data_kind,output_available,id:string(r.id,/^[0-9]{1,20}$/),workflow_id:string(r.workflow_id,ident),status:string(r.status,/^(new|running|waiting|success|error|canceled|crashed|unknown)$/),started_ms:nullable(r.started_ms,true),stopped_ms:nullable(r.stopped_ms,true),priced_attempts:priced,unpriced_or_indeterminate_attempts:unknown};});
 require(new Set(runs.map(r=>r.id)).size===runs.length);
 return {schema_version:1,currency:"USD",connected:bool(o.connected),last_sync_ms:nullable(o.last_sync_ms,true),limited:bool(o.limited),runs};
}
export function summarizeCost(runs:FinOpsRun[]){
 const priced=runs.filter(r=>r.estimated_cost_usd!==null);
 return {estimated:priced.length?priced.reduce((a,r)=>a+r.estimated_cost_usd!,0):null,actual:null,complete:runs.filter(r=>r.coverage==="complete").length,partial:runs.filter(r=>r.coverage==="partial").length,unavailable:runs.filter(r=>r.coverage==="unavailable").length};
}
export function costByDay(runs:FinOpsRun[]){
 const groups=new Map<string,FinOpsRun[]>();for(const r of runs){if(r.started_ms===null||!Number.isFinite(new Date(r.started_ms).getTime()))continue;const day=new Date(r.started_ms).toISOString().slice(0,10);groups.set(day,[...(groups.get(day)??[]),r])}
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>({day,...summarizeCost(rows)}));
}

export function providerBreakdown(runs:FinOpsRun[]){
 const groups=new Map<string,ProviderGroup[]>();
 for(const run of runs)for(const group of run.provider_groups??[]){const key=JSON.stringify([group.provider,group.requested_model,group.served_model,group.evidence_kind]);groups.set(key,[...(groups.get(key)??[]),group]);}
 const knownSum=(values:(number|null)[])=>values.some(v=>v!==null)?values.reduce<number>((a,v)=>a+(v??0),0):null;
 const completeSum=(values:(number|null)[])=>values.every(v=>v!==null)?knownSum(values):null;
 return [...groups.values()].map(rows=>{const first=rows[0],sum=(f:(g:ProviderGroup)=>number)=>rows.reduce((n,g)=>n+f(g),0),known=(f:(g:ProviderGroup)=>number|null)=>knownSum(rows.map(f)),complete=(f:(g:ProviderGroup)=>number|null)=>completeSum(rows.map(f));return {
  provider:first.provider,requested_model:first.requested_model,served_model:first.served_model,evidence_kind:first.evidence_kind,
  attempts:sum(g=>g.potential_attempts),observed:complete(g=>g.observed_attempts),uncertain:sum(g=>g.indeterminate_attempts),
  passed:complete(g=>g.passed_probes),failed:complete(g=>g.failed_probes),returned:complete(g=>g.returned_invocations),browserFailed:complete(g=>g.failed_invocations),
  durationSamples:sum(g=>g.duration_samples),durationSum:known(g=>g.duration_sum_ms),
  input:known(g=>g.input.sum),inputCoverage:sum(g=>g.input.observed),output:known(g=>g.output.sum),outputCoverage:sum(g=>g.output.observed),
  cached:known(g=>g.token_usage?.cached_input_tokens.sum??null),uncached:known(g=>g.token_usage?.uncached_input_tokens.sum??null),
  reasoning:known(g=>g.token_usage?.reasoning_output_tokens.sum??null),
  tokenCoverage:Object.fromEntries(subsetKeys.map(k=>[k,sum(g=>g.token_usage?.[k].observed??0)])) as Record<typeof subsetKeys[number],number>,
  costs:Object.fromEntries(priceKeys.map(k=>[k,{sum:known(g=>g.cost_breakdown?.[k].sum??null),observed:sum(g=>g.cost_breakdown?.[k].observed??0)}])) as Record<PriceCategory,ObservedSum>,
  priced:sum(g=>g.priced_attempts),estimated:known(g=>g.estimated_cost_usd)
 };});
}


// Token subsets are reported independently and are never added to input/output totals.
export function summarizeTokenUsage(entries:FinOpsEntry[]){
 const fields=["input_tokens","output_tokens","cached_input_tokens","uncached_input_tokens","reasoning_output_tokens"] as const;
 return Object.fromEntries(fields.map(field=>{
  const values=entries.map(e=>e[field]).filter((v):v is number=>v!==null);
  return [field,{tokens:values.length?values.reduce((sum,n)=>sum+n,0):null,observed:values.length,total:entries.length}];
 })) as Record<typeof fields[number],{tokens:number|null;observed:number;total:number}>;
}
