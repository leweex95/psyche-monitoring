import {test} from "node:test";
import assert from "node:assert/strict";
import {evidenceState} from "../src/evidenceState.ts";
import {operationsPath,operationsView,sectionFromPath} from "../src/dashboardRoutes.ts";

test("only current connected responses qualify as ready",()=>{
 const base={received:true,connected:true,lastSync:1000,now:2000};
 assert.equal(evidenceState({...base,received:false,loading:true}),"loading");
 assert.equal(evidenceState({...base,received:false}),"unavailable");
 assert.equal(evidenceState({...base,connected:false}),"unavailable");
 assert.equal(evidenceState({...base,lastSync:null}),"unavailable");
 assert.equal(evidenceState({...base,failed:true}),"failed");
 assert.equal(evidenceState({...base,now:26000}),"stale");
 assert.equal(evidenceState({...base,now:999}),"stale");
 assert.equal(evidenceState(base),"ready");
});
test("Operations links restore from URLs on production and development",()=>{
 for(const base of ["/psyche-monitoring/","/psyche-monitoring/dev/","/"]){
  for(const view of ["workflows","executions","alerts"] as const){
   const url=new URL(operationsPath(view,base),"https://example.test");
   assert.equal(sectionFromPath(url.pathname),"Operations");
   assert.equal(operationsView(url.search),view);
  }
 }
});
