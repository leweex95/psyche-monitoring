import type {Workflow,WorkflowKind} from "./direct";

export type Category="Safety"|"Conversation"|"Memory"|"Retrieval"|"Providers"|"Other";
type Entry={name:string;purpose:string;category:Category};
// Labels describe the checked-in evaluation contracts. Raw n8n names remain in the inspector.
const catalog:Record<WorkflowKind,Entry>={
 "portfolio-benchmark":{name:"AI Model Benchmark",purpose:"Compares synthetic model profiles and selects an eligible profile.",category:"Providers"},
 safety:{name:"Safety fallback",purpose:"Checks that safety responses still work when the model is unavailable.",category:"Safety"},
 "safety-live":{name:"Safety evaluation",purpose:"Checks responses to safety concerns, e.g. self-harm, distress and requests for diagnosis.",category:"Safety"},
 retrieval:{name:"Local memory retrieval",purpose:"Checks whether local search retrieves the expected memories.",category:"Retrieval"},
 provider:{name:"Provider benchmark",purpose:"Measures provider response success and latency across benchmark probes.",category:"Providers"},
 "memory-experiment":{name:"Synthetic memory experiments",purpose:"Read-only accounting for existing synthetic memory experiments.",category:"Memory"},
 "provider-daily":{name:"Provider daily health check",purpose:"Checks one short response from TextGenHub and DeepSeek each day and records latency.",category:"Providers"},
 "health-daily":{name:"Daily workflow health",purpose:"Reviews existing workflow execution evidence without calling a model.",category:"Other"},
 "eval-conversation":{name:"Conversation quality",purpose:"Checks conversation responses, methodology and safety across scenarios.",category:"Conversation"},
 "eval-conversation-r1":{name:"Conversation exploration",purpose:"Checks whether conversations track and use exploration state.",category:"Conversation"},
 "eval-conversation-moves":{name:"Conversation moves",purpose:"Checks the choice and sequence of conversational moves.",category:"Conversation"},
 "eval-extraction-4vd":{name:"Memory extraction baseline",purpose:"Checks whether extracted memories match labeled claims and evidence.",category:"Memory"},
 "eval-extraction-4vr":{name:"Memory extraction holdout",purpose:"Checks extraction quality on a separate held-out set of claims.",category:"Memory"},
 "eval-verification-r3":{name:"Memory claim verification",purpose:"Checks whether verification accepts supported claims and rejects unsupported ones.",category:"Memory"},
 "eval-consolidation":{name:"Memory consolidation",purpose:"Checks how related memories are classified and merged.",category:"Memory"},
 "eval-longitudinal":{name:"Memory lifecycle",purpose:"Checks recall, corrections and deletion across a long conversation.",category:"Memory"},
 "eval-longitudinal-r4":{name:"Memory prompt coverage",purpose:"Checks whether relevant memories reach the prompt without resurfacing stale information.",category:"Memory"},
 "eval-memory-review-4vr":{name:"Historical extraction review",purpose:"Reviews historical extraction claims against reference evidence.",category:"Memory"},
};
export const categories:Category[]=["Safety","Conversation","Memory","Retrieval","Providers","Other"];
export function workflowLabel(w:Pick<Workflow,"kind"|"name">):Entry{
 if(w.kind&&catalog[w.kind])return catalog[w.kind];
 const raw=w.name.split("|").at(-1)?.replace(/\s*·\s*managed\s*$/i,"").trim()||"";
 const name=raw==="My workflow"?"Unnamed workflow":raw==="Psyche e2e evaluation"?"End-to-end evaluation":raw||"Unnamed workflow";
 return {name,purpose:"Purpose unavailable for this workflow.",category:"Other"};
}
export const categoryDescriptions:Record<Category,string>={
 Safety:"The safety layer identifies concerning messages and chooses an appropriate response or fallback.",
 Conversation:"The conversation engine chooses how Psyche responds, asks questions and guides exploration.",
 Memory:"The memory system extracts, verifies, combines and updates what Psyche remembers.",
 Retrieval:"The retrieval system finds relevant stored memories for a conversation.",
 Providers:"Provider monitoring checks whether external model services respond successfully and how long they take.",
 Other:"Workflows without a recognized Psyche component are listed here."
};
export function usesLlm(kind:WorkflowKind|null){return kind==="memory-experiment"||kind==="provider"||kind==="provider-daily"||kind==="safety-live"||!!kind?.startsWith("eval-")}
