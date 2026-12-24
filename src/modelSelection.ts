export const CHATGPT_EFFORTS=["Auto","Low","Medium","High","Extra High"] as const;
export type ChatGPTEffort=typeof CHATGPT_EFFORTS[number];
export interface ModelSelection {model:string;effort:ChatGPTEffort}
export const DEFAULT_CHATGPT_SELECTION:ModelSelection={model:"GPT-6 Luna",effort:"Medium"};
export const validChatGPTModel=(model:unknown):model is string=>typeof model==="string"&&/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/.test(model)&&model===model.trim();
export function parseModelSelection(v:unknown):ModelSelection{
 if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid model selection");
 const o=v as Record<string,unknown>;
 if(Object.keys(o).length!==2||!validChatGPTModel(o.model)||!CHATGPT_EFFORTS.includes(o.effort as ChatGPTEffort))throw Error("Invalid model selection");
 return {model:o.model,effort:o.effort as ChatGPTEffort};
}

export function parseEvaluationSelection(v:unknown):ModelSelection|{provider:"deepseek"}{
 if(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===1&&(v as Record<string,unknown>).provider==="deepseek")return {provider:"deepseek"};
 return parseModelSelection(v);
}

export type DeepSeekModel="deepseek-flash"|"deepseek-v4-pro";
export type DeepSeekSelection={provider:"deepseek";model?:DeepSeekModel};
export type LlmSelection=ModelSelection|DeepSeekSelection;
export const validDeepSeekModel=(model:string):model is DeepSeekModel=>model==="deepseek-flash"||model==="deepseek-v4-pro";
export function parseLlmSelection(v:unknown):LlmSelection{
 if(v&&typeof v==="object"&&!Array.isArray(v)&&"provider" in v){
  const o=v as Record<string,unknown>;
  if(o.provider==="deepseek"&&(Object.keys(o).length===1||Object.keys(o).length===2&&typeof o.model==="string"&&validDeepSeekModel(o.model)))return o as DeepSeekSelection;
  throw Error("Invalid model selection");
 }
 return parseModelSelection(v);
}
