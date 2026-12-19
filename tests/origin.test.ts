import test from "node:test";
import assert from "node:assert/strict";
import {LOCAL_ORIGIN,PAGES_ORIGIN,monitoringApiOrigin} from "../src/origin.ts";

test("only the exact production Pages origin can select the loopback API",()=>{
 assert.equal(monitoringApiOrigin(PAGES_ORIGIN),LOCAL_ORIGIN);
 assert.equal(monitoringApiOrigin(LOCAL_ORIGIN),"");
 for(const origin of ["https://evil.example","https://leweex95.github.io.evil.example",
                      "http://leweex95.github.io","https://leweex95.github.io:444",
                      "https://example.com"]){
  assert.equal(monitoringApiOrigin(origin),null,origin);
 }
});
