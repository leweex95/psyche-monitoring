import {useCallback,useEffect,useState} from "react";

const repo="https://github.com/leweex95/psyche-monitoring";
const api="https://api.github.com/repos/leweex95/psyche-monitoring";
const shaPattern=/^[a-f0-9]{40}$/;
type Pins={production:string;development:{sha:string;ref:string}};
type Run={id:number;conclusion:string|null;status:string;html_url:string;updated_at:string};
type Comparison={status:string;ahead_by:number;behind_by:number};
export function deploymentChanges(production:string,development:string,master:string,
  release:Comparison,dev:Comparison) {
  return {
    unreleased:production===master?0:release.status==="ahead"?release.ahead_by:null,
    unmerged:development===master?0:dev.status==="behind"||dev.status==="diverged"?dev.behind_by:0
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
type Status={pins:Pins;master:string|null;changes:ReturnType<typeof deploymentChanges>|null;
  failure:Run|null;runsAvailable:boolean};
export function DeploymentStatus() {
  const [status,setStatus]=useState<Status|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState(false);
  const refresh=useCallback(async()=>{
    if(window.location.origin!=="https://leweex95.github.io"){setError(true);return;}
    setLoading(true);setError(false);
    try {
      const pins:Pins=await json("/psyche-monitoring/release.json");
      if(!shaPattern.test(pins.production)||!shaPattern.test(pins.development?.sha))throw Error("Invalid pins");
      let master:string|null=null,changes:Status["changes"]=null,failure:Run|null=null,runsAvailable=false;
      try {
        const commit=await json(api+"/commits/master");
        if(!shaPattern.test(commit.sha))throw Error("Invalid master");
        master=commit.sha;
        const [release,dev]=await Promise.all([compare(pins.production,master!),compare(pins.development.sha,master!)]);
        changes=deploymentChanges(pins.production,pins.development.sha,master!,release,dev);
      } catch { /* Keep published pins visible when GitHub is unavailable. */ }
      try {
        const result=await json(api+"/actions/workflows/deploy.yml/runs?per_page=20");
        if(!Array.isArray(result.workflow_runs))throw Error("Invalid runs");
        failure=(result.workflow_runs as Run[]).find(r=>["failure","timed_out","cancelled","action_required"].includes(r.conclusion??""))??null;
        runsAvailable=true;
      } catch { /* GitHub API may be rate limited or unavailable. */ }
      setStatus({pins,master,changes,failure,runsAvailable});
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
  return <details className="panel deployment-status" open>
    <summary>Deployment status {status?.changes?.unreleased?"· "+status.changes.unreleased+" commits awaiting production":""}</summary>
    <div className="deployment-status-body">
      {status?<><dl>
        <div><dt>Production deployed</dt><dd>{sha(status.pins.production)}</dd></div>
        <div><dt>Current master</dt><dd>{status.master?sha(status.master):"Unavailable"}</dd></div>
        <div><dt>Development deployed</dt><dd>{sha(status.pins.development.sha)} · {status.pins.development.ref}</dd></div>
      </dl>
      <p>{status.changes?status.changes.unreleased===null?"Production and master histories differ.":status.changes.unreleased+" merged commits awaiting production.":"Release comparison unavailable."}</p>
      <p>{status.changes?status.changes.unmerged?status.changes.unmerged+" development commits are not on master.":"Development has no commits outside master.":"Development comparison unavailable."}</p>
      <p>{!status.runsAvailable?"Deployment run history unavailable.":status.failure?
        <>Recent failed or cancelled deployment run · <a href={repo+"/actions/runs/"+Number(status.failure.id)} target="_blank" rel="noreferrer">Run #{Number(status.failure.id)}</a> · {new Date(status.failure.updated_at).toLocaleString()}</>:"No failed or cancelled runs in the latest 20."}</p>
      </>:<p>{error?"Published release status unavailable.":window.location.origin!=="https://leweex95.github.io"?"Release status is available on hosted development.":"Loading release status…"}</p>}
      {error&&status&&<p role="status">Refresh failed. Showing the previous result.</p>}
      <button className="text-button" disabled={loading} onClick={()=>void refresh()}>{loading?"Refreshing…":"Refresh status"}</button>
    </div>
  </details>;
}
