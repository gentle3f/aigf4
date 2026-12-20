/** Strict route projection. Explicit address is intent, never presence.
 * Caller must supply independently validated current-tick location evidence.
 * Missing evidence always fails closed to public observation. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import {presence,type LocationEvidence} from './worldRuntimeLocalPresenceR74.js';
import {groupTurn,readPublicLines,type GroupActor,type GroupTurn} from './worldRuntimeLocalGroupR70.js';
import {addressed,follow} from './worldRuntimeLocalKnowledgeR67.js';
export type Candidate=GroupActor&{presence:ReturnType<typeof presence>};
export type Route={kind:'group';group:GroupTurn}|{kind:'single';actor:GroupActor;continuation?:true}|{kind:'observe';candidates:Candidate[]}|{kind:'elapsed'};
const collective=/^(?:我)?(?:想|要|先|再|繼續)?(?:當面|直接)?(?:向|對)?(?:詢問|請教|請問|問|告訴|通知|更正|對)\s*(?:在場的)?(?:所有人|大家|眾人|兩人|二人|三人|他們|她們|你們)/u;
/** Last accepted single speaker, not a name mentioned in narration.
 * Native history may contain the pending user row at draft time. */
export function acceptedContinuation(n:Native,s:Snapshot,scene:string):GroupActor|undefined{
 const r=s.world.receipts.at(-1);
 if(!r||r.scene!==scene||r.at!==s.world.loop.lab.tick||r.group?.basis!=='accepted-single'||r.group.actors.length!==1)return;
 const latest=n.history.at(-1)?.role==='user'?n.history.slice(0,-1):n.history;
 const u=latest.at(-2),a=latest.at(-1),actor=r.group.actors[0];
 const prose=(a?.content as {text?:string}|undefined)?.text;
 if(u?.role!=='user'||u.id!==r.turnId||a?.role!=='model'||a.id!==r.acceptedId||typeof prose!=='string'||!readPublicLines(prose,r.group.actors))return;
 const name=s.meta.actorNames[actor.id];if(!name)return;
 return {id:actor.id,name};
}
export function verifiedRoute(s:Snapshot,player:string,scene:string,elapsed:number,evidence:readonly LocationEvidence[]=[],prior?:GroupActor):Route{
 if(elapsed!==0)return {kind:'elapsed'};
 const roster=Object.entries(s.meta.actorNames).map(([id,name])=>({id,name,presence:presence(s,id,scene,evidence)}));
 const confirmed=roster.filter(a=>a.presence==='confirmed').map(a=>a.id);
 const attempted=roster.filter(a=>addressed(a.name,player));
 const observe=():Route=>({kind:'observe',candidates:roster.filter(a=>a.presence==='confirmed'||a.presence==='possible'||attempted.some(b=>b.id===a.id)).slice(0,8)});
 if(scene!==s.world.scene)return observe();
 if(collective.test(player.trim())){
  const g=groupTurn(s,player,scene,elapsed,confirmed);
  return g?{kind:'group',group:g}:observe();
 }
 const requested=groupTurn(s,player,scene,elapsed,roster.map(a=>a.id));
 if(requested)return requested.actors.every(a=>confirmed.includes(a.id))?{kind:'group',group:requested}:observe();
 if(attempted.length===1&&confirmed.includes(attempted[0].id)&&(!/^(?:、|和|與|及|跟|同|以及)/u.test(player.slice(player.indexOf(attempted[0].name)+attempted[0].name.length).trim()))){
  const {id,name}=attempted[0];return {kind:'single',actor:{id,name}};
 }
 if(!attempted.length&&prior&&confirmed.includes(prior.id)&&follow(player)&&!/(?:他|她|佢)\s*(?:們|的|嘅|嗰|、|和|與|及|跟|同|以及)/u.test(player.trim().split(/[：:，,。！？]/u)[0]))return {kind:'single',actor:prior,continuation:true};
 return observe();
}
/** Shared canonical speaker scope for runtime and sealed native draft. */
export function verifiedSpeakers(route:Route,player:string):GroupTurn|undefined{
 if(route.kind==='group')return route.group;
 if(route.kind!=='single')return;
 const name=route.actor.name;
 const m=player.trim().match(/^(?:我)?(?:想|要|先|再|繼續)?(?:直接|私下|悄悄|當面)?(告訴|通知|更正|對)([^：:]+)[：:]\s*([\s\S]{1,4800})$/u);
 const names=route.continuation?[name,'他','她','佢']:[name];
 const explicit=m&&names.some(x=>[x,x+'說',x+'説',x+'講'].includes(m[2]))&&m[3].trim()?m:undefined;
 const kind=explicit?(explicit[1]==='更正'?'correction':'claim'):'question';
 return {actors:[route.actor],speech:explicit?.[3].trim()||player.trim().slice(0,4800),kind};
}
export function observationContext(s:Snapshot,scene:string,player:string,evidence:readonly LocationEvidence[]=[],prior?:GroupActor){
 const route=verifiedRoute(s,player,scene,0,evidence,prior);
 if(route.kind!=='observe')throw Error('LOCAL_OBSERVATION_SCOPE_INVALID');
 const title=s.meta.scenes.find(x=>x.id===scene)?.title??scene;
 const candidates=route.candidates.map(x=>x.name+'（'+(x.presence==='confirmed'?'已確認在場':x.presence==='possible'?'可能在附近':x.presence==='absent'?'現時不在此處':'位置未核實')+'）').join('、');
 return '【位置未核實／公開觀察】目前地點：'+title+'。'+(candidates?'相關人物：'+candidates+'。':'未有確認在場人物。')+'玩家可以尋找、查看或嘗試呼喚。只描寫環境、可見動作、尋找或等待的過程；不要把呼喚當成已接觸，不替任何未核實人物作知情回應，不聲稱未確認人物已聽到玩家的說法。保留玩家的行動意圖，不自動推進時間。若情節中確實直接目擊人物，可以獨立一段清楚寫明「你看見某人在'+title+'。」或「你看見某人離開'+title+'。」（某人換成實際姓名）；沒有目擊就不寫，不必讓任何人物出現。';
}
