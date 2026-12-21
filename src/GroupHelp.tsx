import {useEffect,useId,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";

export function GroupHelp({text}:{text:string}){
 const anchor=useRef<HTMLButtonElement>(null),tip=useRef<HTMLSpanElement>(null);
 const [hover,setHover]=useState(false),[focus,setFocus]=useState(false);
 const [position,setPosition]=useState({left:0,top:0});
 const id=useId(),open=hover||focus;
 useLayoutEffect(()=>{
  if(!open)return;
  function place(){
   if(!anchor.current||!tip.current)return;
   const a=anchor.current.getBoundingClientRect(),t=tip.current.getBoundingClientRect();
   const left=Math.max(8,Math.min(a.left+a.width/2-t.width/2,window.innerWidth-t.width-8));
   const above=a.top-t.height-8;
   setPosition({left,top:above>=8?above:Math.min(a.bottom+8,window.innerHeight-t.height-8)});
  }
  place();window.addEventListener("resize",place);window.addEventListener("scroll",place,true);
  return()=>{window.removeEventListener("resize",place);window.removeEventListener("scroll",place,true)};
 },[open,text]);
 useEffect(()=>{
  if(!open)return;
  const close=(e:KeyboardEvent)=>{if(e.key==="Escape"){setHover(false);setFocus(false)}};
  window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);
 },[open]);
 return <><button ref={anchor} type="button" className="group-help-button" aria-label="About this group"
  aria-describedby={open?id:undefined} onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
  onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}>
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></svg>
 </button>{open&&createPortal(<span ref={tip} id={id} role="tooltip" className="group-tooltip" style={position}>{text}</span>,document.body)}</>;
}
