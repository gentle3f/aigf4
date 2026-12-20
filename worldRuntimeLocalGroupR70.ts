/** R70: explicitly addressed ensemble dialogue. Each speaker receives
 * only their own knowledge and prior utterances made aloud in this scene.
 * Never send the union of all private profiles to one model request. */
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import type {PreparedTurn} from './worldRuntimeBridgeLab.js';
import {actorScene,actorReports,arrival} from './worldRuntimeLocalKnowledgeR67.js';
export type GroupActor={id:string;name:string};
export type GroupTurn={actors:GroupActor[];speech:string;kind:'question'|'claim'|'correction'};
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const localActors=(s:Snapshot,scene:string)=>Object.entries(s.meta.actorNames).filter(([id])=>actorScene(s,id,scene)).map(([id,name])=>({id,name}));
const connector=/^\s*(?:、|和|與|及|跟|同|以及)\s*/u;
/** Resolve a speech prefix, not arbitrary name mentions in the question.
 * Allow punctuation-free Chinese and collective address, but no guessing
 * recipients of private speech or auto-sharing at multi-location scenes. */
export function groupTurn(s:Snapshot,player:string,scene:string,elapsed:number,eligible?:readonly string[]):GroupTurn|undefined{
 if(elapsed!==0||scene!==s.world.scene)return;
 const local=eligible===undefined?localActors(s,scene):Object.entries(s.meta.actorNames).filter(([id])=>eligible.includes(id)).map(([id,name])=>({id,name})),m=player.trim().match(/^(?:我)?(?:想|要|先|再|繼續)?(?:當面|直接)?(?:向|對)?(詢問|請教|請問|問|告訴|通知|更正|對)\s*([\s\S]{1,4800})$/u);
 if(!m)return;
 const kind=m[1]==='更正'?'correction':['告訴','通知','對'].includes(m[1])?'claim':'question';
 let rest=m[2].trim(),actors:GroupActor[]=[];
 const collective=rest.match(/^(?:在場的)?(?:所有人|大家|眾人|兩人|二人|三人|他們|她們|你們)(?=[：:，,\s]|(?:說|講|問|有|覺得|怎麼|怎樣|如何))/u);
 if(collective){
  if(local.length<2||local.length>3||new Set(local.map(a=>a.name)).size!==local.length)return;
  if(/^(?:兩人|二人)$/u.test(collective[0])&&local.length!==2||collective[0]==='三人'&&local.length!==3)return;
  actors=local;rest=rest.slice(collective[0].length);
 }else{
  const roster=Object.entries(s.meta.actorNames).map(([id,name])=>({id,name})).sort((a,b)=>b.name.length-a.name.length);
  const consume=()=>{const hit=roster.find(a=>rest.startsWith(a.name));if(!hit||roster.filter(x=>x.name===hit.name).length!==1||!local.some(a=>a.id===hit.id))return false;actors.push(hit);rest=rest.slice(hit.name.length);return true;};
  if(!consume())return;
  for(;;){const link=rest.match(connector);if(!link)break;rest=rest.slice(link[0].length);if(!consume())return;}
  if(actors.length<2||actors.length>3||new Set(actors.map(a=>a.id)).size!==actors.length)return;
 }
 rest=rest.replace(/^(?:兩人|三人|二人|一起|等人)?\s*/u,'');
 if(kind!=='question'){
  // Only unambiguous utterance boundaries create durable shared claims.
  const boundary=rest.match(/^(?:(?:說|説|講)\s*)?[：:]\s*/u);if(!boundary)return;
  rest=rest.slice(boundary[0].length);
 }else{
  // "我問甲和乙合作的事" can be directed at 甲 only. Without an
  // explicit boundary, require a clear plural/question predicate.
  if(!collective&&!/^(?:[：:，,]|你們|兩位|三位|各自|是否|能否|可否|有沒有|有冇|會否|會不會|怎樣|如何|覺得|對[^。！？]{1,80}(?:有甚麼|有什麼|有咩|怎樣|如何)[^。！？]{0,20}(?:看法|意見|想法|看))/u.test(rest))return;
  rest=rest.replace(/^[：:，,\s]+/u,'');
 }
 if(!rest.trim()||/(?:私下|悄悄|單獨)(?:告訴|問|說|説|講)/u.test(rest))return;
 return {actors,speech:rest.trim(),kind};
}
/** Multi-actor scenes with no confidently scoped speaker must not send
 * everybody's secret notes to the narrator. Keep an observation-only
 * lane instead, unless a named/group address was resolved. */
export function ambiguousSceneActors(s:Snapshot,scene:string,elapsed:number){
 if(elapsed!==0)return [];
 const local=localActors(s,scene);return local.length>=2?local.slice(0,8):[];
}
export function groupEngineContext(s:Snapshot,p:PreparedTurn,player:string,scope?:GroupTurn){
 const group=scope??groupTurn(s,player,p.input.scene,p.input.elapsed);if(!group)throw Error('LOCAL_GROUP_SCOPE_INVALID');
 const place=s.meta.scenes.find(x=>x.id===p.input.scene)?.title??p.input.scene;
 return (group.actors.length===1?'【單人獨立認知場景】':'【多人獨立認知場景】')+'目前地點：'+place+'；玩家向 '+group.actors.map(a=>a.name).join('、')+' 共同說話。時間不變。每位人物只可使用自己知情資料、現場公開對話及合理推測；不自動共享私人記憶。不要新增未確認的工作成果、外來消息或過往經歷。';
}
export type PublicLine={name:string;speech:string;action?:string};
export function parsePublicLine(raw:string,name:string):PublicLine{
 const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
 let row:unknown;
 try{row=JSON.parse(f?f[1]:t);}catch{
  const q=t.match(new RegExp('^'+esc(name)+'說[：:]「([^「」\\n]+)」$','u'));
  if(!q)throw Error('LOCAL_GROUP_PUBLIC_LINE_INVALID');
  row={speech:q[1]};
 }
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).join(',')!=='speech'||!('speech' in row)||typeof row.speech!=='string'||!row.speech.trim()||row.speech.length>1500||/[\r\n【】<>]/u.test(row.speech))throw Error('LOCAL_GROUP_PUBLIC_LINE_INVALID');
 const speech=row.speech.trim().replace(/[「『]/gu,'‘').replace(/[」』]/gu,'’');
 return {name,speech};
}
/** Single speaker may add one visible, non-state-changing actor action.
 * A conservative screen, not a general-purpose semantic parser. */
export function singleActionAllowed(action:string,name:string,otherNames:readonly string[]=[]){
 if(!action||action.length>240||!action.startsWith(name)||action===name||/[\r\n「」『』“”"【】<>]/u.test(action))return false;
 const body=action.slice(name.length);
 if(otherNames.some(n=>n&&n!==name&&body.includes(n)))return false;
 if(/(?:心想|暗想|心裏|心裡|內心|心中|暗自|意識到|想到|知道|認定|決定|打算|計劃|你(?:點頭|起身|答應|走|拿|伸|說|回|接受|同意)|離開|離場|走出|返回|抵達|趕到|幾個小時|數小時|翌日|翌晨|完成了|已完成|買下|交付|收到消息|聽說|聽聞)/u.test(body))return false;
 // Require something outwardly observable, not a new fact in disguise.
 return /(?:眼|眉|目光|視線|神色|表情|嘴角|笑|皺|點頭|搖頭|抬|低頭|垂|停頓|手|指|肩|呼吸|嘆|輕咳|筆|放下|端起|望|看|攤|坐|站|捏|整理|摩挲)/u.test(body);
}
export function parseSingleScene(raw:string,name:string):PublicLine{
 const t=raw.trim(),f=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
 let row:unknown;
 try{row=JSON.parse(f?f[1]:t);}catch{return parsePublicLine(raw,name);}
 if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>k!=='speech'&&k!=='action')||!('speech' in row))throw Error('LOCAL_SINGLE_SCENE_INVALID');
 const line=parsePublicLine(JSON.stringify({speech:row.speech}),name);
 const action='action' in row&&typeof row.action==='string'?row.action.trim():'';
 return singleActionAllowed(action,name)?{...line,action}:line;
}
export function renderPublicLines(lines:readonly PublicLine[]){
 return lines.map(l=>(lines.length===1&&l.action&&singleActionAllowed(l.action,l.name)?l.action+'\n\n':'')+l.name+'說：「'+l.speech+'」').join('\n\n');
}
export function readPublicLines(prose:string,actors:readonly GroupActor[]):PublicLine[]|undefined{
 let blocks=prose.trim().split(/\n\s*\n/u),action:string|undefined;
 if(actors.length===1&&blocks.length===2){
  if(!singleActionAllowed(blocks[0],actors[0].name))return;
  action=blocks[0];blocks=blocks.slice(1);
 }
 if(blocks.length!==actors.length)return;
 const out:PublicLine[]=[];
 for(let i=0;i<blocks.length;i++){const m=blocks[i].match(new RegExp('^'+esc(actors[i].name)+'說：「([^「」\\n]+)」$','u'));if(!m)return;out.push({name:actors[i].name,speech:m[1],...(action?{action}:{})});}
 return out;
}
export function groupActorEvidence(s:Snapshot,id:string){const rows=actorReports(s,id);return rows.length?rows.join('\n'):'沒有新增的已完成工作或已收到引擎消息。';}

export function groupArrival(s:Snapshot,player:string,scene:string,elapsed:number){
 const title=s.meta.scenes.find(x=>x.id===scene)?.title;
 if(elapsed!==0||!title||!arrival(player,title))return [];
 const local=Object.entries(s.meta.actorNames).filter(([id])=>actorScene(s,id,scene)).map(([id,name])=>({id,name}));
 return local.length>=2?local.slice(0,8):[];
}
export function groupArrivalContext(s:Snapshot,p:PreparedTurn,player:string){
 const local=ambiguousSceneActors(s,p.input.scene,p.input.elapsed);
 if(!local.length)throw Error('LOCAL_GROUP_ARRIVAL_INVALID');
 return '【多人場景抵達】地點：'+(s.meta.scenes.find(x=>x.id===p.input.scene)?.title??p.input.scene)+'。時間不變。可能在場的人：'+local.map(a=>a.name).join('、')+'。只描寫最新行動與眼前可見的日常反應；若玩家未明確向誰說話，可以自然詢問或等待回應，不替人物決定其掌握的消息，不強制所有人出現，不新增先前收到的消息或工作完成。';
}
