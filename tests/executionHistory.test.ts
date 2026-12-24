import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseInspection,parseOperations} from "../src/direct.ts";
import {defaultExecutionFilters,evaluationOutcome,filterHistory,executionDuration,workflowDisplay} from "../src/operations.ts";

const fixtures=JSON.parse(readFileSync(new URL("./fixtures/execution-history-contract.json",import.meta.url),"utf8"));
const rows=fixtures.map((f:{summary:unknown})=>f.summary);
const operations=()=>parseOperations({schema_version:1,connected:true,last_sync_ms:1760000000000,
 discovery_limited:false,history_limit:1000,history_at_capacity:false,executions:rows,daily_acceptance:{invalid:true}});
test("backend projections preserve runtime, outcome and evidence independently",()=>{
 const data=operations();
 assert.equal(data.daily_acceptance,null);
 const byId=new Map(data.executions.map(r=>[r.id,r]));
 assert.equal(byId.get("46")?.status,"success");
 assert.equal(evaluationOutcome(byId.get("46")!),"inconclusive");
 assert.equal(byId.get("45")?.status,"crashed");
 assert.equal(evaluationOutcome(byId.get("45")!),"unavailable");
 assert.equal(evaluationOutcome(byId.get("53")!),"attention_required");
 assert.equal(evaluationOutcome(byId.get("54")!),"pass");
 for(const f of fixtures){
  const inspection=parseInspection(f.inspection,f.summary.id);
  assert.equal(inspection.status,byId.get(inspection.id)?.status);
  if(inspection.id==="46"){
   assert.equal(inspection.detail?.model_evaluation_progress?.execution_status??inspection.detail?.output?.["execution_status"],"incomplete");
   const iterations=inspection.detail?.node_iterations?.find(n=>n.total===22);
   assert.ok(iterations?.truncated);assert.equal(iterations.iterations.length,20);
  }
  if(inspection.id==="45")assert.ok(inspection.detail?.nodes.some(n=>n.status==="failed"));
  if(["53","54"].includes(inspection.id))assert.equal(inspection.detail?.daily_provider?.execution_id,inspection.id);
 }
});
test("independent filters include retained workflows absent from inventory",()=>{
 const data=operations();
 assert.equal(workflowDisplay(undefined,"removed"),"Historical workflow removed");
 assert.deepEqual(filterHistory(data.executions,{...defaultExecutionFilters,status:"success",outcome:"pass"},[],1760000000000).map(r=>r.id),["54"]);
 assert.deepEqual(filterHistory(data.executions,{...defaultExecutionFilters,workflow:"conversation-id",outcome:"unavailable"},[],1760000000000).map(r=>r.id),["45"]);
 assert.equal(executionDuration(data.executions[0]),"1s");
});
test("daily identity mismatch leaves output unavailable without discarding runtime metadata",()=>{
 const fixture=structuredClone(fixtures.find((f:{summary:{id:string}})=>f.summary.id==="54"));
 fixture.inspection.detail.daily_provider.execution_id="53";
 const parsed=parseInspection(fixture.inspection,"54");
 assert.equal(parsed.status,"success");assert.equal(parsed.detail?.daily_provider,null);
 assert.equal(parsed.detail?.output_state,"invalid");
});
