import {test} from "node:test";
import assert from "node:assert/strict";
import {outcomeDays,outcomeOf,withinWindow} from "../src/overviewData.ts";
import type {Execution,Workflow} from "../src/direct.ts";
const day=86400000,now=Date.parse("2026-12-21T12:00:00Z");
const workflow=(id:string)=>({id,name:id,active:true,kind:null,managed:false,schedule:true,latest:null} satisfies Workflow);
const execution=(id:string,workflow_id:string,status:string,started_ms:number):Execution=>({id,workflow_id,status,started_ms,stopped_ms:null,trigger:"manual",data_kind:null,decision:status==="success"?"pass":null,output_available:status==="success"});
test("daily outcomes include unobserved workflows and use the latest run per workflow",()=>{
 const days=outcomeDays([workflow("a"),workflow("b"),workflow("c")],[
  execution("1","a","success",now-3000),execution("2","a","error",now-1000),
  execution("3","b","running",now-2000),execution("4","unknown","success",now)
 ],now-day,now);
 assert.equal(days.length,2);
 assert.deepEqual(days[1].counts,{success:0,failed:1,unobserved:2});
 assert.equal(days[1].workflows[0].execution?.id,"2");
 assert.equal(days[1].workflows[2].execution,null);
 assert.deepEqual(days[0].counts,{success:0,failed:0,unobserved:3});
});
test("window bounds and terminal status classification",()=>{
 assert.equal(withinWindow(null,now-day,now),false);
 assert.equal(withinWindow(now+1,now-day,now),false);
 assert.equal(withinWindow(now-day,now-day,now),true);
 assert.equal(outcomeOf(execution("1","a","canceled",now)),"failed");
 assert.equal(outcomeOf(execution("2","a","waiting",now)),"unobserved");
});

test("transport success without a validated decision remains grey",()=>{
 const e=execution("5","a","success",now);
 assert.equal(outcomeOf({...e,output_available:false,decision:null}),"unobserved");
 assert.equal(outcomeOf({...e,decision:"inconclusive"}),"unobserved");
 assert.equal(outcomeOf({...e,decision:"attention_required"}),"failed");
});
