export function CloseButton({onClick,disabled=false,label="Close"}:{onClick:()=>void;disabled?:boolean;label?:string}){
 return <button type="button" className="close-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
 </button>;
}
