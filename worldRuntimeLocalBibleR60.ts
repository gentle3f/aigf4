/** R60/R61 local setting bible. User-approved authoring is separate from
 * source-backed canon and cannot rewrite history, inventory or engine facts. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import {getWorldline,WORLDLINE_SETTING_KEY} from './worldline.js';
import {projectWorld,WORLD_LEDGER_KEY} from './worldLedger.js';
import {localSources} from './worldRuntimeLocalMemoryR57.js';
import type {PilotRequest} from './generationQueuePilot.js';
export const WORLD_FIELDS=['共同常識（當地普遍知悉）','歷史','地理','政治與勢力','經濟與生計','文化與習俗','知識與世界規則','未公開背景'] as const;
export const CHARACTER_FIELDS=['性別及稱謂','外貌與身體特徵','固定身份及能力','本人已知資訊','過去與成長','性格與說話方式','價值觀','長期夢想','恐懼與弱點','興趣與日常','人際網絡','私人秘密','內在矛盾'] as const;
export type BibleFields=Record<string,string>;
export type Relation={a:string;b:string;history:string;perspectiveA:string;perspectiveB:string;knowsA:boolean;knowsB:boolean;public:boolean};
export type LocalBible={version:1;key:string;world:BibleFields;characters:Record<string,BibleFields>;relations?:Relation[]};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const safeId=(v:string)=>!!v&&v.length<=180&&!['__proto__','constructor','prototype'].includes(v)&&!/[\u0000-\u001f\u007f]/u.test(v);
export function parseBibleFields(v:unknown,kind:'world'|'character'):BibleFields{
 if(!record(v))throw Error('設定必須為 JSON 物件');
 const allowed:readonly string[]=kind==='world'?WORLD_FIELDS:CHARACTER_FIELDS;
 const result:BibleFields={};
 for(const [k,t] of Object.entries(v)){
  if(!allowed.includes(k)||typeof t!=='string'||t.length>800||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(t))throw Error('設定欄位或長度不符合格式：'+k);
  if(t.trim())result[k]=t.trim();
 }
 return result;
}
const worldOf=(n:Native)=>{const w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key);if(!w)throw Error('LOCAL_BIBLE_WORLD_MISSING');return w;};
export const emptyBible=(key:string):LocalBible=>({version:1,key,world:{},characters:{}});
const relationKey=(a:string,b:string)=>JSON.stringify([a,b].sort());
function relationText(v:unknown,max:number){if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v))throw Error('LOCAL_RELATION_TEXT');return v.trim();}
export function validateRelations(v:unknown):Relation[]{
 if(!Array.isArray(v)||v.length>120)throw Error('LOCAL_RELATION_LIMIT');
 const seen=new Set<string>();
 return v.map(row=>{
  if(!record(row)||Object.keys(row).sort().join(',')!=='a,b,history,knowsA,knowsB,perspectiveA,perspectiveB,public'||typeof row.a!=='string'||typeof row.b!=='string'||!safeId(row.a)||!safeId(row.b)||row.a===row.b||typeof row.knowsA!=='boolean'||typeof row.knowsB!=='boolean'||typeof row.public!=='boolean'||row.public&&(!row.knowsA||!row.knowsB))throw Error('LOCAL_RELATION_INVALID');
  const k=relationKey(row.a,row.b);if(seen.has(k))throw Error('LOCAL_RELATION_DUPLICATE');seen.add(k);
  const history=relationText(row.history,500),perspectiveA=relationText(row.perspectiveA,400),perspectiveB=relationText(row.perspectiveB,400);
  if(!history||(!row.knowsA&&perspectiveA)||(!row.knowsB&&perspectiveB))throw Error('LOCAL_RELATION_KNOWLEDGE');
  return {a:row.a,b:row.b,history,perspectiveA,perspectiveB,knowsA:row.knowsA,knowsB:row.knowsB,public:row.public};
 });
}
export function validateLocalBible(v:unknown,n:Native):LocalBible{
 if(v===undefined)return emptyBible(n.key);
 if(!record(v)||v.version!==1||v.key!==n.key||!['characters,key,version,world','characters,key,relations,version,world'].includes(Object.keys(v).sort().join(','))||!record(v.characters)||Object.keys(v.characters).length>200)throw Error('LOCAL_BIBLE_SCOPE_INVALID');
 const characters:Record<string,BibleFields>={};
 for(const [id,fields] of Object.entries(v.characters)){if(!safeId(id))throw Error('LOCAL_BIBLE_ACTOR_INVALID');characters[id]=parseBibleFields(fields,'character');}
 return {version:1,key:n.key,world:parseBibleFields(v.world,'world'),characters,...(v.relations===undefined?{}:{relations:validateRelations(v.relations)})};
}
export function bibleRoster(n:Native){const rows=worldOf(n).npcs,counts=new Map<string,number>();for(const a of rows)counts.set(a.id,(counts.get(a.id)??0)+1);return rows.filter(x=>safeId(x.id)&&x.name&&counts.get(x.id)===1);}
export function updateLocalBible(n:Native,v:LocalBible|undefined,id:string,fields:unknown){
 const bible=validateLocalBible(v,n);
 if(id==='')return {...bible,world:parseBibleFields(fields,'world')};
 if(!bibleRoster(n).some(a=>a.id===id))throw Error('人物不在目前世界名單');
 return {...bible,characters:{...bible.characters,[id]:parseBibleFields(fields,'character')}};
}
const clean=(v:string,max:number)=>v.trim().slice(0,max);
const norm=(v:string)=>v.normalize('NFKC').toLowerCase();
const format=(rows:BibleFields,limit=2800)=>{let out='';for(const [k,v] of Object.entries(rows)){const line=k+'：'+v+'\n';if(out.length+line.length<=limit)out+=line;}return out.trim();};
const settingKinds=new Set(['rule','faction','location','identity','event','knowledge']);
const personKinds=new Set(['identity','personality','relationship','goal','knowledge','research','event']);
export function bibleEvidence(n:Native,id:string,budget=4800){
 const w=worldOf(n),p=projectWorld(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,localSources(n),w.canonArchived),a=id?bibleRoster(n).find(x=>x.id===id):undefined;
 if(id&&!a)throw Error('人物不在目前世界名單');
 const aliases=new Set(a?[norm(a.name),...p.aliases.filter(([,name])=>name===norm(a.name)).map(([alias])=>alias)]:[]);
 const npcNames=new Set(w.npcs.map(x=>norm(x.name)));
 const rows=[...p.current,...p.timeline.filter(x=>x.kind==='event'&&['established','change','correction','resolved'].includes(x.state)&&!p.archived.includes(x))].filter(o=>a?aliases.has(o.entityId)&&personKinds.has(o.kind):settingKinds.has(o.kind)&&!npcNames.has(o.entityId)&&!npcNames.has(norm(o.subject)));
 const base=a?['姓名：'+a.name,'身份：'+a.role,'原有動機：'+a.motivation,'與玩家既有關係：'+a.relationship]:['世界：'+w.title,'原有背景：'+w.premise,'既有世界規則：'+w.worldRules,'目前地點：'+w.location,...w.facts.slice(-12).map(x=>'原有設定：'+x)];
 let out=base.map(x=>clean(x,900)).join('\n').slice(0,Math.min(2500,budget));
 for(const o of rows.slice().reverse()){
  const line='\n#'+(o.position+1)+' '+o.subject+'／'+o.key+'：'+o.value+'（原文：「'+o.quote+'」）';
  if(out.length+line.length<=budget)out+=line;
 }
 // Unindexed old history is still available as bounded excerpts, not as
 // canon claims. Prefer earliest and latest matching accepted messages.
 const matches:{i:number;quote:string}[]=[];
 const terms=a?[a.name,...aliases].filter(x=>x.length>=2):['歷史','宗門','王國','地圖','貨幣','習俗','信仰','制度','修煉','科技','王都','勢力','商會','公會'];
 for(let i=0;i<n.history.length;i++){const m=n.history[i],txt=(m.content as {text?:string})?.text;if((m.role!=='model'&&m.role!=='user')||typeof txt!=='string')continue;const at=terms.map(x=>txt.indexOf(x)).filter(x=>x>=0).sort((a,b)=>a-b)[0];if(at!==undefined)matches.push({i,quote:txt.slice(Math.max(0,at-70),at+180)});}
 for(const m of [...matches.slice(0,2),...matches.slice(-4)].filter((x,i,all)=>all.findIndex(y=>y.i===x.i)===i)){const line='\n未整理原文 #'+(m.i+1)+'（可能含猜測、對話或條件）：「'+m.quote+'」';if(out.length+line.length<=budget)out+=line;}
 return out;
}
/** Author notes are prospective. They are not proof of historical facts.
 * Narrator receives a small relevant projection, never every profile. */
export function compileLocalBible(n:Native,v:LocalBible|undefined,player:string,scene:string,budget=4600){
 const b=validateLocalBible(v,n),roster=bibleRoster(n),recent=n.history.slice(-4).map(m=>String((m.content as {text?:string})?.text??'')).join('\n');
 const q=norm(player+' '+scene),r=norm(recent);
 const relevant=roster.filter(a=>b.characters[a.id]&&a.name.length>=2&&(q.includes(norm(a.name))||r.includes(norm(a.name)))).sort((a,b)=>Number(q.includes(norm(b.name)))-Number(q.includes(norm(a.name))));
 const out=['【作者已確認的背景設定簿】只補充原有故事未定義的背景；已接受故事、玩家設定及更正優先。未公開背景與私人秘密不等於角色已知；不要預定事件結果、強制新情節或重寫已發生歷史。'];
 const w=format(b.world,Math.min(2400,budget-200));if(w)out.push('世界背景\n'+w);
 for(const a of relevant.slice(0,3)){const remaining=budget-out.join('\n\n').length-30;if(remaining<100)break;const fields=format(b.characters[a.id],Math.min(1300,remaining));if(fields)out.push('人物：'+a.name+'\n'+fields);}
 const ids=new Set(relevant.map(a=>a.id)),names=new Map(roster.map(a=>[a.id,a.name]));
 for(const e of b.relations??[]){
  if(!names.has(e.a)||!names.has(e.b)||!ids.has(e.a)&&!ids.has(e.b)&&!q.includes(norm(names.get(e.a)!))&&!q.includes(norm(names.get(e.b)!)))continue;
  const line='人物關係（背景設定，不代表目前關係或已知資訊）：'+names.get(e.a)+' ↔ '+names.get(e.b)+'；'+e.history+'；'+names.get(e.a)+'觀點：'+(e.knowsA?e.perspectiveA:'不知此背景')+'；'+names.get(e.b)+'觀點：'+(e.knowsB?e.perspectiveB:'不知此背景')+'；'+(e.public?'共同公開背景':'非公開，只有標記知情者知道');
  if(out.join('\n\n').length+line.length+2<=budget)out.push(line);
 }
 return out.length>1?out.join('\n\n'):'';
}
/** Only the decision subject's own approved notes, never other profiles or
 * narrator-only world secrets. Do not turn a background into acquired power. */
export function actorBible(n:Native,v:LocalBible|undefined,name:string){
 const b=validateLocalBible(v,n),matches=bibleRoster(n).filter(a=>a.name===name);
 if(matches.length!==1)return '';
 const notes=format(b.characters[matches[0].id]??{},2200);
 const id=matches[0].id,names=new Map(bibleRoster(n).map(a=>[a.id,a.name])),lines:string[]=[];
 for(const e of b.relations??[]){
  const ownA=e.a===id,ownB=e.b===id;
  // No narrator history for non-public edges: only the actor's own view.
  if(!ownA&&!ownB||ownA&&!e.knowsA||ownB&&!e.knowsB)continue;
  const other=names.get(ownA?e.b:e.a);if(!other)continue;
  const line=other+'：'+(e.public?e.history+'；':'')+(ownA?e.perspectiveA:e.perspectiveB);
  if(lines.join('\n').length+line.length<1500)lines.push(line);
 }
 const context=[notes,lines.length?'本人所知的人際背景（不等於最新狀態）：\n'+lines.join('\n'):''].filter(Boolean).join('\n');
 return context?'【這位 NPC 自己的背景】'+context+'\n僅作性格、價值與動機參考；既有故事、親身所知與實際能力資源優先。': '';
}
export function prepareBibleDraft(n:Native,v:LocalBible|undefined,id:string,model:string){
 const b=validateLocalBible(v,n),a=id?bibleRoster(n).find(x=>x.id===id):undefined;if(id&&!a)throw Error('人物不在目前世界名單');
 const fields=id?CHARACTER_FIELDS:WORLD_FIELDS;
 const context={subject:a?.name??'世界背景',existingEvidence:bibleEvidence(n,id,6500),approved:id?b.characters[id]??{}:b.world,allowedFields:fields};
 const req:PilotRequest={model,messages:[{role:'system',content:'你是小說的世界觀及人物設定編輯。只輸出一個 JSON 物件，鍵只能取自 allowedFields，值為自然繁體中文，每項不超過800字。保留已有設定，不改寫故事已確認的歷史、人物身份或關係、能力、財產。對既有故事的未知部分，只提出可由作者審閱的新背景建議，不聲稱是已發生事實；不確定或有衝突就留空。為世界建立可自然衍生故事的文化制度與生活細節；為人物建立自己的經歷、性格、價值觀、長期夢想及非主角中心的人際關係。設計條件，不指定未來必然結果，不預定他人同意，不強行連到主線。避免重覆已有設定、空泛口號或全員同一性格。已有 approved 欄位原樣保留。'},{role:'user',content:JSON.stringify(context)}],max_completion_tokens:3200,temperature:.65,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 return req;
}
export function parseBibleDraft(raw:string,id:string,prior:BibleFields){if(raw.length>24000)throw Error('設定草稿過大');const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);return {...parseBibleFields(JSON.parse(f?f[1]:t),id?'character':'world'),...prior};}

/** Scene-local author notes. Put motivation and voice before biography;
 * keep full profiles available to independent actor decisions. */
export function compileSceneBible(n:Native,v:LocalBible|undefined,player:string,scene:string,actors:readonly string[],rest:boolean,budget=2500){
 if(!v)return '';
 const b=validateLocalBible(v,n),roster=bibleRoster(n),q=norm(player+' '+scene),recent=norm(n.history.slice(-2).map(m=>String((m.content as {text?:string})?.text??'')).join(' ')),active=new Set(actors);
 const relevant=roster.map(a=>({a,score:(q.includes(norm(a.name))?100:0)+(active.has(a.name)?60:0)+(!rest&&recent.includes(norm(a.name))?15:0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
 const lines=['【本輪人物與背景參考】設定是創作條件，不是本輪事件；以故事與場景工作單為準。保留角色知情界線，不主動揭露秘密或強加新情節。'];
 const append=(line:string)=>{if(lines.join('\n').length+line.length+1<=budget)lines.push(line);};
 const worldOrder=['知識與世界規則','文化與習俗','經濟與生計','地理','政治與勢力','歷史','未公開背景'];
 for(const k of worldOrder){const val=b.world[k];if(!val)continue;if(k==='未公開背景'&&!q.includes('秘密')&&!q.includes('歷史'))continue;if(lines.join('\n').length>=850)break;append(k+'：'+val.slice(0,320));}
 const characterOrder=['性格與說話方式','長期夢想','價值觀','內在矛盾','興趣與日常','恐懼與弱點','過去與成長','人際網絡'];
 for(const {a} of relevant){const notes=b.characters[a.id]??{},selected=characterOrder.filter(k=>notes[k]).slice(0,4).map(k=>k+'：'+notes[k].slice(0,180));if(selected.length)append(a.name+'｜'+selected.join('；'));}
 const ids=new Set(relevant.map(x=>x.a.id)),names=new Map(roster.map(a=>[a.id,a.name]));
 for(const e of b.relations??[]){if(!ids.has(e.a)||!ids.has(e.b))continue;append('關係（背景而非本輪事件）：'+names.get(e.a)+'／'+names.get(e.b)+'；'+(e.public?e.history.slice(0,160)+'；':'')+(e.knowsA?names.get(e.a)+'看法：'+e.perspectiveA.slice(0,120)+'；':'')+(e.knowsB?names.get(e.b)+'看法：'+e.perspectiveB.slice(0,120):'')+'。不等於其他人知道。');}
 return lines.length>1?lines.join('\n'):'';
}
