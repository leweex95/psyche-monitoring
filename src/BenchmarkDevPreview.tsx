import {useEffect,useMemo,useState} from "react";
import "./benchmark-preview.css";
import {dashboardBase} from "./dashboardRoutes";

type Node={name:string;type:string;position:[number,number]};
type Flow={nodes:Node[];connections:Record<string,{main?:{node:string}[][]}>};
type Evidence={scenario:string;status:string;probes:number;portfolio:{decision:{recommended_profile:string|null};profiles:{profile_id:string;quality:number|null;reliability:number|null;p95_ms:number|null;cost_per_pass_usd:number|null;eligible:boolean}[]}};
type Run={sha:string};
type Recorded={evidence_type:string;runs:Evidence[]};
const asset=(name:string)=>dashboardBase(window.location.pathname)+"ai-model-benchmark/"+name;
const label=(type:string)=>type.split(".").at(-1)??type;

export function BenchmarkDevPreview(){
 const [flow,setFlow]=useState<Flow|null>(null),[run,setRun]=useState<Run|null>(null),[recorded,setRecorded]=useState<Recorded|null>(null),[error,setError]=useState(""),[selected,setSelected]=useState("");
 useEffect(()=>{let alive=true;
  fetch(asset("workflow.json")).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(alive)setFlow(v as Flow)}).catch(()=>{if(alive)setError("Workflow unavailable.")});
  fetch(asset("manifest.json")).then(r=>r.ok?r.json():null).then(v=>{if(alive)setRun(v as Run|null)}).catch(()=>{});
  fetch(asset("evidence.json")).then(r=>r.ok?r.json():null).then(v=>{if(alive)setRecorded(v as Recorded|null)}).catch(()=>{});
  return()=>{alive=false};
 },[]);
 const graph=useMemo(()=>{
  const nodes=flow?.nodes.filter(n=>!n.type.endsWith("stickyNote"))??[];
  const byName=new Map(nodes.map(n=>[n.name,n]));
  const edges=Object.entries(flow?.connections??{}).flatMap(([from,c])=>(c.main??[]).flatMap(out=>out.map(e=>({from,to:e.node})))).filter(e=>byName.has(e.from)&&byName.has(e.to));
  const xs=nodes.map(n=>n.position[0]),ys=nodes.map(n=>n.position[1]);
  return {nodes,byName,edges,box:nodes.length?[Math.min(...xs)-50,Math.min(...ys)-70,Math.max(...xs)-Math.min(...xs)+220,Math.max(...ys)-Math.min(...ys)+230]:[0,0,100,100]};
 },[flow]);
 const chosen=graph.byName.get(selected);
 const first=recorded?.runs.find(r=>r.scenario==="all_profiles");
 return <main className="bench-preview">
  <header><span className="bench-kicker">PSYCHE · PORTFOLIO DEMO</span><h1>AI Model Benchmark</h1>
   <p>Compare model profiles on identical support-triage tasks and select a profile using quality, reliability, latency and estimated cost.</p>
   <div className="bench-actions"><a className="bench-primary" href={asset("workflow.json")} download="ai-model-benchmark.json">Download n8n workflow</a>
    <a href="http://127.0.0.1:5689/workflow/PsycheBenchDev1" target="_blank" rel="noreferrer">Open local n8n editor ↗</a>
    <a href={asset("evidence.json")} target="_blank" rel="noreferrer">Recorded evidence ↗</a>
    <a href={asset("README.md")} target="_blank" rel="noreferrer">Configuration guide ↗</a>
    <a href={asset("MODEL-RECOMMENDATION.md")} target="_blank" rel="noreferrer">Recommendation ↗</a></div>
   <small>Simulated inference, latency, token usage and prices. These results do not measure production performance.</small>
   <small>Source revision {run?.sha.slice(0,8)??"unavailable"}. Import the downloaded JSON into n8n, edit Experiment Configuration, then run Manual Benchmark.</small>
  </header>
  <section><h2>Workflow canvas</h2><p>Select a node to inspect its role and node type.</p>
   {error&&<p role="alert">{error}</p>}
   {flow&&<div className="bench-canvas"><svg viewBox={graph.box.join(" ")} role="img" aria-label="AI Model Benchmark workflow graph">
    {graph.edges.map((e,i)=>{const a=graph.byName.get(e.from)!,b=graph.byName.get(e.to)!;const [x,y]=a.position,[tx,ty]=b.position;
     const sx=x+100,sy=y+40,ex=tx,ey=ty+40,mid=(sx+ex)/2;
     return <path key={i} d={ex>sx?`M ${sx} ${sy} C ${mid} ${sy}, ${mid} ${ey}, ${ex} ${ey}`:`M ${sx} ${sy} C ${sx+80} ${sy+110}, ${ex-80} ${ey+110}, ${ex} ${ey}`} className="bench-edge"/>})}
    {graph.nodes.map(n=><g key={n.name} transform={`translate(${n.position[0]},${n.position[1]})`} onClick={()=>setSelected(n.name)} tabIndex={0} role="button" aria-label={n.name} onKeyDown={e=>{if(e.key==="Enter"||e.key===" ")setSelected(n.name)}}>
     <rect width="100" height="80" rx="14" className={selected===n.name?"bench-node selected":"bench-node"}/>
     <text x="50" y="46" textAnchor="middle" className="bench-icon">{label(n.type)==="code"?"{ }":label(n.type)==="if"?"IF":label(n.type)==="splitInBatches"?"↻":"●"}</text>
     <text x="50" y="105" textAnchor="middle" className="bench-node-label">{n.name.length>22?n.name.slice(0,21)+"…":n.name}</text>
    </g>)}
   </svg></div>}
   <div className="bench-detail">{chosen?<><strong>{chosen.name}</strong> · {label(chosen.type)}</>:"Choose a node to inspect it."}</div>
  </section>
  <section><h2>Recorded synthetic execution</h2>
   {first?<><p>n8n completed {first.probes} synthetic probes. Recommended profile <strong>{first.portfolio.decision.recommended_profile??"None"}</strong>.</p>
    <div className="bench-table"><table><thead><tr><th>Profile</th><th>Quality</th><th>Reliability</th><th>p95</th><th>Cost / pass</th><th>Eligible</th></tr></thead>
    <tbody>{first.portfolio.profiles.map(p=><tr key={p.profile_id}><th>{p.profile_id}</th><td>{p.quality===null?"—":(p.quality*100).toFixed(1)+"%"}</td><td>{p.reliability===null?"—":(p.reliability*100).toFixed(1)+"%"}</td><td>{p.p95_ms??"—"} ms</td><td>{p.cost_per_pass_usd===null?"—":"$"+p.cost_per_pass_usd.toFixed(7)}</td><td>{p.eligible?"Yes":"No"}</td></tr>)}</tbody></table></div>
    <small>Recorded n8n execution evidence. Values are synthetic.</small></>:<p>Recorded execution evidence is unavailable.</p>}
  </section>
 </main>;
}
