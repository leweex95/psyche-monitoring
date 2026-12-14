// Authored synthetic event projection for browser tests; no actual provider data.
const names=["Manual Benchmark","Experiment Configuration","Validate Budget & Plan","Prepare Run & Verify Baseline","Expand Probe Matrix","Execute Individual Probes","Inspect Probe Outcomes","Finalize & Compare Report","Classify Benchmark","Attention Required?","Attention / Fixture Report","Accepted Live Report"];
const types=["webhook","code","code","executeCommand","code","executeCommand","code","executeCommand","code","if","code","code"];
export function traceFixture(runId:string,complete:boolean,live=false){
 const now=Date.now();
 return {schema_version:1,run_id:runId,source:"n8n_event_bus",available:true,execution_id:"42",state:complete?"completed":"running",observed_ms:now,last_event_ms:now,
 nodes:names.map((name,i)=>{const status=complete?(i===11?"unobserved":"finished"):i<5?"finished":i===5?"running":"unobserved";return {id:"node-"+i,name,type:types[i],status,started_ms:status==="unobserved"?null:now-12000+i*500,finished_ms:status==="finished"?now-11500+i*500:null}}),
 edges:[...Array.from({length:10},(_,i)=>({from:"node-"+i,to:"node-"+(i+1),output:0})),{from:"node-9",to:"node-11",output:1}],
 probes:Array.from({length:18},(_,index)=>({index,profile:index<9?(live?"deepseek-flash":"fixture-ok"):(live?"deepseek-pro":"fixture-mixed"),probe:["generation","streaming","structured"][Math.floor(index%9/3)],repetition:index%3+1,status:complete?(index<12?"passed":index<15?"unsupported":"failed"):index<6?"passed":index===6?"running":"unobserved"}))};
}
