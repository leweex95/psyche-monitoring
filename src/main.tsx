import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {isMonitoringOperator} from "./local";
import {DirectConsole} from "./DirectConsole";
import {BenchmarkDevPreview} from "./BenchmarkDevPreview";
import "./style.css";

function PrivateOnly(){return <main className="private-only"><section className="panel"><div className="eyebrow top-kicker">PSYCHE LLMOPS</div><h1>Owner monitoring dashboard</h1><p className="muted">Open this page on the Windows computer running Psyche’s loopback monitor. Its local connection is available only to this exact Pages origin; operational data is not uploaded to GitHub Pages.</p><a className="secondary" href="https://leweex95.github.io/psyche-monitoring/">Open monitoring dashboard</a></section></main>}
function DevRoute(){
 const [hash,setHash]=useState(window.location.hash);
 useEffect(()=>{const update=()=>setHash(window.location.hash);window.addEventListener("hashchange",update);return()=>window.removeEventListener("hashchange",update)},[]);
 if(hash==="#/ai-model-benchmark")return <><a className="bench-back" href="#/">← Monitoring dev</a><BenchmarkDevPreview/></>;
 return <><a className="bench-back" href="#/ai-model-benchmark">AI Model Benchmark preview →</a>{isMonitoringOperator()?<DirectConsole/>:<PrivateOnly/>}</>;
}
const dev=window.location.pathname.startsWith("/psyche-monitoring/dev/");
createRoot(document.getElementById("root")!).render(<React.StrictMode>{dev?<DevRoute/>:isMonitoringOperator()?<DirectConsole/>:<PrivateOnly/>}</React.StrictMode>);
