import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readdirSync,lstatSync,readFileSync} from "node:fs";
import path from "node:path";

export const LEGACY_REF = "refs/heads/feature/workflow-control-dev";
export const LEGACY_SHA = "bff21143b5f4d607beb2d2b75446889469d43f55";
export const SHA = /^[a-f0-9]{40}$/;
export function requireSha(value) {
  if (!SHA.test(value ?? "")) throw Error("Expected a full immutable commit SHA");
  return value;
}
export function trustedRef(ref, configured) {
  const allowed = configured ? JSON.parse(configured) : [LEGACY_REF];
  if (!Array.isArray(allowed) || !allowed.every(x => typeof x === "string" && x.startsWith("refs/heads/"))) throw Error("Invalid trusted ref configuration");
  if (!ref.startsWith("refs/heads/") || !allowed.includes(ref)) throw Error("Development ref is not explicitly trusted");
  return ref;
}
export function firstParent(history, sha) {
  requireSha(sha);
  const commits = execFileSync("git", ["-C", history, "rev-list", "--first-parent", "HEAD"], {encoding:"utf8"}).trim().split(/\r?\n/);
  if (!commits.includes(sha)) throw Error("Production SHA is not on the first-parent master history");
  return sha;
}
// GitHub reports the base-branch tip in merge_commit_sha for merge, squash
// and rebase merges. The caller also checks first-parent membership.
export function requireMergedPull(p,sha,repo) {
  if(!p?.merged_at || p.base?.ref!=="master" || p.base?.repo?.full_name!==repo ||
     p.merge_commit_sha!==sha || !SHA.test(p.head?.sha??"")) throw Error("Not a merged master PR tip");
  return p;
}
export function requireNoRequestedChanges(reviews) {
  const latest=new Map();
  for(const r of reviews) {
    if(!r.user?.login || !["APPROVED","CHANGES_REQUESTED","DISMISSED"].includes(r.state))continue;
    latest.set(r.user.login.toLowerCase(),r);
  }
  if([...latest.values()].some(r=>r.state==="CHANGES_REQUESTED")) throw Error("Changes requested on merged PR");
}
// GitHub comments are the auditable approval mechanism for the single-owner
// repository. The account ID is immutable; neither a bot nor a collaborator
// can approve in the owner's place. This is separate from auto-release opt-in.
export function requireOwnerApproval(comments, head, mergedAt) {
  requireSha(head);
  const merged=Date.parse(mergedAt);
  if(!Number.isFinite(merged))throw Error("Invalid PR merge time");
  let approved=false;
  for(const c of [...comments].sort((a,b)=>a.id-b.id)) {
    if(c.user?.type!=="User" || c.user.id!==74991597 ||
       c.user.login?.toLowerCase()!=="leweex95" ||
       !Number.isInteger(c.id) || !Number.isFinite(Date.parse(c.created_at)) ||
       Date.parse(c.created_at)>=merged || c.updated_at!==c.created_at)continue;
    const match=/^\/(approve|revoke)-release ([a-f0-9]{40})\s*$/.exec(c.body??"");
    if(match?.[2]===head)approved=match[1]==="approve";
  }
  if(!approved)throw Error("No SHA-bound pre-merge owner approval");
}
export function requireVerifiedCheck(checks,run,head,repo) {
  if(!checks.some(c=>c.name==="verify" && c.head_sha===head && c.status==="completed" &&
    c.conclusion==="success" && c.app?.slug==="github-actions" &&
    c.details_url?.startsWith(`https://github.com/${repo}/actions/runs/${run.id}/job/`)) ||
    run.path!==".github/workflows/ci.yml" || run.event!=="pull_request" || run.head_sha!==head ||
    run.conclusion!=="success")throw Error("PR head lacks successful dashboard CI");
}
export function requireManualRelease(event, ref) {
  if(event !== "workflow_dispatch" || ref !== "refs/heads/master")
    throw Error("Publishing requires an explicit workflow dispatch from master");
}
export function releaseOptIn(body) {
  return /^\s*[-*] \[[xX]\] Deploy to production after merge\s*$/m.test(body??"");
}
// Only an unedited, pre-merge comment from a currently authorized identity
// can authorize the exact PR head. Description edits never grant authority.
export function releaseCommand(comments, head, mergedAt, permissions, automation=[]) {
  requireSha(head);
  if(!Array.isArray(automation) || !automation.every(x=>typeof x==="string")) throw Error("Invalid release automation allowlist");
  let decision=false;
  for(const c of [...comments].sort((a,b)=>a.id-b.id)) {
    if(!c.user?.login || !c.created_at || c.created_at>=mergedAt ||
       c.updated_at!==c.created_at) continue;
    const match=/^\/(authorize|cancel)-production ([a-f0-9]{40})\s*$/.exec(c.body??"");
    if(!match || match[2]!==head) continue;
    const login=c.user.login.toLowerCase(), permission=permissions[login];
    const authorized=c.user.type==="Bot"
      ? automation.some(x=>x.toLowerCase()===login)
      : c.user.type==="User" && ["maintain","admin"].includes(permission);
    if(authorized) decision=match[1]==="authorize";
  }
  return decision;
}
export function requireMergedEvent(event,ref,p,repo) {
  if(event!=="pull_request_target" || ref!=="refs/heads/master" || !p?.merged_at ||
     p.base?.ref!=="master" || p.base?.repo?.full_name!==repo ||
     !Number.isInteger(p.number) || !SHA.test(p.merge_commit_sha??"") || !SHA.test(p.head?.sha??""))
    throw Error("Expected a merged master pull request");
  return p;
}
export function newerOnMaster(history, current, proposed) {
  const commits=execFileSync("git",["-C",history,"rev-list","--first-parent","HEAD"],{encoding:"utf8"}).trim().split(/\r?\n/);
  const a=commits.indexOf(requireSha(current)), b=commits.indexOf(requireSha(proposed));
  if(a<0 || b<0)throw Error("Release pins must be on first-parent master");
  return b<a;
}
export function requireForwardProduction(history,current,proposed) {
  if(current && !newerOnMaster(history,current,proposed))
    throw Error("Automatic release cannot replace an equal or newer production pin");
}
export function selectPins(mode, previous, productionSha, selected) {
  if (mode === "initialize") {
    if (previous) throw Error("Release journal already exists");
    return {production: requireSha(productionSha), development: {sha:requireSha(selected.sha), ref:selected.ref}};
  }
  if (!previous) throw Error("No release journal. Run initialize explicitly.");
  if (mode === "production" || mode === "rollback-production") return {...previous, production:requireSha(productionSha)};
  if (mode === "development") return {...previous, development:{sha:requireSha(selected.sha), ref:selected.ref}};
  throw Error("Unsupported release mode");
}
export function validateEvidence(evidence, sha) {
  if (!evidence || evidence.sha !== sha || !Array.isArray(evidence.runs) || !evidence.runs.length ||
      !evidence.runs.every(r => r.status === "success") ||
      !/^https:\/\/github\.com\/leweex95\/psyche-monitoring\/actions\/runs\/[0-9]+$/.test(evidence.url ?? "")) throw Error("Invalid synthetic benchmark evidence");
  return evidence;
}
export function publicManifest(candidate) {
  return {version:1, releaseId:candidate.releaseId, production:candidate.production,
    development:candidate.development};
}
export function assertJournalReady(previous, mode) {
  if(mode === "recover" || mode === "recover-previous") {
    if(!previous) throw Error("No journal entry to recover");
    return;
  }
  if(previous && !previous.success) throw Error("Unfinished release journal. Run recover before publishing.");
}
export function assertUnchanged(previousId, current) {
  if((current?.id ?? null) !== previousId) throw Error("Journal changed during build");
}
export function requireMasterRules(rules) {
  const review=rules.find(r=>r.type==="pull_request" && Number.isInteger(r.parameters?.required_approving_review_count) && r.parameters.required_approving_review_count>=0);
  const checks=rules.some(r=>r.type==="required_status_checks" &&
    r.parameters?.strict_required_status_checks_policy===true &&
    r.parameters?.required_status_checks?.some(c=>c.context==="verify"));
  if(!review || !checks || !rules.some(r=>r.type==="non_fast_forward") || !rules.some(r=>r.type==="deletion"))
    throw Error("Master requires active ruleset protection for PRs, verify, force pushes and deletion");
}
export function requirePublishingSettings(environment,policies,legacy,pages) {
  if(!environment?.deployment_branch_policy?.custom_branch_policies ||
     environment.deployment_branch_policy.protected_branches || policies?.total_count!==1 ||
     policies.branch_policies?.length!==1 || policies.branch_policies[0].name!=="master" ||
     policies.branch_policies[0].type!=="branch")throw Error("github-pages must allow only the master branch");
  if(!(legacy?.absent===true || ["disabled_manually","disabled_inactivity"].includes(legacy?.state)))
    throw Error("Disable the legacy development Pages publisher first");
  if(pages?.build_type!=="workflow")throw Error("Pages must use GitHub Actions");
}
export function validateCandidate(c) {
  requireSha(c.production); requireSha(c.development?.sha);
  if (!/^refs\/heads\/[^\s]+$/.test(c.development?.ref ?? "") || !/^[0-9]+-[0-9]+$/.test(c.releaseId ?? "")) throw Error("Invalid release metadata");
  validateEvidence(c.evidence, c.development.sha);
  validateFiles(c.devFiles);
  if(!/^[0-9]+$/.test(c.devBuildRun ?? "")) throw Error("Invalid development artifact run");
  if(!/^[0-9]+$/.test(c.devArtifact ?? "")) throw Error("Invalid development artifact ID");
  validateFiles(c.prodFiles,"production");
  if(!/^[0-9]+$/.test(c.prodBuildRun ?? "")) throw Error("Invalid production artifact run");
  if(!/^[0-9]+$/.test(c.prodArtifact ?? "")) throw Error("Invalid production artifact ID");
  if (Buffer.byteLength(JSON.stringify(c)) > 60000) throw Error("Release journal payload exceeds safe size");
  return c;
}
export function releaseContents(c) {
  return {production:c.production,development:c.development,evidence:c.evidence,
    prodFiles:c.prodFiles,devFiles:c.devFiles};
}
export function validateFiles(files,environment="development") {
  if(!files || typeof files !== "object" || Array.isArray(files) || !files["index.html"] ||
     (environment==="development" && !files["ai-model-benchmark/run.json"])) throw Error("Invalid file manifest");
  for(const [name,hash] of Object.entries(files)) {
    if(!/^[A-Za-z0-9_.\/-]+$/.test(name) || name.split("/").some(s=>!s || s==="." || s==="..") ||
       (environment==="production" && (name==="release.json" || name.startsWith("dev/") || (name.startsWith("ai-model-benchmark/") && !["workflow.json","manifest.json","evidence.json","README.md","MODEL-RECOMMENDATION.md","run.json"].includes(name.slice("ai-model-benchmark/".length))))) ||
       !/^[a-f0-9]{64}$/.test(hash)) throw Error("Invalid development file entry");
  }
  return files;
}
export function fileHashes(root,environment="development") {
  const files={};
  function walk(dir,relative="") {
    for(const entry of readdirSync(dir).sort()) {
      const name=relative?relative+"/"+entry:entry, full=path.join(dir,entry), st=lstatSync(full);
      if(st.isSymbolicLink())throw Error("Symlink in development build");
      if(st.isDirectory())walk(full,name);
      else if(st.isFile())files[name]=createHash("sha256").update(readFileSync(full)).digest("hex");
      else throw Error("Unexpected development file");
    }
  }
  walk(root);
  return validateFiles(files,environment);
}
