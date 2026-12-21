import type {VerificationScope} from "./direct";

export function VerificationScopeSelect({scope,onChange,disabled=false}:{scope:VerificationScope;onChange:(scope:VerificationScope)=>void;disabled?:boolean}){
 return <fieldset disabled={disabled}><legend>Validation set</legend>
  <label className="direct-label"><select aria-label="Validation set" value={scope} onChange={e=>onChange(e.target.value as VerificationScope)}>
   <option value="reduced">Reduced verification (default)</option><option value="full">Full validation set</option>
  </select></label>
  <p className="muted small">{scope==="reduced"?"Runs a small sample with strict browser call limits. Results cover the sample only.":"Runs the complete frozen workload. Live evaluations can take a long time."}</p>
 </fieldset>;
}
