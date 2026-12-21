import {readFileSync,writeFileSync,existsSync} from "node:fs";
import path from "node:path";
const statePath=process.env.MOCK_PAGES_STATE;
const read=()=>JSON.parse(readFileSync(statePath,"utf8"));
const save=s=>writeFileSync(statePath,JSON.stringify(s));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"content-type":"application/json"}});
globalThis.fetch=async (input,options={})=>{
  const url=new URL(input), s=read(), method=options.method??"GET";
  if(url.hostname==="api.github.com") {
    const p=url.pathname.replace("/repos/leweex95/psyche-monitoring","");
    if(p==="/environments/github-pages")return json({deployment_branch_policy:{custom_branch_policies:true,protected_branches:false}});
    if(p==="/environments/github-pages/deployment-branch-policies")return json({total_count:1,branch_policies:[{name:"master",type:"branch"}]});
    if(p==="/actions/workflows/461664422")return json({state:s.legacyActive?"active":s.legacyDeleted?"deleted":"disabled_manually"});
    if(p==="/contents/.github/workflows/deploy-dev-preview.yml")
      return s.legacyFilePresent?json({type:"file"}):json({message:"Not Found"},404);
    if(p==="/pages")return json({build_type:"workflow"});
    if(p==="/pulls/51")return json({number:51,merged_at:"2026-01-02T00:00:00Z",
      merge_commit_sha:s.autoSha,head:{sha:"c".repeat(40)},user:{login:"author"},
      base:{ref:"master",repo:{full_name:"leweex95/psyche-monitoring"}}});
    if(p==="/issues/51/comments")return json(s.comments??[]);
    if(p==="/collaborators/maintainer/permission")return json({permission:"write",role_name:"maintain"});
    if(p==="/collaborators/outsider/permission")return json({permission:"read",role_name:"read"});
    if(p==="/rules/branches/master")return json([{type:"pull_request",parameters:{required_approving_review_count:0}},
      {type:"required_status_checks",parameters:{strict_required_status_checks_policy:true,required_status_checks:[{context:"verify"}]}},
      {type:"non_fast_forward"},{type:"deletion"}]);
    const pull=/^\/commits\/([a-f0-9]{40})\/pulls$/.exec(p);
    if(pull)return json(s.unapproved===pull[1]?[]:[{merged_at:"2026-01-01T00:00:00Z",
      number:pull[1],merge_commit_sha:pull[1],base:{ref:"master",repo:{full_name:"leweex95/psyche-monitoring"}}}]);
    if(/^\/pulls\/[a-f0-9]{40}$/.test(p))return json({number:p.split("/")[2],merged_at:"2026-01-01T00:00:00Z",merge_commit_sha:p.split("/")[2],
      head:{sha:"c".repeat(40)},user:{login:"author"},base:{ref:"master",repo:{full_name:"leweex95/psyche-monitoring"}}});
    if(/^\/pulls\/[a-f0-9]{40}\/reviews$/.test(p))return json(s.changesRequested?[{state:"CHANGES_REQUESTED",user:{login:"reviewer"}}]:[]);
    if(/^\/issues\/[a-f0-9]{40}\/comments$/.test(p))return json(s.noReview?[]:[{id:1,user:{login:"leweex95",id:74991597,type:"User"},body:"/approve-release "+"c".repeat(40),created_at:"2025-12-31T00:00:00Z",updated_at:"2025-12-31T00:00:00Z"}]);
    if(p==="/collaborators/reviewer/permission")return json({permission:"write"});
    if(/^\/commits\/[a-f0-9]{40}\/check-runs$/.test(p))return json({total_count:1,check_runs:[{
      id:10,name:"verify",head_sha:"c".repeat(40),status:"completed",conclusion:s.noCI?"failure":"success",
      app:{slug:"github-actions"},details_url:"https://github.com/leweex95/psyche-monitoring/actions/runs/99/job/10"}]});
    if(p==="/actions/runs/99")return json({id:99,path:".github/workflows/ci.yml",event:"pull_request",head_sha:"c".repeat(40),conclusion:"success"});
    if(p.startsWith("/git/ref/")) {
      const ref="refs/"+decodeURIComponent(p.slice("/git/ref/".length));
      return json({ref,object:{type:"commit",sha:s.refs[ref]}});
    }
    if(p==="/deployments" && method==="GET")return json([...s.deployments].reverse());
    if(p==="/deployments" && method==="POST") {
      const d={id:s.deployments.length+1,payload:JSON.parse(options.body).payload,statuses:[]};
      s.deployments.push(d);save(s);return json(d,201);
    }
    const match=/^\/deployments\/([0-9]+)\/statuses$/.exec(p);
    if(match) {
      const d=s.deployments.find(x=>x.id===Number(match[1]));
      if(method==="POST"){d.statuses.unshift(JSON.parse(options.body));save(s);return json(d.statuses[0],201);}
      return json(d.statuses);
    }
    throw Error("Unexpected API "+p);
  }
  if(url.hostname==="leweex95.github.io") {
    const relative=decodeURIComponent(url.pathname.replace(/^\/psyche-monitoring\//,""))||"index.html";
    const file=path.join(s.site??"missing",relative);
    return existsSync(file)?new Response(readFileSync(file)):new Response("",{status:404});
  }
  throw Error("Unexpected URL "+url);
};
