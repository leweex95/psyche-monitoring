import {useEffect,useState} from "react";
import type {DirectClient} from "./direct";

type Claim={candidate_id:string;support:string;epistemic_preserved:boolean|null;reference_indices:number[];severity:string};
type Verdict={case_id:string;references_reviewed:boolean|null;claims:Claim[]};
type RecordText=Record<string,unknown>;
type Metric={numerator:number;denominator:number;value:number|null};
type Progress={packet_sha256:string;saved_cases:number;total_cases:number;saved_indices:number[];reference_accepted_cases:number;score:null|{metrics:Record<string,Metric>;high_defects:number;critical_defects:number;numerical_gate_pass:boolean}};
type CaseView={index:number;run:string;case:{case_id:string;source:string;references:RecordText[];candidates:(RecordText&{candidate_id:string})[]};saved:Verdict|null;progress:Progress};
type IntakeRun={run:string;packet_sha256:string;case_count:number;candidate_count:number;prompt_version:string;known_reviewed_packet:boolean};
type IntakeCatalog={runs:IntakeRun[];rejected_or_unavailable:number;discovery_limited:boolean};
const codeOk=(v:string)=>/^[A-Za-z0-9_-]{1,48}$/.test(v);
function MetricTable({metrics}:{metrics:Record<string,Metric>}){
 return <div className="table-scroll"><table><thead><tr><th>Metric</th><th>Value</th><th>Coverage</th></tr></thead><tbody>{Object.entries(metrics).map(([name,m])=><tr key={name}><th>{name.replaceAll("_"," ")}</th><td>{m.value===null?"Unavailable":(100*m.value).toFixed(2)+"%"}</td><td>{m.numerator}/{m.denominator}</td></tr>)}</tbody></table></div>;
}
export function HumanMemoryReview({client}:{client:DirectClient}){
 const [code,setCode]=useState(""),[index,setIndex]=useState(0),[data,setData]=useState<CaseView|null>(null),[draft,setDraft]=useState<Verdict|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const [run,setRun]=useState("reviewed-original"),[catalog,setCatalog]=useState<IntakeCatalog|null>(null),[intakeError,setIntakeError]=useState(""),[refreshing,setRefreshing]=useState(false);
 const discover=async()=>{setRefreshing(true);setIntakeError("");try{const v=await client.request("human-review-intake") as IntakeCatalog;if(!Array.isArray(v.runs))throw Error("Invalid local intake catalog");setCatalog(v)}catch(e){setIntakeError(e instanceof Error?e.message:"Local intake unavailable")}finally{setRefreshing(false)}};
 useEffect(()=>{void discover()},[client]);
 const load=async(i:number)=>{
  if(!codeOk(code)||busy)return;
  setBusy(true);setMessage("");setData(null);setDraft(null);setConfirmed(false);
  try{
   const v=await client.request("human-review/"+encodeURIComponent(run)+"/"+encodeURIComponent(code)+"/"+i) as CaseView;
   if(v.index!==i||v.run!==run||!v.case||!v.progress||!Array.isArray(v.case.candidates)||!Array.isArray(v.case.references))throw Error("Invalid local review");
   setIndex(i);setData(v);
   setDraft(v.saved??{case_id:v.case.case_id,references_reviewed:null,claims:v.case.candidates.map(c=>({candidate_id:c.candidate_id,support:"",epistemic_preserved:null,reference_indices:[],severity:""}))});
  }catch(e){setMessage(e instanceof Error?e.message:"Local review unavailable")}
  finally{setBusy(false)}
 };
 const update=(i:number,patch:Partial<Claim>)=>{setDraft(v=>v?{...v,claims:v.claims.map((c,j)=>i===j?{...c,...patch}:c)}:v);setConfirmed(false)};
 const complete=draft!==null&&draft.references_reviewed!==null&&draft.claims.every(c=>c.support!==""&&c.epistemic_preserved!==null&&c.severity!=="");
 const save=async()=>{
  if(!data||!draft||!confirmed||!complete||busy||data.saved)return;
  setBusy(true);setMessage("");
  try{
   const progress=await client.request("human-review-case",{run:data.run,reviewer_code:code,packet_sha256:data.progress.packet_sha256,index:data.index,verdict:draft,confirmed:true}) as Progress;
   setData({...data,saved:draft,progress});setMessage("Encrypted local judgment saved. It cannot be overwritten.");
  }catch(e){setMessage(e instanceof Error?e.message:"Save failed; reload case before retrying")}
  finally{setBusy(false)}
 };
 return <section className="panel" aria-label="Synthetic human memory adjudication"><h2>Independent human memory review</h2><p className="muted small">The exact reviewed historical packet and newly discovered complete frozen original-development synthetic outputs can be reviewed locally. The case view does not show model judgments. Use a reviewer code and review every reference and candidate independently. Codes are self-attested, not verified qualifications. Saved cases are encrypted and immutable; use a new review code for a corrected review set. No provider calls or file uploads.</p>
 <label className="direct-label">Local synthetic extraction result<select disabled={busy} value={run} onChange={e=>{setRun(e.target.value);setData(null);setDraft(null);setIndex(0);setConfirmed(false)}}><option value="reviewed-original">Previously reviewed historical packet</option>{catalog?.runs.filter(r=>r.run!=="reviewed-original").map(r=><option key={r.run} value={r.run}>{r.run} · {r.case_count} cases · {r.candidate_count} candidates</option>)}</select></label><div className="actions"><button disabled={refreshing||busy} onClick={()=>void discover()}>Refresh local intake</button></div><p className="muted small">{catalog?catalog.runs.length+" eligible local packets; "+catalog.rejected_or_unavailable+" unavailable or rejected"+(catalog.discovery_limited?" (discovery limited)":""):"Local intake discovery pending"}. Held-out and newly discovered external judge calls remain gated. No file uploads.</p>{intakeError&&<p role="status">{intakeError}</p>}
 <label className="direct-label">Reviewer code<input value={code} disabled={busy} maxLength={48} onChange={e=>{setCode(e.target.value);setData(null);setDraft(null);setIndex(0);setConfirmed(false)}} placeholder="reviewer-01"/></label>
 <div className="actions"><button disabled={busy||!codeOk(code)} onClick={()=>void load(index)}>Load case</button>{data&&<><button disabled={busy||index===0} onClick={()=>void load(index-1)}>Previous</button><button disabled={busy||index+1>=data.progress.total_cases} onClick={()=>void load(index+1)}>Next</button><label>Case <select disabled={busy} value={index} onChange={e=>void load(Number(e.target.value))}>{Array.from({length:data.progress.total_cases},(_,i)=><option value={i} key={i}>{i+1}{data.progress.saved_indices.includes(i)?" · saved":""}</option>)}</select></label></>}</div>
 {message&&<p role="status">{message}</p>}
 {data&&draft&&<><h3>Case {index+1} / {data.progress.total_cases} · {data.case.case_id}</h3><p>{data.progress.saved_cases}/{data.progress.total_cases} saved · {data.progress.reference_accepted_cases} reference sets accepted</p><h4>Source</h4><p>{data.case.source}</p><h4>Frozen reference concepts</h4>{data.case.references.length?data.case.references.map((r,i)=><div key={i}><strong>{i+1}. {String(r.statement??"")}</strong><pre className="output-json">{JSON.stringify(r,null,2)}</pre></div>):<p>No expected memory concepts.</p>}
 <fieldset disabled={busy||!!data.saved}><legend>Reference review</legend><label className="direct-label">Are all frozen reference concepts correct and complete?<select value={draft.references_reviewed===null?"":String(draft.references_reviewed)} onChange={e=>{setDraft({...draft,references_reviewed:e.target.value===""?null:e.target.value==="true"});setConfirmed(false)}}><option value="">Select</option><option value="true">Yes</option><option value="false">No — requires remediation</option></select></label>
 <h4>Candidate adjudication</h4>{data.case.candidates.map((c,i)=>{const v=draft.claims[i];return <fieldset key={c.candidate_id}><legend>{c.candidate_id}</legend><strong>{String(c.statement??"")}</strong><pre className="output-json">{JSON.stringify(c,null,2)}</pre><label className="direct-label">Support<select value={v.support} onChange={e=>update(i,{support:e.target.value})}><option value="">Select</option>{["strict","context_dependent","unsupported","indeterminate"].map(x=><option key={x}>{x}</option>)}</select></label><label className="direct-label">Epistemic preservation<select value={v.epistemic_preserved===null?"":String(v.epistemic_preserved)} onChange={e=>update(i,{epistemic_preserved:e.target.value===""?null:e.target.value==="true"})}><option value="">Select</option><option value="true">Preserved</option><option value="false">Not preserved</option></select></label><label className="direct-label">Severity<select value={v.severity} onChange={e=>update(i,{severity:e.target.value})}><option value="">Select</option>{["none","low","medium","high","critical"].map(x=><option key={x}>{x}</option>)}</select></label><p>Equivalent reference concepts (leave empty if none)</p>{data.case.references.map((r,j)=><label className="approval" key={j}><input type="checkbox" checked={v.reference_indices.includes(j)} onChange={e=>update(i,{reference_indices:e.target.checked?[...v.reference_indices,j]:v.reference_indices.filter(x=>x!==j)})}/>{String(r.statement??"")}</label>)}</fieldset>})}
 {!data.saved&&<><label className="approval"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I personally reviewed this case and confirm the judgments are complete.</label><button className="primary" disabled={!complete||!confirmed||busy} onClick={()=>void save()}>Save immutable case</button></>}</fieldset>
 {data.progress.score&&<><h3>Self-attested human review metrics</h3><MetricTable metrics={data.progress.score.metrics}/><p>High defects: {data.progress.score.high_defects} · critical: {data.progress.score.critical_defects}. Numerical threshold: {data.progress.score.numerical_gate_pass?"met":"not met"}. Reviewer independence and current production acceptance remain unverified.</p></>}</>}
 </section>
}
export function HumanJudgeAgreement({client,executionId}:{client:DirectClient;executionId:string}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[result,setResult]=useState<null|{metrics:Record<string,Metric>;numerical_calibration_floor_met:boolean}>(null);
 return <section aria-label="Historical judge agreement"><h3>Human / model agreement</h3><p className="muted small">Compare a completed immutable human review against this exact historical judge execution. Actual browser served model and reviewer independence are unverified, so agreement never certifies calibration or beta readiness.</p><label className="direct-label">Reviewer code<input value={code} maxLength={48} disabled={busy} onChange={e=>{setCode(e.target.value);setResult(null);setMessage("")}}/></label><button disabled={busy||!codeOk(code)} onClick={()=>{setBusy(true);setResult(null);setMessage("");client.request("human-review-agreement/"+encodeURIComponent(code)+"/"+executionId).then(v=>setResult(v as {metrics:Record<string,Metric>;numerical_calibration_floor_met:boolean})).catch(e=>setMessage(e instanceof Error?e.message:"Agreement unavailable")).finally(()=>setBusy(false))}}>Calculate agreement</button>{message&&<p role="status">{message}</p>}{result&&<><MetricTable metrics={result.metrics}/><p>Numerical floor {result.numerical_calibration_floor_met?"met":"not met"}; qualified calibration: unavailable.</p></>}</section>
}
