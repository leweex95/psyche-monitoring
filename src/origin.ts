export const LOCAL_ORIGIN="http://127.0.0.1:8765";
export const PAGES_ORIGIN="https://leweex95.github.io";
export function monitoringApiOrigin(pageOrigin:string){
 return pageOrigin===PAGES_ORIGIN?LOCAL_ORIGIN:pageOrigin===LOCAL_ORIGIN?"":null;
}

// n8n advertises localhost for its editor. Browser sessions are host-specific.
// Keep API traffic on the validated loopback address used by the monitor.
export function n8nEditorOrigin(endpoint:string){
 const match=/^http:\/\/127\.0\.0\.1:([0-9]{1,5})$/.exec(endpoint);
 if(!match||Number(match[1])<1||Number(match[1])>65535)throw Error("Invalid n8n loopback endpoint");
 return "http://localhost:"+match[1];
}
