import {useEffect,useState} from "react";
import type {DirectClient,EvaluationSuite} from "./direct";
export {ExecutionExplorer as GlobalOperations} from "./ExecutionExplorer";

export function EvaluationCatalog({client}:{client:DirectClient}){
 const [suites,setSuites]=useState<EvaluationSuite[]|null>(null);const [error,setError]=useState("");
 useEffect(()=>{let stopped=false;client.evaluations().then(rows=>{if(!stopped)setSuites(rows)}).catch(e=>{if(!stopped)setError(e instanceof Error?e.message:"Evaluation catalog unavailable")});return()=>{stopped=true}},[client]);
 return <section className="panel"><h2>Registered evaluation suites</h2><p className="muted small">Engine capabilities, not installed n8n workflows or observed results. Live capability never grants execution authorization.</p>
 {error?<p role="alert" className="direct-notice">Catalog unavailable. Check the local monitor connection and reopen this view to retry. {error}</p>:suites===null?<p className="direct-empty muted">Loading registered suites…</p>:suites.length?<div className="table-scroll"><table aria-label="Evaluation suite catalog"><thead><tr><th>Suite</th><th>Operation</th><th>Evaluator version</th><th>Unified CLI live support</th><th>Monitoring dispatch</th></tr></thead><tbody>{suites.map(s=><tr key={s.id}><th>{s.id}</th><td>{s.operation}</td><td>{s.evaluator_version}</td><td>{s.engine_live_supported?"Supported; requires separate authorization":"Not supported"}</td><td>{s.monitor_dispatch_supported?"Native workflow available; installation and model required":"Adapter not available"}</td></tr>)}</tbody></table></div>:<p className="direct-empty muted">No registered suites returned.</p>}
 <p className="muted small">Native provider, degraded-mode safety, TextGenHub live safety, local retrieval and model evaluation workflows are managed through Workflows and Connection & settings. Registry entries without an adapter are not executable here.</p></section>;
}
