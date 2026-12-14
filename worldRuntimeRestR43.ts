/** R43: separate player-only rest from independent world narration.
 * A deliberately narrow explicit-intent lane, NOT a general action classifier.
 * The player frame is rendered from the confirmed input, not model prose.
 * Only source-scoped NPC cutaways may accompany it. */
import type {PreparedTurn,VisibleEvent} from './worldRuntimeBridgeLab.js';
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import {visibleEvents} from './worldRuntimeBridgeLab.js';
import type {Worldline} from './worldline.js';
import {normalizeHongKongTraditional} from './traditionalChinese.js';
import {decodeVpsWorkflow} from './vpsWorkflow.js';
import {extractWardrobeEnvelope,normalizeWardrobeState} from './wardrobe.js';
import type {PilotJob} from './generationQueuePilot.js';
import type {SingleFinalizeContext} from './serverTurnFinalizer.js';
import type {Content} from './managers.js';
export function exclusiveRest(player:string){
 const clauses=player.trim().split(/[，。！？；,!?;\n]+/u).map(x=>x.trim()).filter(Boolean);
 if(!clauses.length)return false;
 const time=/^(?:時間推進|直接過)\s*[0-9一二兩三四五六七八九十]+\s*(?:個)?(?:小時|鐘|天|日)$/u;
 const rest=/^(?:期間)?(?:我)?(?:而家)?(?:想|要|會)?(?:只|只係|只想|淨係)?(?:休息|瞓覺|睡覺)(?:\s*[0-9一二兩三四五六七八九十]+\s*(?:個)?(?:小時|鐘|天|日))?$/u;
 const deny=/^(?:唔好|不要|不|別|唔使|毋須|不用)(?:替我|代我|幫我)?(?:跳時間|推進時間|工作|接(?:任何)?新工作|簽(?:任何)?(?:新)?合約|登記|報名|付款|接受邀請|作(?:出)?(?:任何)?承諾)(?:或(?:付款|報名|登記|簽約))?$/u;
 return clauses.some(c=>rest.test(c))&&clauses.every(c=>time.test(c)||rest.test(c)||deny.test(c));
}
export type RestEvent={id:string;actor:string;description:string;at:number};
export function restEvents(s:Snapshot,prep:PreparedTurn):RestEvent[]{
 const prior=new Set(visibleEvents(s.world,prep.input.scene).map(e=>e.id));
 return prep.visible.filter(e=>!prior.has(e.id)).flatMap(e=>{
  const prefix=prep.next.worldId+':event:',i=e.id.startsWith(prefix)?Number(e.id.slice(prefix.length)):-1;
  const o=prep.next.loop.lab.outcomes[i],actor=o&&s.meta.actorNames[o.actorId];
  return actor?[{id:e.id,actor,description:e.description,at:e.at}]:[];
 }).slice(-8);
}
export function restScopePrompt(s:Snapshot,prep:PreparedTurn,player:string){
 if(!exclusiveRest(player))return '';
 const events=restEvents(s,prep);
 return [
 '【本輪玩家／世界分離模式：R43】玩家明確只要求休息。程式會另外寫入玩家的休息與已確認時間，不需要你代寫、補寫或推進玩家行動。',
 '你的輸出只可以是其他 NPC 的獨立鏡頭。每個鏡頭須以 <npc_cutaway event="事件ID">小說正文</npc_cutaway> 包住（最多三段），以該事件真實執行者的姓名開始。只能選以下新完成事件，不必全部寫。鏡頭不出現玩家、主角、玩家的職稱或其對話／行動；不可稱玩家親歷、知道或參與。其他 NPC 的自然對話及環境細節可以保留。不要額外寫玩家的休息、過場或評論。',
 '如不適合寫任何鏡頭，輸出 <npc_cutaway none="true"></npc_cutaway>。衣著欄位如無變動可省略。程式會組合場面；不要輸出其他正文。',
 ...events.map(e=>JSON.stringify(e))
 ].join('\n');
}
function playerLabels(w:Worldline){
 const p=normalizeHongKongTraditional(w.protagonist||'');
 return [...new Set(p.split(/[，,、；;：:。\s（）()]+/u).filter(x=>x.length>=2&&x.length<=12))];
}
export function chooseRestCutaways(text:string,events:RestEvent[],w:Worldline){
 const raw=text.trim();
 if(!raw||raw==='<npc_cutaway none="true"></npc_cutaway>')return [];
 const re=/<npc_cutaway event="([^"<>]+)">([\s\S]*?)<\/npc_cutaway>/gu;
 const matches=[...raw.matchAll(re)];
 if(!matches.length||matches.length>3||raw.replace(re,'').trim())return [];
 const seen=new Set<string>(),labels=playerLabels(w),out:string[]=[];
 for(const m of matches){
  const e=events.find(x=>x.id===m[1]),prose=normalizeHongKongTraditional(m[2].trim());
  // A quoted NPC-to-NPC "you" is not the player. Reject second-person
  // narration outside balanced dialogue; player names remain forbidden
  // everywhere, including inside dialogue. Keep independent valid scenes.
  const outside=prose.replace(/「[^「」]*」|『[^『』]*』|“[^“”]*”/gu,'');
  if(!e||seen.has(e.id)||!prose.startsWith(e.actor)||prose.length>1800||prose.length<10||/<[^>]+>|(?:主角|玩家)/u.test(prose)||/[「」『』“”]/u.test(outside)||/(?:你|妳|閣下|您)/u.test(outside)||labels.some(x=>prose.includes(x)))continue;
  seen.add(e.id);out.push(prose);
 }
 return out;
}
export function renderRestFrame(elapsed:number,cutaways:string[],world?:Worldline){
 const span=elapsed===0?'這一刻':elapsed===24?'這一日':elapsed===48?'這兩日':elapsed+'個小時';
 const first=world?.protagonist.split(/[，,、；;：:。\s（）()]+/u)[0]??'';
 const subject=/^[\p{Script=Han}]{2,4}$/u.test(first)&&!['玩家','主角','自己','普通人'].includes(first)?first:'你';
 const start=span+'，'+subject+'沒有安排其他行動，只按自己的意思休息。';
 const end=elapsed===0?'時間仍停在原先的時段。':'休息的時間已過。';
 return cutaways.length?[start,'——同一段時間，另一邊——',...cutaways,end].join('\n\n'):start+end;
}

/** Valid workflow required; a rejected or out-of-scope optional cutaway is
 * never published. The explicit rest action and clock still complete.
 * No provider wardrobe changes are accepted on this narrow lane. */
export function finalizeScopedRest(job:PilotJob,ctx:SingleFinalizeContext,w:Worldline,s:Snapshot,prep:PreparedTurn):Content{
 const wf=decodeVpsWorkflow(job);
 if(wf.version!==1||!exclusiveRest(ctx.latestUserMessage))throw Error('REST_SCOPE_INVALID');
 const raw=wf.decision.decision==='revise'?wf.decision.revisedResponse:wf.parts.join('\n');
 const cleaned=extractWardrobeEnvelope(raw,ctx.wardrobe,ctx.wardrobeParticipants).visibleText;
 const cutaways=chooseRestCutaways(cleaned,restEvents(s,prep),w);
 return {text:renderRestFrame(prep.input.elapsed,cutaways,w),wardrobeState:normalizeWardrobeState(ctx.wardrobe)};
}
