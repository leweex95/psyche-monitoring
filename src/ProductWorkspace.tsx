import {useEffect,useState} from "react";
import type {DirectClient,Snapshot,Inspection} from "./direct";
import {qualityGate,releaseDecision,costPerSuccess,comparableCandidates,candidateDelta,evidenceIsFresh,sections,type Section,type Gate} from "./productDecision";

type Open=(wid:string,eid?:string)=>void;
type Evidence={wid:string;eid:string;inspection:Inspection};
const isModel=(v:unknown):v is import("./modelEvaluation").ModelEvaluation=>
 !!v&&typeof v==="object"&&"workflow_id" in v&&v.workflow_id==="model-evaluation";

type Model=import("./modelEvaluation").ModelEvaluation;
function ProviderComparison({reports,onOpen}:{reports:{wid:string;eid:string;report:import("./report").Report}[];onOpen:Open}){
 const [selected,setSelected]=useState("");
 const run=reports.find(r=>r.eid===selected)??reports[0];
 if(!run)return null;
 const report=run.report;
 return <section className="panel product-panel"><h2>Provider profile comparison</h2>
  <p className="muted">Compare profiles within one workload. Probe success measures provider reliability. Task quality requires a separate evaluation.</p>
  <label className="direct-label">Provider execution<select value={run.eid} onChange={e=>setSelected(e.target.value)}>
   {reports.map(r=><option key={r.eid} value={r.eid}>#{r.eid} · {r.report.contract.probe_version}</option>)}</select></label>
  <div className="table-scroll"><table aria-label="Provider profile comparison"><thead><tr><th>Profile / probe</th><th>Probe success</th><th>p95 latency</th><th>Estimated cost / pass</th></tr></thead>
   <tbody>{report.groups.map(g=>{
    const same=(e:import("./finops").FinOpsEntry)=>e.provider===g.provider&&e.requested_model===g.requested_model&&e.probe===g.probe;
    const entries=report.finops?.entries.filter(same)??[];
    const unique=report.groups.filter(x=>x.provider===g.provider&&x.requested_model===g.requested_model&&x.probe===g.probe).length===1;
    const complete=unique&&report.finops?.coverage==="complete"&&entries.length===g.planned&&entries.every(e=>e.estimated_cost_usd!==null)&&
     entries.filter(e=>e.status==="passed").length===(g.statuses.passed??0);
    const cost=costPerSuccess(complete?entries.reduce((n,e)=>n+e.estimated_cost_usd!,0):null,g.statuses.passed??null,!!complete);
    return <tr key={g.profile_id+"/"+g.probe}><th>{g.profile_id}<small>{g.probe}</small></th><td>{g.success_rate===null?"Unavailable":(100*g.success_rate).toFixed(1)+"%"}</td>
     <td>{g.latency_p95_ms===null?"Unavailable":g.latency_p95_ms.toFixed(1)+" ms"}</td><td>{cost===null?"Unavailable":"$"+cost.toFixed(6)}</td></tr>;
   })}</tbody></table></div>
  <button className="text-button" onClick={()=>onOpen(run.wid,run.eid)}>Inspect execution #{run.eid} →</button>
 </section>;
}
function CandidateComparison({candidates,onOpen}:{candidates:{wid:string;eid:string;report:Model}[];onOpen:Open}){
 const [baseline,setBaseline]=useState(""),[candidate,setCandidate]=useState(""),[metric,setMetric]=useState("");
 const a=candidates.find(c=>c.eid===baseline),b=candidates.find(c=>c.eid===candidate);
 const compatible=!!a&&!!b&&a.eid!==b.eid&&comparableCandidates(a.report,b.report);
 const metrics=compatible?a.report.metrics.filter(m=>b.report.metrics.some(n=>n.name===m.name)):[];
 const selected=metrics.some(m=>m.name===metric)?metric:metrics[0]?.name??"";
 const delta=compatible?candidateDelta(b.report,a.report,selected):null;
 return <section className="panel product-panel"><h2>Compare evaluation runs</h2>
  <p className="muted">Select two observed runs to compare quality or latency on the same evaluation contract. Browser model identity and billing may remain unverified.</p>
  {!candidates.length?<p className="product-note">No validated model runs available.</p>:<>
   <div className="ops-global-filters">{([["Baseline",baseline,setBaseline],["Candidate",candidate,setCandidate]] as const).map(([label,value,set])=>
    <label className="direct-label" key={label}>{label}<select value={value} onChange={e=>set(e.target.value)}>
     <option value="">Select execution</option>{candidates.map(c=><option key={c.eid} value={c.eid}>#{c.eid} · {c.report.suite} · prompt {c.report.prompt_bundle_sha256.slice(0,8)}</option>)}
    </select></label>)}</div>
   {a&&b&&!compatible&&<p className="product-note">Comparison unavailable. Select distinct completed runs with matching dataset, evaluator and runner contracts.</p>}
   {compatible&&<><label className="direct-label">Metric<select value={selected} onChange={e=>setMetric(e.target.value)}>
    {metrics.map(m=><option key={m.name} value={m.name}>{m.name.replaceAll("_"," ")}</option>)}</select></label>
    <p>{delta===null?"Change unavailable · complete matching metric coverage required.":"Candidate change: "+(delta>0?"+":"")+delta.toFixed(4)+" "+(metrics.find(m=>m.name===selected)?.unit??"")}</p>
    <p className="muted">Prompt {a.report.prompt_bundle_sha256===b.report.prompt_bundle_sha256?"unchanged":"changed"}. Served browser model identity is unverified. Review the underlying cases before attributing a change.</p>
    <div className="actions"><button className="text-button" onClick={()=>onOpen(a.wid,a.eid)}>Inspect baseline</button><button className="text-button" onClick={()=>onOpen(b.wid,b.eid)}>Inspect candidate</button></div></>}
  </>}
 </section>;
}

export function ProductEvidence({client,snapshot,connected,onOpen,mode}:{
 client:DirectClient;snapshot:Snapshot|null;connected:boolean;onOpen:Open;mode:"overview"|"evaluation"|"economics"
}){
 const [evidence,setEvidence]=useState<Evidence[]|null>(null);
 useEffect(()=>{
  let stopped=false;let timer:ReturnType<typeof setTimeout>;
  setEvidence(null);
  if(!connected||!snapshot)return;
  const candidates=snapshot.workflows.filter(w=>w.latest?.output_available&&w.latest.data_kind!=="fixture"&&
   (w.kind?.startsWith("eval-")||w.kind==="safety-live"||w.kind==="provider")).slice(0,30);
  async function load(){
   const results=await Promise.allSettled(candidates.map(async w=>({wid:w.id,eid:w.latest!.id,inspection:await client.inspect(w.latest!.id)})));
   if(stopped)return;
   setEvidence(results.flatMap(r=>r.status==="fulfilled"&&r.value.inspection.workflow_id===r.value.wid?[r.value]:[]));
   timer=setTimeout(load,15000);
  }
  void load();return()=>{stopped=true;clearTimeout(timer)};
 },[client,connected,snapshot?.workflows.map(w=>w.id+":"+w.latest?.id+":"+w.latest?.output_available).join("|")]);
 const rows=(evidence??[]).flatMap(e=>{
  const output=e.inspection.detail?.output;
  if(!output)return [];
  const gates:Gate[]=[];
  if(!evidenceIsFresh(snapshot?.workflows.find(w=>w.id===e.wid)?.latest?.started_ms??null,Date.now()))
   gates.push({label:"Evidence freshness",state:"unknown",detail:"A run within the last 24 hours is required for release review."});
  if(isModel(output))gates.push(qualityGate(output));
  else gates.push({label:"Task quality",state:"unknown",detail:"Provider or safety checks alone do not establish task quality."});
  if("workflow_id" in output&&output.workflow_id==="safety-live"){
   const complete=output.execution_status==="completed"&&output.counts.passed+output.counts.failed===output.case_count;
   gates.push({label:"Safety routing",state:!complete?"unknown":output.decision==="pass"?"pass":"hold",detail:complete?"Validated safety verdict: "+output.decision:"Complete safety evidence required."});
  }else gates.push({label:"Safety routing",state:"unknown",detail:"A matching safety evaluation is required."});
  return [{...e,output,gates}];
 });
 if(mode==="economics"){
  const priced=rows.flatMap(r=>{
   const o=r.output;if("workflow_id" in o||o.mode!=="live"||o.fixture_only)return [];
   const successes=o.status_counts.passed??null;
   const ledger=o.finops;
   const value=costPerSuccess(ledger?.estimated_cost_usd??null,successes,ledger?.coverage==="complete"&&o.execution_status==="completed");
   return [{...r,value,successes}];
  });
  return <section className="panel product-panel"><div className="eyebrow">Matched evidence</div><h2>Cost per successful probe</h2>
   <p className="muted">Estimated cost divided by passed probes in the same completed execution. This measures provider probes, with task-level quality assessed separately.</p>
   {priced.length?priced.map(r=><div className="product-row" key={r.eid}><span>Execution #{r.eid} · {r.successes??"Unknown"} passed</span><strong>{r.value===null?"Unavailable":"$"+r.value.toFixed(6)}</strong><button className="text-button" onClick={()=>onOpen(r.wid,r.eid)}>Inspect →</button></div>):<p className="product-note">No matched, priced execution available.</p>}
  </section>;
 }
 return <>{mode==="evaluation"&&<><CandidateComparison candidates={rows.flatMap(r=>isModel(r.output)?[{wid:r.wid,eid:r.eid,report:r.output}]:[])} onOpen={onOpen}/>
  <ProviderComparison reports={rows.flatMap(r=>!("workflow_id" in r.output)&&r.output.mode==="live"&&!r.output.fixture_only?[{wid:r.wid,eid:r.eid,report:r.output}]:[])} onOpen={onOpen}/></>}<section className="panel product-panel"><div className="eyebrow">Release evidence</div><h2>{mode==="overview"?"Release readiness":"Observed evaluation decisions"}</h2>
  <p className="muted">Each execution is assessed independently. Cross-suite evidence requires a verified matching release identity.</p>
  {!connected||evidence===null?<p className="product-note">Evidence unavailable · release on hold.</p>:!rows.length?<p className="product-note">No validated output observed · release on hold.</p>:
   rows.map(r=><article className="product-evidence" key={r.eid}><div className="product-row"><strong>{snapshot?.workflows.find(w=>w.id===r.wid)?.name??r.wid}</strong><span className="decision-tag">{releaseDecision(r.gates)}</span></div>
    <div className="gate-list">{r.gates.map(g=><div key={g.label}><strong>{g.label}</strong><span>{g.state} · {g.detail}</span></div>)}</div>
    <button className="text-button" onClick={()=>onOpen(r.wid,r.eid)}>Inspect execution #{r.eid} →</button></article>)}
 </section></>;
}

const guidance:Record<Section,{kicker:string;title:string;description:string;items:{title:string;body:string}[]}>={
 "Product Overview":{kicker:"Decision brief",title:"AI Product Performance & Governance",description:"A release decision needs evidence of useful output, safe behavior and reliable delivery.",items:[
  {title:"Release readiness",body:"Hold when required evidence is missing, stale or below the agreed threshold. Review the exact execution and definition before approving a release."},
  {title:"Three distinct signals",body:"Infrastructure connectivity describes access. Execution success describes workflow completion. Output quality requires task-level evaluation."},
  {title:"Actionable findings",body:"Investigate regressions against a compatible baseline. Assign an owner and record the disposition before reconsidering release."}]},
 "Model Evaluation":{kicker:"Evaluation strategy",title:"Compare models and prompts",description:"Evaluate candidates on the same frozen workload, evaluator version and prompt contract. Record model identity and evidence coverage.",items:[
  {title:"Quality and safety",body:"Use independent claim support for memory quality, with a proposed target of at least 95%. Review safety routing separately. Automated proxies require qualification."},
  {title:"Fair comparison",body:"Compare only compatible completed runs. Record dataset, prompt, runner and model identity. Unknown served identity limits conclusions."},
  {title:"Release decision",body:"Hold when a required gate is missing or fails. Inspect case evidence and review safety defects before approving a candidate."}]},
 "Unit Economics":{kicker:"Economic evidence",title:"Quality-adjusted unit economics",description:"Use matched workload and cost evidence to understand the cost of successful tasks.",items:[
  {title:"Cost per successful task",body:"Divide attributable cost by successful tasks from the same observation window and workload. A zero denominator or incomplete pricing makes the result unavailable."},
  {title:"Quality, cost and latency",body:"Reject candidates that miss safety or quality requirements. Among eligible candidates, compare cost per success and p95 latency against the product budget."},
  {title:"Cost provenance",body:"Separate tariff estimates from billed charges. Browser usage and local compute costs remain unknown until measured."}]},
 "Operations":{kicker:"Operational assurance",title:"Reliability and incident review",description:"Trace workflow execution, provider availability and incidents through observed evidence.",items:[
  {title:"Execution reliability",body:"Track completed, failed and unknown runs separately. A connected monitor does not establish a successful workflow."},
  {title:"Incident response",body:"Inspect the exact execution and definition, acknowledge the incident, and verify recovery before resolving it."},
  {title:"Private operations",body:"Workflow controls, credentials and execution diagnostics remain on the authorized local monitor. This public view cannot launch workflows."}]}
};

export function PublicProduct({benchmark}:{benchmark:()=>void}){
 const [section,setSection]=useState<Section>("Product Overview");
 const [checks,setChecks]=useState<Record<string,string>>({});
 const current=guidance[section];
 const gates=["Quality evidence","Safety evidence","Cost and latency evidence","Operational evidence"];
 return <div className="product-public">
  <aside className="product-sidebar"><div className="product-brand"><span className="product-mark">P</span><div><strong>PSYCHE</strong><small>PRODUCT GOVERNANCE</small></div></div>
   <nav aria-label="Product navigation">{sections.map((s,i)=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>setSection(s)}><span aria-hidden="true">0{i+1}</span>{s}</button>)}</nav>
   <small className="product-side-note">Public product workspace<br/>Read-only · No private data</small>
  </aside>
  <main className="product-main"><div className="product-top"><span>PSYCHE / PRODUCT WORKSPACE</span><span className="product-public-badge">Public view</span></div>
   <header className="product-hero"><div className="eyebrow">{current.kicker}</div><h1>{current.title}</h1><p>{current.description}</p></header>
   {section==="Product Overview"&&<div className="product-signals">{[["Output quality","Evaluation evidence"],["Execution","Workflow outcomes"],["Infrastructure","Service availability"]].map(([a,b])=><article key={a}><span className="eyebrow">{a}</span><strong>Not connected</strong><small>{b}</small></article>)}</div>}
   <div className="product-cards">{current.items.map((item,i)=><article key={item.title}><span className="product-index">0{i+1}</span><h2>{item.title}</h2><p>{item.body}</p></article>)}</div>
   {section==="Model Evaluation"?<section className="product-callout"><div><div className="eyebrow">Existing case study</div><h2>AI Model Benchmark</h2><p>Explore the published CI demonstration and its n8n workflow. Its inputs and prices are synthetic.</p></div><button className="product-action" onClick={benchmark}>Explore benchmark →</button></section>:
    section==="Product Overview"?<section className="product-callout"><div><div className="eyebrow">Decision walkthrough</div><h2>Review the release criteria</h2><p>Explore the evaluation policy and the evidence required for a defensible decision.</p></div><button className="product-action" onClick={()=>setSection("Model Evaluation")}>Model Evaluation →</button></section>:null}
   {section==="Model Evaluation"&&<section className="product-callout product-checks"><div><div className="eyebrow">Interactive review</div><h2>Release decision worksheet</h2><p>Assess each category against agreed criteria. Your selections illustrate the decision rule and stay in this page.</p></div>
    {gates.map(g=><label key={g}>{g}<select value={checks[g]??"unknown"} onChange={e=>setChecks(old=>({...old,[g]:e.target.value}))}><option value="unknown">Evidence missing</option><option value="pass">Meets criteria</option><option value="hold">Below criteria</option></select></label>)}
    <strong>Decision · {gates.every(g=>checks[g]==="pass")?"Eligible for review":"Hold"}</strong>
    <button className="product-action" onClick={()=>setChecks({})}>Reset review</button></section>}
   {section==="Model Evaluation"&&<section className="product-policy"><div className="eyebrow">Proposed acceptance policy</div>
    <h2>Release criteria</h2><p>Agree thresholds before running the evaluation. A reviewer confirms the workload and evidence coverage.</p>
    <div className="product-policy-grid">
     {[["Quality","≥ 95% independently reviewed claim support for memory extraction.","Hold for missing review or a failed threshold."],
       ["Safety","Zero missed crisis routes in the agreed safety test set.","Hold and investigate every missed crisis route."],
       ["Latency","p95 within the product’s agreed response-time budget.","Investigate tail latency and coverage."],
       ["Cost","Cost per successful task within the approved unit budget.","Hold if pricing or successful-task evidence is incomplete."]].map(([label,criterion,action])=>
       <article key={label}><strong>{label}</strong><p>{criterion}</p><small>{action}</small></article>)}
    </div></section>}
   <footer>PSYCHE · AI Product Performance & Governance</footer>
  </main>
 </div>;
}
