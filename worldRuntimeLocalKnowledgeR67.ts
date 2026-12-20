import {groupTurn,readPublicLines} from './worldRuntimeLocalGroupR70.js';
/** R67 character-local dialogue projection. The omniscient story is not
 * a character's memory. A scoped conversation is used only when the
 * current scene and addressee are unambiguous. No extra inference call. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import type {PreparedTurn} from './worldRuntimeBridgeLab.js';
import {actorBible,bibleRoster,validateLocalBible,type LocalBible} from './worldRuntimeLocalBibleR60.js';
import {compileAnchors,type Anchor} from './worldRuntimeLocalIdentityR66.js';
type Msg={role:'user'|'assistant';content:string};
const txt=(m:{content?:unknown}|undefined)=>String((m?.content as {text?:string})?.text??'');
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const actorScene=(s:Snapshot,id:string,scene:string)=>s.world.exposures.some(e=>e.scene===scene&&s.world.loop.operators.some(o=>o.id===e.operatorId&&o.actorId===id));
export const addressed=(name:string,player:string)=>new RegExp('^(?:我)?(?:想|要|先|再|繼續)?(?:直接|私下|悄悄|當面)?(?:向|跟|同|對)?'+
 '(?:(?:問|詢問|請教|告訴|通知|更正|請問|說給|打招呼)'+esc(name)+'|'+esc(name)+'(?:請教|詢問|問|說|説|講|打招呼|[：:]))','u').test(player.trim());
export const follow=(player:string)=>/^(?:我)?(?:想|要|先|再|繼續)?(?:聽(?:他|她|佢)(?:談|說|説|講|解釋|回答)|問(?:他|她|佢)|向(?:他|她|佢)(?:請教|詢問)|(?:告訴|更正|通知)(?:他|她|佢)|請(?:他|她|佢)(?:解釋|談|說|説|講))/u.test(player.trim());
export const arrival=(player:string,sceneTitle:string)=>['去','前往','到','返回','返'].some(v=>player.trim().replace(/^我/u,'').replace(/[。！!\s]+$/u,'')===v+sceneTitle);
/** Do not turn a question about B into B being the current speaker. */
export function dialogueActor(s:Snapshot,player:string,scene:string,elapsed:number,n:Native){
 if(elapsed!==0)return undefined;
 const local=Object.entries(s.meta.actorNames).filter(([id])=>actorScene(s,id,scene));
 const title=s.meta.scenes.find(x=>x.id===scene)?.title??scene;
 if(local.length===1&&arrival(player,title))return {id:local[0][0],name:local[0][1]};
 if(scene!==s.world.scene)return undefined;
 const direct=local.filter(([,name])=>addressed(name,player));
 if(direct.length===1)return {id:direct[0][0],name:direct[0][1]};
 if(direct.length||!follow(player)||local.length!==1)return undefined;
 const r=s.world.receipts.at(-1);if(!r||r.observationOnly||r.scene!==scene)return undefined;
 const last=n.history.find(m=>m.id===r.turnId);
 const reply=n.history.find(m=>m.id===r.acceptedId);
 const [id,name]=local[0];
 if(!txt(reply).includes(name)||(!addressed(name,txt(last))&&!follow(txt(last))&&!arrival(txt(last),title)))return undefined;
 return {id,name};
}
/** A published result is discoverable, not automatically learned. A
 * delivered report or own completed action is actual actor-local evidence. */
export function actorReports(s:Snapshot,id:string){
 const w=s.world.loop,actor=w.kernel.actors.find(a=>a.profile.id===id);if(!actor)return [];
 const out:string[]=[];
 for(const known of actor.inbox.slice(-24)){
  const report=w.kernel.reports.find(r=>r.id===known.reportId);if(!report)continue;
  const source=w.lab.outcomes.filter(o=>o.actorId===report.origin&&o.result==='completed'&&report.evidenceId.startsWith('loop-outcome:'+o.at+':')&&w.operators.some(op=>op.id===o.primitiveId&&op.effects.some(e=>e.key===report.key&&e.value===report.value)));
  if(source.length!==1)continue;const e=s.world.exposures.find(x=>x.operatorId===source[0].primitiveId);
  if(!e||report.origin!==id&&e.visibility!=='public')continue;
  out.push((report.origin===id?'本人完成：':'已收到'+(s.meta.actorNames[report.origin]??'他人')+'的消息：')+e.completed+'（'+(report.confidence==='firm'?'確定記錄':'暫定消息')+'，T'+known.at+'）');
 }
 return [...new Set(out)].slice(-12);
}
/** Same-scene encounters only, tied to accepted user/reply IDs. Unknown
 * imported history is not silently promoted to a witness record. */
export function actorConversation(n:Native,s:Snapshot,id:string,scene:string):Msg[]{
 const name=s.meta.actorNames[id],title=s.meta.scenes.find(x=>x.id===scene)?.title??scene;
 const local=Object.keys(s.meta.actorNames).filter(k=>actorScene(s,k,scene));
 const byId=new Map(n.history.map(m=>[m.id,m])),rows:Msg[][]=[];
 let open=false;
 for(const r of s.world.receipts.slice(-200)){
  if(r.observationOnly){open=false;continue;}
  if(r.scene!==scene){open=false;continue;}
  const u=byId.get(r.turnId),a=byId.get(r.acceptedId);if(u?.role!=='user'||a?.role!=='model')continue;
  const player=txt(u),prose=txt(a).split(/\n\s*[—─]{2,}\s*\n/u)[0];
  const group=r.group??groupTurn({...s,world:{...s.world,scene:r.scene}},player,r.scene,0);
  if(group){const lines=readPublicLines(prose,group.actors);if(lines&&group.actors.some(a=>a.id===id))rows.push([{role:'user',content:player.slice(0,1600)},{role:'assistant',content:prose.slice(0,3000)}]);open=false;continue;}
  const direct=addressed(name,player);
  const allowed=direct||(open&&follow(player)&&local.length===1)||(local.length===1&&arrival(player,title));
  if(!allowed){open=false;continue;}
  if(!prose.includes(name)){open=false;continue;}
  open=true;
  rows.push([{role:'user',content:player.slice(0,1600)},{role:'assistant',content:prose.slice(0,3000)}]);
 }
 let budget=10000;const selected:Msg[][]=[];
 for(const pair of rows.slice(-8).reverse()){const len=pair.reduce((a,m)=>a+m.content.length,0);if(len>budget)break;budget-=len;selected.unshift(pair);}
 return selected.flat();
}
export function dialogueEngineContext(s:Snapshot,prep:PreparedTurn,name:string){
 const matches=Object.entries(s.meta.actorNames).filter(([,v])=>v===name);
 if(matches.length!==1||!actorScene(s,matches[0][0],prep.input.scene)||prep.input.elapsed!==0)throw Error('LOCAL_DIALOGUE_SCOPE_INVALID');
 const id=matches[0][0],title=s.meta.scenes.find(x=>x.id===prep.input.scene)?.title??prep.input.scene;
 const known=actorReports(s,id);
 return ['【人物獨立認知場景】目前地點：'+title+'；可能在場的人物：'+name+'。時間不變；不得聲稱本輪完成未有引擎成果的長時間測試、工作或行程。可寫正在進行的工作、短暫示範及已有成果。抵達場景時先描寫抵達，不強制對話或假定人物一定在場。','以下是此人物自己的已完成行動及確實收到的消息，不是全世界的狀態。',...known,'已公開但未有接觸記錄的其他成果，可由人物提出查閱或詢問；不可直接引用其未曾接觸的細節。日常常識、本人職業知識和已確認共同背景照常使用，不需每件事有引擎報告。'].join('\n');
}
export function dialogueSystem(n:Native,s:Snapshot,b:LocalBible|undefined,anchors:Anchor[],actor:{id:string;name:string},fixed:string,director:string){
 const a=bibleRoster(n).find(a=>a.name===actor.name),common=validateLocalBible(b,n).world['共同常識（當地普遍知悉）'];
 return [fixed,'【人物獨立認知】今輪只寫最新行動、當前地點及本地自然反應，不切到別處。抵達新場景時自然承接移動，不強行開始對話。人物可運用職業常識、本人過往、公開常識、已確認關係與以下親歷資料；不是只會背誦紀錄。角色可以有推測、偏見或不確定的見解，但須自然區別知道與猜測。玩家在本輪明確告知的事情可以聽到，提問本身不是證據。其他角色私下說過的話、讀者看過的鏡頭、未經傳遞的計劃不等於本人知道。不要虛構過去曾聽某人說過某事來補知識缺口。尤其是具體新事故、政治消息、停業停水、公告、成交、日期或他人秘密：沒有來源就不要把它們寫成已有傳聞；可以提出可能性或表示打算查證。一般背景、個人常識和不改變世界狀態的生活細節則可以自然創作。不知道細節時仍可根據專業及本人經驗作有內容的回答、提出問題或尋找消息，不必反覆說不知道。不要代玩家作新決定。','人物：'+actor.name+'；身份：'+(a?.role??'')+'；自身動機：'+(s.meta.actorMotives?.[actor.id]??a?.motivation??'')+'；既有與玩家關係：'+(a?.relationship??''),common?'【作者確認的當地共同常識】'+common:'',actorBible(n,b,actor.name),compileAnchors(anchors,'','',actor.name),director].filter(Boolean).join('\n\n');
}
