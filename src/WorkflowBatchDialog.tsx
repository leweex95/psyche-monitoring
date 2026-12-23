import {useEscapeClose} from "./useEscapeClose";
import {useEffect,useRef,useState} from "react";
import {type DirectClient,type LaunchPlan,type Snapshot,type Workflow,type VerificationScope,workflowLaunchAvailable} from "./direct";
import {usesLlm,workflowLabel} from "./workflowCatalog";
import type {ModelKind} from "./modelEvaluation";
import {WorkflowRunSettings,defaultEvaluationSettings,evaluationPlan,validEvaluationSettings,type EvaluationSettings,type DeepSeekStatus} from "./WorkflowRunSettings";

export const isBrowserWorkflow=(w:Workflow)=>w.kind==="safety-live"||w.kind==="provider-daily"||!!w.kind?.startsWith("eval-");
export const browserAdmissionBlocked=(s:Snapshot|null)=>!!s&&(!!s.browser_lease&&s.browser_lease.state!=="unclaimed"||s.browser_session_lock==="present"||s.browser_session_lock==="unavailable");
export function standardPlan(w:Workflow,scope:VerificationScope="reduced",settings=defaultEvaluationSettings()):LaunchPlan|null{
 if(w.kind==="safety"||w.kind==="retrieval")return {mode:w.kind,scope};
 if(w.kind==="safety-live"||w.kind?.startsWith("eval-"))return evaluationPlan(w.kind as ModelKind|"safety-live",{...settings,scope});
 return null;
}
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export function WorkflowBatchDialog({client,workflows,deepseekStatus,onClose,onFinished}:{client:DirectClient;workflows:Workflow[];deepseekStatus?:DeepSeekStatus;onClose:()=>void;onFinished:()=>void}){
 const [running,setRunning]=useState(false),[done,setDone]=useState(false);
 const [settings,setSettings]=useState<Record<string,EvaluationSettings>>(()=>Object.fromEntries(workflows.map(w=>[w.id,defaultEvaluationSettings()])));
 const [messages,setMessages]=useState<string[]>([]),[progress,setProgress]=useState("");
 const stop=useRef(false),mounted=useRef(true);
 useEscapeClose(()=>{stop.current=true;if(running)onFinished();onClose()});
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true}},[]);
 const valid=workflows.every(w=>!usesLlm(w.kind)||validEvaluationSettings(settings[w.id])&&(settings[w.id].provider!=="deepseek"||deepseekStatus?.ready===true));
 const log=(s:string)=>{if(mounted.current)setMessages(m=>[...m,s])};
 async function run(){
  if(running||done||!valid)return;
  stop.current=false;setRunning(true);
  try{
   for(const w of workflows){
    if(stop.current){log("Stopped before the next dispatch.");break}
    const config=settings[w.id],scope=config.scope;
    const label=workflowLabel(w).name,plan=standardPlan(w,scope,config);
    const before=await client.state();
    if(!mounted.current||stop.current)break;
    if(!plan||w.scope_supported!==true||!workflowLaunchAvailable(before,w,true,false)||isBrowserWorkflow(w)&&(config.provider==="deepseek"?!before.deepseek_evaluation?.ready:browserAdmissionBlocked(before)))throw Error(label+" requires an available, upgraded verification workflow.");
    if(before.workflows.some(x=>x.managed&&x.latest&&["new","running","waiting"].includes(x.latest.status)))throw Error("Another workflow is active.");
    const prior=new Set(before.launches.filter(l=>l.workflow_id===w.id).map(l=>l.created_ms));
    setProgress("Submitting "+label);
    await client.launch(w.id,plan);
    log(label+" · submitted");
    // Match the new dispatch to its exact n8n execution. Never retry an uncertain submission.
    const deadline=Date.now()+(scope==="reduced"?10*60*1000:2*60*60*1000);
    let executionId:string|null=null,terminal=false;
    while(mounted.current&&Date.now()<deadline){
     await pause(5000);
     const state=await client.state();
     const launches=state.launches.filter(l=>l.workflow_id===w.id&&!prior.has(l.created_ms));
     if(launches.length>1)throw Error("Multiple dispatches observed for "+label+". Review executions.");
     executionId=launches[0]?.execution_id??null;
     if(launches[0]?.status==="uncertain")throw Error("Dispatch uncertain for "+label+". Review executions.");
     if(executionId){
      const run=(await client.history(w.id)).find(e=>e.id===executionId);
      if(run&&["success","error","crashed","canceled"].includes(run.status)){
       log(label+" · "+run.status+" · #"+executionId);
       if(run.status!=="success")throw Error("A run failed or was canceled. Remaining workflows were not started.");
       terminal=true;break;
      }
     }
     setProgress("Waiting for "+label+(executionId?" · #"+executionId:""));
    }
    if(!terminal)throw Error("Completion was not confirmed. Review executions before starting another batch.");
   }
  }catch(e){log(e instanceof Error?e.message:"Batch stopped. Review executions.")}
  finally{if(mounted.current){setRunning(false);setDone(true);setProgress("");onFinished()}}
 }
 return <div className="dialog-overlay"><section className="direct-dialog" role="dialog" aria-modal="true" aria-label="Run selected workflows">
  <div className="trace-title"><div><span className="eyebrow">Batch execution</span><h2>Run {workflows.length} workflows</h2></div>{!running&&<button className="secondary" onClick={onClose}>Close</button>}</div>
  <div className="dialog-content"><p>Workflows run one at a time. The batch stops if a run fails or its completion cannot be confirmed.</p>
   <ul className="batch-list">{workflows.map(w=><li key={w.id}><details><summary>{workflowLabel(w).name}<small>{usesLlm(w.kind)?(settings[w.id].provider==="deepseek"?"DeepSeek API":"TextGenHub ChatGPT")+" · ":""}{settings[w.id].scope} scope</small></summary>
    {usesLlm(w.kind)?<WorkflowRunSettings value={settings[w.id]} deepseekStatus={deepseekStatus} disabled={running||done} onChange={s=>setSettings(old=>({...old,[w.id]:s}))}/>:<label className="direct-label">Verification scope<select value={settings[w.id].scope} disabled={running||done} onChange={e=>setSettings(old=>({...old,[w.id]:{...old[w.id],scope:e.target.value as VerificationScope}}))}><option value="reduced">Reduced</option><option value="full">Full</option></select></label>}
   </details></li>)}</ul>
   <div role="status">{progress}{messages.map((m,i)=><p key={i} className="muted small">{m}</p>)}</div>
  </div>
  <div className="dialog-actions">{running?<button className="secondary" onClick={()=>{stop.current=true;setProgress("Stopping after the current run…")}}>Stop after current run</button>:done?<button className="primary" onClick={onClose}>Done</button>:<button className="primary" disabled={!valid} onClick={()=>void run()}>Start batch</button>}</div>
 </section></div>;
}
