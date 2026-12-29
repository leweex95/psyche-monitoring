import "./monitor-status-help.css";
import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {isMonitoringOperator} from "./local";
import {DirectConsole} from "./DirectConsole";
import {BenchmarkDevPreview} from "./BenchmarkDevPreview";
import {dashboardBase} from "./dashboardRoutes";
import "./style.css";

function PrivateOnly(){return <main className="private-only"><section className="panel"><div className="eyebrow top-kicker">PSYCHE LLMOPS</div><h1>Owner monitoring dashboard</h1><p className="muted">Open this page on the Windows computer running Psyche’s loopback monitor. Its local connection is available only to this exact Pages origin; operational data is not uploaded to GitHub Pages.</p><a className="secondary" href="https://leweex95.github.io/psyche-monitoring/">Open monitoring dashboard</a></section></main>}
function App(){
 const base=dashboardBase(window.location.pathname);
 const detail=window.location.pathname.replace(/\/$/,"")===base+"ai-model-benchmark" || window.location.hash==="#/ai-model-benchmark";
 if(detail)return <><a className="bench-back" href={base+"model-evaluation/"}>← Model Evaluation</a><BenchmarkDevPreview/></>;
 return isMonitoringOperator()?<DirectConsole showDeploymentStatus={base.includes("/dev/")}/>:<PrivateOnly/>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
