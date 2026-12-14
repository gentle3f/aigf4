/** R42 compact native initialization. Model authors character-specific
 * future work; compiler owns IDs, boolean dependencies and finite budgets.
 * No invented history, player actions or cross-character information.
 * Existing full seed format remains supported separately. */
import type {Worldline} from './worldline.js';
import {parseSeed} from './worldRuntimeSeedLab.js';
const bad=(s:string):never=>{throw Error('INVALID_COMPACT_NATIVE_SEED:'+s);};
function object(v:unknown,fields:string[]){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!==fields.sort().join(','))bad('fields');
 return v as Record<string,any>;
}
function str(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/u.test(v))bad('text');return v as string;}
function list(v:unknown,min:number,max:number){if(!Array.isArray(v)||v.length<min||v.length>max)bad('list');return v as any[];}
function int(v:unknown,min:number,max:number){if(!Number.isSafeInteger(v)||Number(v)<min||Number(v)>max)bad('duration');return Number(v);}
export function decodeNativeSeed(raw:string,w:Worldline,worldId:string){
 if(typeof raw!=='string'||raw.length>50000)bad('size');
 const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
 let x:any;try{x=JSON.parse(f?f[1]:t);}catch{return parseSeed(raw,w.premise||w.title,worldId);}
 if(x?.format!=='native-seed-r42')return parseSeed(raw,w.premise||w.title,worldId);
 const o=object(x,['format','scope','actors']);
 const scenes=[{id:'home',title:str(w.location,60)}],facts:Record<string,boolean>={},actors:any[]=[],operators:any[]=[];
 const scope=str(o.scope,500);
 const scene=(name:unknown)=>{const title=str(name,60);let entry=scenes.find(s=>s.title===title);if(!entry){if(scenes.length>=10)bad('scene limit');entry={id:'scene-'+scenes.length,title};scenes.push(entry);}return entry.id;};
 for(const [i,v] of list(o.actors,3,8).entries()){
  const a=object(v,['name','tasks']);
  const name=str(a.name,60),known=w.npcs.filter(n=>n.name===name);
  if(known.length!==1||actors.some(n=>n.name===name))bad('native actor');
  const actorId='npc-'+i,steps=list(a.tasks,1,3),beliefs:any[]=[];
  let prior:string|undefined;
  for(const [j,v] of steps.entries()){
   const op=object(v,['scene','hours','visibility','completed']);
   if(!['public','scene','private'].includes(op.visibility))bad('visibility');
   const key=actorId+'-step-'+j;facts[key]=false;beliefs.push({key,value:false});
   operators.push({id:'work-'+i+'-'+j,actorId,requires:[{key,value:false},...(prior?[{key:prior,value:true}]:[])],effects:[{key,value:true}],effort:1,duration:int(op.hours,1,100),risk:0,scene:scene(op.scene),visibility:op.visibility,completed:str(op.completed,200)});
   prior=key;
  }
  actors.push({id:actorId,name,effort:steps.length+4,beliefs,goals:[{key:prior,value:true,priority:5}]});
 }
 if(operators.length<4||scenes.length<2)bad('need four tasks and two scenes');
 // Every goal has a disjoint, affordable path; no shared facts or
 // communications fabricated by the compiler. Actual probe still required.
 return parseSeed(JSON.stringify({title:w.title,opening:'接續現有故事。',scope,scenes,startScene:'home',facts,actors,operators,channels:[]}),w.premise||w.title,worldId);
}
export const COMPACT_NATIVE_SEED_PROMPT_R42='你為既有互動小說設計下一階段 NPC 自己的人生與行動。只輸出 JSON：{"format":"native-seed-r42","scope":"公開管理範圍","actors":[{"name":"既有NPC逐字姓名","tasks":[{"scene":"具體場景名稱","hours":2,"visibility":"scene","completed":"這位NPC自己完成的具體工作或成果"}]}]}。選3至8位既有NPC，每人1至3項依次可完成的工作，總共至少4項，至少兩個不同場景（可用既有地點或合理新地點）。至少兩位人物的工作有公開或當地可見結果。hours 1至100整數，visibility 只可 public、scene、private。既有身份、權限、動機、能力、財產、歷史不可變。completed 只描述此人能自行完成的未來工作；如送出申請，不等於別人批准。不可代玩家做決定、不可預定他人同意或比賽勝負、不可聲稱曾發生未確認的歷史。至少一個人物有與主線無關的真正生活、技藝、文化或興趣方向，別把所有人硬連到同一反派或任務。工作要有具體可感成果，而不只是開會和發通知。資料結構、依賴、事實鍵由程式建立，不要輸出它們。';
