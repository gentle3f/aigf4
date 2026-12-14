/** R28 semantic resolution is a proposal of ONE existing local interaction.
 * It cannot create effects, time, travel, ability, costs or successful outcomes.
 * Exact input is retained; a player accepts the resulting preview separately. */
import {localInteractions,type Interaction,type Intervention} from './worldRuntimeInterventionLab.js';
import type {LoopWorld} from './worldKernelLoopLab.js';
export type Resolution={kind:'matched'|'none'|'uncertain';quote:string;interactionId?:string;reason?:string};
export type ActionContext={player:string;scene:string;items:readonly Interaction[];history:readonly Intervention[]};
const ambiguous=(s:string)=>/[「」『』"“”‘’？?]|如果|假如|若果|假設|要是|倘若|假使|萬一|假如|一旦|是否|會唔會|可唔可以|不要|唔好|不想|唔想|沒有|并未|並未|未有|不會|唔會|不是|唔係|冇打算|未曾|唔使|不用|未決定|先問|叫佢|叫他|叫她|叫人|請佢|請他|請她|讓他|讓她|等佢|等他|等她|命令|打算|計劃|考慮|聽講|假裝|我話|我說/u.test(s);
export function exactLocal(c:ActionContext){
 const t=c.player.trim().replace(/^我\s*/u,'').replace(/[。！!]$/u,'').trim();
 return localInteractions(c.items,c.scene,c.history).find(x=>x.action===t||x.action===c.player.trim());
}
export function needsResolution(c:ActionContext){
 return !!localInteractions(c.items,c.scene,c.history).length&&!exactLocal(c)&&!ambiguous(c.player);
}
export function resolutionMessages(c:ActionContext){
 if(!needsResolution(c))throw Error('RESOLUTION_NOT_REQUIRED');
 return [{role:'system' as const,content:'你只判斷玩家本輪文字是否明確要求親自執行一項現場已有操作。只輸出 JSON，格式 {"kind":"matched","quote":"完整原文","interactionId":"提供的id"} 或 {"kind":"none","quote":"完整原文"} 或 {"kind":"uncertain","quote":"完整原文"}。不要判定結果、改寫時間場景、編造操作、替玩家追加行為。只有語義等同於一項已有操作且玩家已明確執行時才 matched；同義詞、口語可以；僅詢問、觀察、打算、條件、要求別人執行、多項可能、附帶未解決條件，均不得 matched。若只是其他日常活動用 none；有歧義用 uncertain。quote 必須逐字等於完整玩家輸入。'}, {role:'user' as const,content:JSON.stringify({player:c.player,scene:c.scene,operations:localInteractions(c.items,c.scene,c.history)})}];
}
export function parseResolution(raw:string,c:ActionContext):Resolution{
 const reject=(reason:string):Resolution=>({kind:'uncertain',quote:c.player,reason});
 if(!needsResolution(c))return reject('NOT_ELIGIBLE');
 if(typeof raw!=='string'||raw.length>16000)return reject('INVALID_JSON');
 let v:any;try{const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);v=JSON.parse(f?f[1]:t);}catch{return reject('INVALID_JSON');}
 if(!v||typeof v!=='object'||Array.isArray(v)||v.quote!==c.player||!['matched','none','uncertain'].includes(v.kind))return reject('INVALID_SOURCE');
 const keys=Object.keys(v).sort().join(',');
 if(v.kind==='matched'){
  if(keys!=='interactionId,kind,quote'||typeof v.interactionId!=='string'||!localInteractions(c.items,c.scene,c.history).some(x=>x.id===v.interactionId))return reject('INVALID_LOCAL_OPERATION');
  return {kind:'matched',quote:c.player,interactionId:v.interactionId};
 }
 if(keys!=='kind,quote')return reject('UNEXPECTED_FIELDS');
 return {kind:v.kind,quote:c.player};
}
