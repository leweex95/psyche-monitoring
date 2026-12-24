import test from "node:test";
import assert from "node:assert/strict";
import {LOCAL_ORIGIN,DEV_LOCAL_ORIGIN,PAGES_ORIGIN,monitoringApiOrigin,n8nEditorOrigin} from "../src/origin.ts";

test("only the exact production Pages origin can select the loopback API",()=>{
 assert.equal(monitoringApiOrigin(PAGES_ORIGIN),LOCAL_ORIGIN);
 assert.equal(monitoringApiOrigin(PAGES_ORIGIN,"/psyche-monitoring/dev/"),DEV_LOCAL_ORIGIN);
 assert.equal(monitoringApiOrigin(PAGES_ORIGIN,"/psyche-monitoring/"),LOCAL_ORIGIN);
 assert.equal(monitoringApiOrigin("https://example.com","/psyche-monitoring/dev/"),null);
 assert.equal(monitoringApiOrigin(LOCAL_ORIGIN),"");
 for(const origin of ["https://evil.example","https://leweex95.github.io.evil.example",
                      "http://leweex95.github.io","https://leweex95.github.io:444",
                      "https://example.com"]){
  assert.equal(monitoringApiOrigin(origin),null,origin);
 }
});

test("editor navigation uses the n8n localhost hostname and preserves the port",()=>{
 assert.equal(n8nEditorOrigin("http://127.0.0.1:5678"),"http://localhost:5678");
 assert.equal(n8nEditorOrigin("http://127.0.0.1:5679"),"http://localhost:5679");
 for(const endpoint of ["https://example.com","http://127.0.0.1:0","http://127.0.0.1:65536","http://127.0.0.1:5678/path"]){
  assert.throws(()=>n8nEditorOrigin(endpoint));
 }
});
