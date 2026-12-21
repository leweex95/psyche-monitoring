import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {isLocalOperator} from "./local";
import {DirectConsole} from "./DirectConsole";
import {BenchmarkDevPreview} from "./BenchmarkDevPreview";
import {PublicProduct} from "./ProductWorkspace";
import "./style.css";
import "./product-workspace.css";

function PublicWorkspace(){
 const [hash,setHash]=useState(window.location.hash);
 useEffect(()=>{
  const update=()=>setHash(window.location.hash);
  window.addEventListener("hashchange",update);
  return()=>window.removeEventListener("hashchange",update);
 },[]);
 if(hash==="#/ai-model-benchmark"&&window.location.pathname.startsWith("/psyche-monitoring/dev/"))
  return <><a className="bench-back" href="#/">← Product workspace</a><BenchmarkDevPreview/></>;
 return <PublicProduct benchmark={()=>{window.location.hash="/ai-model-benchmark"}}/>;
}

createRoot(document.getElementById("root")!).render(
 <React.StrictMode>{isLocalOperator()?<DirectConsole/>:<PublicWorkspace/>}</React.StrictMode>
);
