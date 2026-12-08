import type {Execution,Snapshot} from "./direct";

const activeStates = new Set(["new","running","waiting"]);
const failureStates = new Set(["error","crashed","canceled"]);

// These are latest-per-workflow observations, not counts of all active executions.
export function summarizeInventory(snapshot:Snapshot|null) {
 if(!snapshot)return null;
 const latest=snapshot.workflows.flatMap(w=>w.latest?[w.latest]:[]);
 return {discovered:snapshot.workflows.length,published:snapshot.workflows.filter(w=>w.active).length,
  managed:snapshot.workflows.filter(w=>w.managed).length,observed:latest.length,
  latestActive:latest.filter(e=>activeStates.has(e.status)).length,
  latestSuccess:latest.filter(e=>e.status==="success").length,
  latestFailure:latest.filter(e=>failureStates.has(e.status)).length,
  latestUnknown:latest.filter(e=>e.status==="unknown").length,
  validated:latest.filter(e=>e.output_available).length,alerts:snapshot.alerts.length};
}
export function filterExecutions(rows:Execution[],filter:string,query:string,windowMs:number|null,now:number) {
 const search=query.trim().toLowerCase().replace(/^#/,"");
 return rows.filter(r=>(filter==="all"||r.status===filter||r.data_kind===filter||filter==="unavailable"&&!r.output_available)
  &&(!search||[r.id,r.trigger,r.status,r.data_kind??"",r.decision??""].some(s=>s.toLowerCase().includes(search)))
  &&(windowMs===null||r.started_ms!==null&&r.started_ms>=now-windowMs&&r.started_ms<=now));
}
export function paginate<T>(rows:T[],page:number,size:number){
 const pages=Math.max(1,Math.ceil(rows.length/size));const current=Math.max(0,Math.min(page,pages-1));
 return {rows:rows.slice(current*size,(current+1)*size),current,pages};
}


// UTC buckets are based on recorded start timestamps; no invented zero days.
export function observedDailyHistory(rows:Execution[]){
 const days=new Map<string,{day:string;success:number;active:number;failure:number;unknown:number}>();
 let undated=0;
 for(const row of rows){
  if(row.started_ms===null){undated++;continue}
  const day=new Date(row.started_ms).toISOString().slice(0,10);
  const bucket=days.get(day)??{day,success:0,active:0,failure:0,unknown:0};
  if(row.status==="success")bucket.success++;else if(activeStates.has(row.status))bucket.active++;else if(failureStates.has(row.status))bucket.failure++;else bucket.unknown++;
  days.set(day,bucket);
 }
 return {days:[...days.values()].sort((a,b)=>a.day.localeCompare(b.day)),undated};
}
