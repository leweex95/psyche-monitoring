export const LOCAL_ORIGIN="http://127.0.0.1:8765";
export const PAGES_ORIGIN="https://leweex95.github.io";
export function monitoringApiOrigin(pageOrigin:string){
 return pageOrigin===PAGES_ORIGIN?LOCAL_ORIGIN:pageOrigin===LOCAL_ORIGIN?"":null;
}
