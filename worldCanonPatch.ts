/** Explicit, branch-bound canon repair. A checkpoint is a user edit,
 * never a replacement for original messages or a new world import.
 */
import {normalizeWorldline,type Worldline,type WorldlineNpc} from './worldline.js';
import type {WorldSource,WorldObservation} from './worldOs.js';
import {normalizeCanonMemoryEdits,verifyCanonMemoryEdits,type CanonMemoryEdit} from './worldMemoryCanon.js';
export const CANON_PATCH_SCHEMA='aigf-world-canon-patch-v1';
const hash=(text:string)=>{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return text.length+':'+(h>>>0).toString(16);};
export const canonHistoryFingerprint=(history:readonly WorldSource[])=>hash(history.map(s=>JSON.stringify([s.id||'',hash(s.role+'\n'+(s.content.text||''))])).join('\n'));
type CanonPatch={schema:typeof CANON_PATCH_SCHEMA;conversationKey:string;historyCount:number;historyFingerprint:string;summary:string;archiveObservations?:string[];memoryEdits?:CanonMemoryEdit[];edits:{chapter:string;location:string;ability:string;questProgress:string;facts:string[];threads:string[];npcs:WorldlineNpc[]}};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const list=(v:unknown,max:number,len:number):v is string[]=>Array.isArray(v)&&v.length<=max&&v.every(x=>str(x,len));
export function readCanonPatch(raw:string):CanonPatch{
 if(raw.length>180000)throw Error('正史校訂檔過大');
 const v:unknown=JSON.parse(raw);
 if(!object(v)||v.schema!==CANON_PATCH_SCHEMA||!str(v.conversationKey,180)||!Number.isSafeInteger(v.historyCount)||Number(v.historyCount)<1||!str(v.historyFingerprint,80)||!str(v.summary,1500)||!object(v.edits))throw Error('正史校訂檔格式錯誤');
 if(v.archiveObservations!==undefined&&(!list(v.archiveObservations,512,500)||!v.archiveObservations.every(x=>{try{const a=JSON.parse(x);return Array.isArray(a)&&a.length===4&&a.every(y=>typeof y==='string'&&y.length>0);}catch{return false;}})))throw Error('正史封存選擇格式錯誤');
 const memoryEdits=normalizeCanonMemoryEdits(v.memoryEdits);
 if(v.memoryEdits!==undefined&&(!Array.isArray(v.memoryEdits)||memoryEdits.length!==v.memoryEdits.length))throw Error('長期記憶校訂格式錯誤');
 const e=v.edits;
 if(!str(e.chapter,120)||!str(e.location,160)||!str(e.ability,180)||!str(e.questProgress,650)||!list(e.facts,32,320)||!list(e.threads,16,260)||!Array.isArray(e.npcs)||e.npcs.length>24||!e.npcs.every(n=>object(n)&&str(n.id,70)&&str(n.name,80)&&str(n.role,180)&&str(n.motivation,240)&&str(n.relationship,200))||new Set(e.npcs.map(n=>n.id)).size!==e.npcs.length)throw Error('正史校訂內容無效');
 return {schema:CANON_PATCH_SCHEMA,conversationKey:v.conversationKey,historyCount:Number(v.historyCount),historyFingerprint:v.historyFingerprint,summary:v.summary,...(memoryEdits.length?{memoryEdits}:{}),...(Array.isArray(v.archiveObservations)?{archiveObservations:v.archiveObservations as string[]}:{}),edits:{chapter:e.chapter,location:e.location,ability:e.ability,questProgress:e.questProgress,facts:e.facts,threads:e.threads,npcs:e.npcs.map(n=>({id:n.id,name:n.name,role:n.role,motivation:n.motivation,relationship:n.relationship}))}};
}
export function applyCanonPatch(world:Worldline,history:readonly WorldSource[],patch:CanonPatch,memories:readonly WorldObservation[]=[]):Worldline{
 if(world.conversationKey!==patch.conversationKey||history.length!==patch.historyCount||canonHistoryFingerprint(history)!==patch.historyFingerprint)throw Error('此校訂檔與目前世界或完整聊天版本不符，未有改動任何資料。');
 // Explicit checkpoint replaces stale editable fields only; premise, original quest,
 // rules, inventory, modes, chronology, pause, and existing transcript remain intact.
 verifyCanonMemoryEdits(patch.memoryEdits||[],memories,history);
 const e=patch.edits;
 return normalizeWorldline({...world,canonMemoryEdits:normalizeCanonMemoryEdits([...(patch.memoryEdits||[]),...(world.canonMemoryEdits||[]).filter(e=>!patch.memoryEdits?.some(n=>n.id===e.id))]),canonArchived:[...new Set([...(world.canonArchived||[]),...(patch.archiveObservations||[])])].slice(0,512),chapter:e.chapter,location:e.location,ability:e.ability,questProgress:e.questProgress,facts:e.facts,threads:e.threads,npcs:e.npcs});
}
