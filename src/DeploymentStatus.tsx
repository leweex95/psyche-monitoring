import {useCallback,useEffect,useState} from "react";
import {comparisonCounts,deploymentResult,type Comparison,type DeploymentRun,type DeploymentJob} from "./deploymentStatusData";

const repo="https://github.com/leweex95/psyche-monitoring";
const api="https://api.github.com/repos/leweex95/psyche-monitoring";
const shaPattern=/^[a-f0-9]{40}$/;
type Pins={production:string;development:{sha:string;ref:string}};
type Health={run:DeploymentRun;result:"success"|"failure"};
export function deploymentChanges(production:string,development:string,master:string,
  release:Comparison|null,dev:Comparison|null) {
  const r=comparisonCounts(production,master,release),d=comparisonCounts(master,development,dev);
  return {
    unreleased:r?.ahead??null,productionOnly:r?.behind??null,
    unmerged:d?.ahead??null,developmentBehind:d?.behind??null
  };
}
async function json(url:string) {
  const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"});
  if(!response.ok)throw Error("Status unavailable");
  return response.json();
}
async function compare(base:string,head:string):Promise<Comparison> {
  return base===head?{status:"identical",ahead_by:0,behind_by:0}:json(api+"/compare/"+base+"..."+head);
}
async function latestDeployment(workflow:string):Promise<Health|null> {
  const result=await json(api+"/actions/workflows/"+workflow+"/runs?status=completed&per_page=20");
  if(!Array.isArray(result.workflow_runs))throw Error("Invalid runs");
  const runs=(result.workflow_runs as DeploymentRun[]).filter(r=>r.status==="completed")
    .sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||b.id-a.id);
  for(const run of runs) {
    const response=await json(api+"/actions/runs/"+Number(run.id)+"/jobs?per_page=100");
    if(!Array.isArray(response.jobs)||response.total_count>100)throw Error("Invalid jobs");
    const outcome=deploymentResult(run,response.jobs as DeploymentJob[]);
    if(outcome)return {run,result:outcome};
  }
  return null;
}
type Status={pins:Pins;master:string|null;changes:ReturnType<typeof deploymentChanges>|null;
  health:Health|null;devHealth:Health|null;runsAvailable:boolean};
export function DeploymentStatus({collapsed=false,onExpand}:{collapsed?:boolean;onExpand?:()=>void}) {
  const [status,setStatus]=useState<Status|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const refresh=useCallback(async()=>{
    if(window.location.origin!=="https://leweex95.github.io"){setError(true);return;}
    setLoading(true);setError(false);
    try {
      const pins:Pins=await json("/psyche-monitoring/release.json");
      if(!shaPattern.test(pins.production)||!shaPattern.test(pins.development?.sha))throw Error("Invalid pins");
      let master:string|null=null,changes:Status["changes"]=null,health:Health|null=null,devHealth:Health|null=null,runsAvailable=false;
      try {
        const commit=await json(api+"/commits/master");
        if(!shaPattern.test(commit.sha))throw Error("Invalid master");
        const masterSha:string=commit.sha;
        master=masterSha;
        const [release,dev]=await Promise.all([
          compare(pins.production,masterSha).catch(()=>null),compare(masterSha,pins.development.sha).catch(()=>null)]);
        changes=deploymentChanges(pins.production,pins.development.sha,masterSha,release,dev);
      } catch { /* Keep published pins visible when GitHub is unavailable. */ }
      try {
        [health,devHealth]=await Promise.all([latestDeployment("deploy.yml"),latestDeployment("deploy-dev.yml")]);
        runsAvailable=true;
      } catch { /* GitHub API may be rate limited or unavailable. */ }
      setStatus({pins,master,changes,health,devHealth,runsAvailable});
    } catch {setError(true);}
    finally {setLoading(false);}
  },[]);
  useEffect(()=>{
    // Public repository metadata only, and only on the hosted development page.
    if(window.location.origin!=="https://leweex95.github.io")return;
    void refresh();
    const timer=window.setInterval(()=>void refresh(),600000);
    return()=>window.clearInterval(timer);
  },[refresh]);
  const sha=(s:string)=> <a href={repo+"/commit/"+s} target="_blank" rel="noreferrer"><code>{s.slice(0,12)}</code></a>;
  const mismatch=!!status&&status.pins.production!==status.pins.development.sha;
  if(collapsed)return <button type="button" className={"deployment-indicator"+(mismatch?" deployment-mismatch":"")} onClick={onExpand} title={mismatch?"Dev / prod mismatch - expand navigation for deployment status":"Expand navigation for deployment status"} aria-label={mismatch?"Dev / prod mismatch. Expand navigation for deployment status":"Expand navigation for deployment status"}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v5m0 3v1"/></svg>
  </button>;
  return <details className={"deployment-status"+(mismatch?" deployment-mismatch":"")}>
    <summary>Deployment status {mismatch?"· Dev / prod mismatch":""}</summary>
    <div className="deployment-status-body">
      {mismatch&&<p>Review for the next production deployment.</p>}
      {status?<><dl>
        <div><dt>Production deployed</dt><dd>{sha(status.pins.production)}</dd></div>
        <div><dt>Current master</dt><dd>{status.master?sha(status.master):"Unavailable"}</dd></div>
        <div><dt>Development deployed</dt><dd>{sha(status.pins.development.sha)} · {status.pins.development.ref}</dd></div>
      </dl>
      <p>{status.changes?.unreleased==null?"Release comparison unavailable.":status.changes.productionOnly?
        `Production and master diverged · ${status.changes.unreleased} commits only on master, ${status.changes.productionOnly} only in production.`:
        status.changes.unreleased+" merged commits awaiting production."}</p>
      <p>{status.changes?.unmerged==null?"Development comparison unavailable.":
        <>{status.changes.unmerged?status.changes.unmerged+" development commits are not on master.":"Development has no commits outside master."}
        {!!status.changes.developmentBehind&&` Development is missing ${status.changes.developmentBehind} master commits.`}</>}</p>
      {status.runsAvailable&&status.devHealth&&<p>DEV deployment {status.devHealth.result==="failure"?"failed or was interrupted":"succeeded"} · <a href={repo+"/actions/runs/"+Number(status.devHealth.run.id)} target="_blank" rel="noreferrer">DEV run #{Number(status.devHealth.run.id)}</a></p>}
      <p>{!status.runsAvailable?"Deployment run history unavailable.":status.health?
        <>{status.health.result==="failure"?"Latest PROD deployment failed or was interrupted":"Latest PROD deployment succeeded"} · <a href={repo+"/actions/runs/"+Number(status.health.run.id)} target="_blank" rel="noreferrer">Run #{Number(status.health.run.id)}</a> · {new Date(status.health.run.updated_at).toLocaleString()}</>:"No completed deployment in the latest 20 runs."}</p>
      </>:<p>{error?"Published release status unavailable.":window.location.origin!=="https://leweex95.github.io"?"Release status is available on hosted development.":"Loading release status…"}</p>}
      {error&&status&&<p role="status">Refresh failed. Showing the previous result.</p>}
      <button className="text-button" disabled={loading} onClick={()=>void refresh()}>{loading?"Refreshing…":"Refresh status"}</button>
    </div>
  </details>;
}
