import test from "node:test";
import assert from "node:assert/strict";
import {comparisonCounts,deploymentResult} from "../src/deploymentStatusData.ts";

test("master...development counts identical, ahead, behind and diverged histories",()=>{
  assert.deepEqual(comparisonCounts("a","a",null),{ahead:0,behind:0});
  assert.deepEqual(comparisonCounts("a","b",{status:"ahead",ahead_by:4,behind_by:0}),{ahead:4,behind:0});
  assert.deepEqual(comparisonCounts("a","b",{status:"behind",ahead_by:0,behind_by:3}),{ahead:0,behind:3});
  assert.deepEqual(comparisonCounts("a","b",{status:"diverged",ahead_by:2,behind_by:5}),{ahead:2,behind:5});
  for(const result of [null,{status:"unknown",ahead_by:0,behind_by:0},
    {status:"diverged",ahead_by:0,behind_by:1},{status:"ahead",ahead_by:0,behind_by:0}])
    assert.equal(comparisonCounts("a","b",result),null);
});

test("only completed release attempts determine deployment health",()=>{
  const run={id:1,status:"completed",conclusion:"success",updated_at:"2026-01-01"};
  const job=(name:string,conclusion:string)=>({name,status:"completed",conclusion});
  assert.equal(deploymentResult(run,[job("plan","success"),job("deploy","skipped")]),null);
  assert.equal(deploymentResult(run,[job("deploy","success")]),"success");
  assert.equal(deploymentResult({...run,conclusion:"failure"},[job("development","failure"),job("deploy","skipped")]),"failure");
  assert.equal(deploymentResult({...run,status:"in_progress"},[job("deploy","failure")]),null);
});

test("reusable deployment job names are recognized",()=>{
 const run={id:1,status:"completed",conclusion:"success",updated_at:"2026-01-01"};
 assert.equal(deploymentResult(run,[{name:"publish / deploy",status:"completed",conclusion:"success"}]),"success");
 assert.equal(deploymentResult({...run,conclusion:"failure"},[{name:"resolve",status:"completed",conclusion:"failure"}]),"failure");
});
