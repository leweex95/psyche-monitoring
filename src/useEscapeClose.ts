import {useEffect,useRef} from "react";

// Custom dialogs do not receive the browser's native cancel event.
const openDialogs:symbol[]=[];
export function useEscapeClose(onClose:()=>void){
 const close=useRef(onClose);
 close.current=onClose;
 useEffect(()=>{
  const id=Symbol();
  openDialogs.push(id);
  const handle=(event:KeyboardEvent)=>{
   if(event.key!=="Escape"||event.defaultPrevented||openDialogs.at(-1)!==id||document.querySelector("dialog[open]"))return;
   event.preventDefault();
   close.current();
  };
  document.addEventListener("keydown",handle);
  return()=>{document.removeEventListener("keydown",handle);const index=openDialogs.indexOf(id);if(index>=0)openDialogs.splice(index,1)};
 },[]);
}
