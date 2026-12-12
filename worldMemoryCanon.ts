/** Non-destructive, evidence-linked repair of factual story memory.
 * Original entries and raw transcript remain intact; only the narrator's
 * current memory projection changes. Never apply to another branch.
 */
import type {WorldSource,WorldObservation} from './worldOs.js';
export type CanonMemoryEdit={id:string;expected:string;evidenceIds:string[];title?:string;summary?:string;unresolved:boolean};
export const canonMemoryHash=(m:WorldObservation)=>{
 const s=JSON.stringify([m.id||'',m.title,m.summary,m.unresolved===true,m.sourceMessageIds||[]]);
 let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
 return s.length+':'+(h>>>0).toString(16);
};
const valid=(s:unknown,n:number):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
export function normalizeCanonMemoryEdits(raw:unknown):CanonMemoryEdit[]{
 if(!Array.isArray(raw))return [];
 const out=new Map<string,CanonMemoryEdit>();
 for(const x of raw.slice(0,160)){
  if(!x||!valid(x.id,180)||!valid(x.expected,80)||!Array.isArray(x.evidenceIds)||!x.evidenceIds.length||x.evidenceIds.length>24||!x.evidenceIds.every((v:unknown)=>valid(v,180))||typeof x.unresolved!=='boolean'||(x.title!==undefined&&!valid(x.title,120))||(x.summary!==undefined&&!valid(x.summary,1000)))continue;
  out.set(x.id,{id:x.id,expected:x.expected,evidenceIds:[...new Set<string>(x.evidenceIds)],unresolved:x.unresolved,...(x.title?{title:x.title}:{}),...(x.summary?{summary:x.summary}:{})});
 }
 return [...out.values()];
}
export function verifyCanonMemoryEdits(edits:readonly CanonMemoryEdit[],entries:readonly WorldObservation[],history:readonly WorldSource[]){
 const ids=new Set(history.map(s=>s.id)),byId=new Map(entries.map(m=>[m.id,m]));
 for(const e of edits){const m=byId.get(e.id);if(!m||canonMemoryHash(m)!==e.expected||!e.evidenceIds.every(id=>ids.has(id)))throw Error('長期記憶版本或校訂證據不符：未有改動任何資料。');}
}
export function projectCanonMemories<T extends WorldObservation>(entries:readonly T[],history:readonly WorldSource[],edits:readonly CanonMemoryEdit[]=[]):T[]{
 if(!edits.length)return [...entries];
 const ids=new Set(history.map(s=>s.id)),byId=new Map(edits.map(e=>[e.id,e]));
 return entries.map(m=>{
  const e=m.id?byId.get(m.id):undefined;
  if(!e||canonMemoryHash(m)!==e.expected||!e.evidenceIds.every(id=>ids.has(id)))return m;
  return {...m,...(e.title?{title:e.title}:{}),...(e.summary?{summary:e.summary}:{}),unresolved:e.unresolved,sourceMessageIds:[...new Set([...(m.sourceMessageIds||[]),...e.evidenceIds])]};
 });
}
