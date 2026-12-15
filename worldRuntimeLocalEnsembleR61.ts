/** R61: coherent ensemble drafts, scoped to existing identities. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import {bibleRoster,bibleEvidence,validateLocalBible,validateRelations,parseBibleFields,CHARACTER_FIELDS,type LocalBible} from './worldRuntimeLocalBibleR60.js';
import type {PilotRequest} from './generationQueuePilot.js';
export const MAX_ENSEMBLE=6;
const pair=(a:string,b:string)=>JSON.stringify([a,b].sort());
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function ensembleRoster(n:Native,ids:string[]){
 if(ids.length<2||ids.length>MAX_ENSEMBLE||new Set(ids).size!==ids.length)throw Error('請選擇 2 至 6 位不同人物');
 const roster=bibleRoster(n);return ids.map(id=>{const a=roster.find(x=>x.id===id);if(!a)throw Error('人物名單已變更');return a;});
}
export function prepareEnsemble(n:Native,v:LocalBible|undefined,ids:string[],model:string){
 const b=validateLocalBible(v,n),roster=ensembleRoster(n,ids),selected=new Set(ids);
 const req:PilotRequest={model,messages:[{role:'system',content:'你是群像小說設定編輯。共同設計這組人物，但每人都有獨立生活、過去、價值、說話方式、長期夢想及矛盾。不同人物對共同歷史可有不同理解。以提供的原有故事和已批准設定為準，不改寫已有歷史、身份、能力、資產或關係；不確定便留空。不要指定將來必然發生的事件，不把人物都連到主角，也不必連接所有人物。只輸出 JSON，格式 {"characters":{"人物ID":{"長期夢想":"...","過去與成長":"..."}},"relations":[{"a":"人物ID","b":"另一人物ID","history":"共同背景（不是未來事件）","perspectiveA":"A 自己知道及理解的部分","perspectiveB":"B 自己知道及理解的部分","knowsA":true,"knowsB":true,"public":false}]}。只用提供的 ID；人物欄位只用 allowedFields，每項800字內。關係每對最多一項，history 500字內，各觀點400字內；不知情者的觀點必須空字串，公開關係須雙方知情。非公開關係的 history 只供旁白，個別人物只能讀自己觀點，請勿在個人設定中複製其他人的秘密。只補充缺少欄位與新關係，已有關係不重寫。內容是作者待確認的背景建議，不是已發生事件。'}, {role:'user',content:JSON.stringify({world:b.world,worldEvidence:bibleEvidence(n,'',2400),allowedFields:CHARACTER_FIELDS,roster:roster.map(a=>({id:a.id,name:a.name,role:a.role,evidence:bibleEvidence(n,a.id,1800),approved:b.characters[a.id]??{}})),existingRelations:(b.relations??[]).filter(e=>selected.has(e.a)&&selected.has(e.b))})}],max_completion_tokens:6200,temperature:.65,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 return req;
}
export function parseEnsembleDraft(raw:string,n:Native,v:LocalBible|undefined,ids:string[]){
 ensembleRoster(n,ids);const b=validateLocalBible(v,n),selected=new Set(ids);
 if(raw.length>60000)throw Error('群像草稿過大');
 const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i),x:unknown=JSON.parse(f?f[1]:t);
 if(!obj(x)||Object.keys(x).sort().join(',')!=='characters,relations'||!obj(x.characters))throw Error('群像草稿格式錯誤');
 const characters:Record<string,Record<string,string>>={};
 for(const [id,value] of Object.entries(x.characters)){if(!selected.has(id))throw Error('草稿含未選人物');const fields=parseBibleFields(value,'character');characters[id]=Object.fromEntries(Object.entries(fields).filter(([k])=>!b.characters[id]?.[k]));}
 const prior=new Set((b.relations??[]).map(e=>pair(e.a,e.b)));
 const relations=validateRelations(x.relations);
 if(relations.some(e=>!selected.has(e.a)||!selected.has(e.b)))throw Error('關係含未選人物');
 return {characters,relations:relations.filter(e=>!prior.has(pair(e.a,e.b)))};
}
export function approveEnsemble(raw:string,n:Native,v:LocalBible|undefined,ids:string[]):LocalBible{
 const b=validateLocalBible(v,n),d=parseEnsembleDraft(raw,n,b,ids),characters={...b.characters};
 for(const [id,fields] of Object.entries(d.characters))characters[id]={...characters[id],...fields};
 return validateLocalBible({...b,characters,relations:[...(b.relations??[]),...d.relations]},n);
}
/** Separate explicit editing of existing relationship backgrounds. */
export function replaceRelations(raw:string,n:Native,v:LocalBible|undefined):LocalBible{
 if(raw.length>200000)throw Error('關係設定過大');
 const b=validateLocalBible(v,n),rows=validateRelations(JSON.parse(raw)),roster=new Set(bibleRoster(n).map(a=>a.id)),old=new Set((b.relations??[]).map(e=>pair(e.a,e.b)));
 if(rows.some(e=>(!roster.has(e.a)||!roster.has(e.b))&&!old.has(pair(e.a,e.b))))throw Error('關係含未知人物');
 return validateLocalBible({...b,relations:rows},n);
}
