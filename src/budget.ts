// Private server-enforced reservation contracts. No fallback tariffs.
export interface Rate {provider:string;model:string;input_usd_per_million:string;output_usd_per_million:string}
export interface Catalog {schema_version:1;effective_at:string;rates:Rate[]}
export interface Policy {schema_version:1;pricing_version:string;max_run_usd:number;max_daily_reserved_usd:number;max_total_reserved_usd:number|null;upper_bound_tariffs_confirmed:true}
export interface BudgetState {schema_version:1;currency:"USD";configured:boolean;catalog:Catalog|null;policy:Policy|null;utc_day:string;reserved_usd:number|null;total_reserved_usd:number|null}
export interface Quote {schema_version:1;currency:"USD";allowed:boolean;reason:string|null;reservation_usd:number|null;daily_reserved_usd:number|null;max_run_usd:number|null;max_daily_reserved_usd:number|null;max_total_reserved_usd:number|null;total_reserved_usd:number|null;pricing_version:string|null}
const check=(v:unknown)=>{if(!v)throw Error("Invalid monetary reservation contract")};
function obj(v:unknown){check(v&&typeof v==="object"&&!Array.isArray(v));return v as Record<string,unknown>}
function str(v:unknown,re:RegExp){check(typeof v==="string"&&re.test(v));return v as string}
const hash=/^[a-f0-9]{64}$/,iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/,moneyPattern=/^\d+(?:\.\d{1,6})?$/;
function amount(v:unknown){check(typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=1_000_000_000);return v as number}
function nullable(v:unknown){return v===null?null:amount(v)}
function bool(v:unknown){check(typeof v==="boolean");return v as boolean}
export function validRate(v:string){return v.length<=40&&/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=1_000_000}
export function validLimit(v:string){return moneyPattern.test(v)&&Number(v)>0&&Number(v)<=1000}
function rateValue(v:unknown){const s=str(v,/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/);check(s.length<=40&&Number.isFinite(Number(s))&&Number(s)>=0&&Number(s)<=1_000_000);return s}
export function parseBudgetState(v:unknown):BudgetState{
 const o=obj(v);check(o.schema_version===1&&o.currency==="USD");
 let catalog:Catalog|null=null,policy:Policy|null=null;
 if(o.catalog!==null){const c=obj(o.catalog);check(c.schema_version===1&&Array.isArray(c.rates)&&c.rates.length<=100);const effective=str(c.effective_at,iso);check(Number.isFinite(Date.parse(effective)));
 const rates=(c.rates as unknown[]).map(raw=>{const r=obj(raw);return {provider:str(r.provider,/^(deepseek|openai|vio|textgenhub\.chatgpt)$/),model:str(r.model,/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/),input_usd_per_million:rateValue(r.input_usd_per_million),output_usd_per_million:rateValue(r.output_usd_per_million)}});
 check(new Set(rates.map(r=>r.provider+"/"+r.model)).size===rates.length);catalog={schema_version:1,effective_at:effective,rates}}
 if(o.policy!==null){const p=obj(o.policy);check(p.schema_version===1&&p.upper_bound_tariffs_confirmed===true);const run=amount(p.max_run_usd),daily=amount(p.max_daily_reserved_usd);const total=nullable(p.max_total_reserved_usd);check(run>0&&run<=daily&&daily<=1000&&(total===null||total>=run&&total<=1000));
 policy={schema_version:1,pricing_version:str(p.pricing_version,hash),max_run_usd:run,max_daily_reserved_usd:daily,max_total_reserved_usd:total,upper_bound_tariffs_confirmed:true}}
 const configured=bool(o.configured),reserved=nullable(o.reserved_usd),total=nullable(o.total_reserved_usd);check((reserved===null)===(total===null));check(reserved===null||total!==null&&total>=reserved);check(!configured||catalog!==null&&policy!==null&&reserved!==null&&total!==null);
 return {schema_version:1,currency:"USD",configured,catalog,policy,utc_day:str(o.utc_day,/^\d{4}-\d{2}-\d{2}$/),reserved_usd:reserved,total_reserved_usd:total};
}
export function parseQuote(v:unknown):Quote{
 const o=obj(v);check(o.schema_version===1&&o.currency==="USD");const allowed=bool(o.allowed),reason=o.reason===null?null:str(o.reason,/^budget_[a-z_]{1,60}$/);
 const reservation=nullable(o.reservation_usd),daily=nullable(o.daily_reserved_usd),maxRun=nullable(o.max_run_usd),maxDaily=nullable(o.max_daily_reserved_usd),total=nullable(o.total_reserved_usd),maxTotal=nullable(o.max_total_reserved_usd),version=o.pricing_version===null?null:str(o.pricing_version,hash);
 check(allowed?reason===null&&reservation!==null&&daily!==null&&maxRun!==null&&maxDaily!==null&&version!==null&&reservation<=maxRun+1e-9&&daily+reservation<=maxDaily+1e-9&&total!==null&&total>=daily&&(maxTotal===null||total+reservation<=maxTotal+1e-9):reason!==null);
 return {schema_version:1,currency:"USD",allowed,reason,reservation_usd:reservation,daily_reserved_usd:daily,max_run_usd:maxRun,max_daily_reserved_usd:maxDaily,total_reserved_usd:total,max_total_reserved_usd:maxTotal,pricing_version:version};
}
export const money=(v:number|null)=>v===null?"Unavailable":"$"+v.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:6});
export const quoteReason=(reason:string|null)=>({budget_not_configured:"Configure upper-bound tariffs and monetary limits in FinOps.",budget_rate_unavailable:"At least one selected model has no confirmed positive tariff.",budget_provider_bound_unavailable:"A selected provider has no supported enforceable cost bound.",budget_pricing_changed:"The pricing catalog no longer matches the approved policy.",budget_pricing_not_effective:"The pricing catalog is not effective yet.",budget_limit_exceeded:"The reservation exceeds the configured run, UTC-day or cumulative limit.",budget_policy_invalid:"The budget policy is invalid.",budget_unavailable:"Budget evidence unavailable."}[reason??""]??"Budget evidence unavailable.");
