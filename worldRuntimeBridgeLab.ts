/** R23 autonomous world bridge, isolated from production. Reuses the actual
 * V3 closed-loop planner/executor. Only an explicit trusted fictional time
 * decision advances state; a prepared turn is not a committed turn. */
import {advanceLoop,type LoopWorld} from './worldKernelLoopLab.js';
import type {Worldline2PromptParts} from './worldline2Prompt.js';
export type Exposure={operatorId:string;scene:string;visibility:'public'|'scene'|'private';completed:string;failed?:string;publicFacts?:readonly string[]};
/** Accepted dialogue participants, not a physical location assertion. */
export type AcceptedGroup={version:1;basis:'accepted-group'|'accepted-single';actors:readonly {id:string;name:string}[];speech:string;kind:'question'|'claim'|'correction'};
export type LocationObservation={actorId:string;actorName:string;sceneTitle:string;kind:'present'|'departed';quote:string};
export type AcceptedLocations={version:1;observations:readonly LocationObservation[]};
export type WorldReceipt={turnId:string;acceptedId:string;at:number;scene:string;group?:AcceptedGroup;observationOnly?:true;locations?:AcceptedLocations};
export type WorldRuntime={version:1;worldId:string;revision:number;playerId:string;scene:string;loop:LoopWorld;exposures:readonly Exposure[];receipts:readonly WorldReceipt[]};
export type VisibleEvent={id:string;at:number;scene:string;description:string;result:'completed'|'failed'};
export type TurnInput={turnId:string;elapsed:number;scene:string};
export type PreparedTurn={base:string;worldId:string;revision:number;input:TurnInput;next:WorldRuntime;visible:readonly VisibleEvent[]};
const safe=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=200&&!/[\u0000-\u001f\u007f]/u.test(s);
const snapshot=(s:WorldRuntime)=>JSON.stringify(s);
export function createWorldRuntime(worldId:string,playerId:string,scene:string,loop:LoopWorld,exposures:readonly Exposure[]):WorldRuntime{
 if(!safe(worldId)||!safe(playerId)||!safe(scene)||loop.lab.actors.some(a=>a.id===playerId)||loop.kernel.actors.some(a=>a.profile.id===playerId)||loop.kernel.tick!==loop.lab.tick)throw Error('INVALID_RUNTIME');
 if(exposures.length!==loop.operators.length||new Set(exposures.map(e=>e.operatorId)).size!==exposures.length||exposures.some(e=>!loop.operators.some(o=>o.id===e.operatorId)||!safe(e.scene)||!['public','scene','private'].includes(e.visibility)||!safe(e.completed)||e.failed!==undefined&&!safe(e.failed)))throw Error('INVALID_EVENT_PROJECTION');
 for(const e of exposures){
  if(e.publicFacts!==undefined){
   const op=loop.operators.find(o=>o.id===e.operatorId)!;
   if(e.visibility!=='public'||!Array.isArray(e.publicFacts)||new Set(e.publicFacts).size!==e.publicFacts.length||e.publicFacts.some(k=>!op.effects.some(l=>l.key===k)))throw Error('INVALID_PUBLIC_FACTS');
  }
 }
 return {version:1,worldId,revision:0,playerId,scene,loop:structuredClone(loop),exposures:structuredClone(exposures),receipts:[]};
}
/** Only actual completed or failed outcomes, never plans, private reports,
 * actor balances or unexecuted effects. Public means established publication
 * in the scenario, scene means locally discoverable, not automatic knowledge. */
export function visibleEvents(w:WorldRuntime,scene=w.scene):VisibleEvent[]{
 if(!safe(scene))throw Error('INVALID_SCENE');
 return w.loop.lab.outcomes.flatMap((o,i)=>{
  const e=w.exposures.find(x=>x.operatorId===o.primitiveId);
  if(!e||e.visibility==='private'||(e.visibility==='scene'&&e.scene!==scene))return [];
  const description=o.result==='completed'?e.completed:e.failed;
  return description?[{id:w.worldId+':event:'+i,at:o.at,scene:e.scene,description,result:o.result}]:[];
 });
}
/** Prepare is side-effect free, including a zero-minute chat turn. A preview
 * with elapsed=0 never even starts a new NPC action or spends NPC stock. */
export function prepareWorldTurn(current:WorldRuntime,input:TurnInput):PreparedTurn{
 if(!safe(input.turnId)||!safe(input.scene)||!Number.isSafeInteger(input.elapsed)||input.elapsed<0||input.elapsed>100000)throw Error('INVALID_TURN');
 if(current.receipts.some(r=>r.turnId===input.turnId))throw Error('TURN_ALREADY_COMMITTED');
 const loop=input.elapsed===0?structuredClone(current.loop):advanceLoop(current.loop,input.elapsed);
 const next={...structuredClone(current),scene:input.scene,loop};
 return {base:snapshot(current),worldId:current.worldId,revision:current.revision,input:structuredClone(input),next,visible:visibleEvents(next)};
}
/** Only a trusted host acceptance may commit. The current persisted
 * checkpoint must still match the preparation base. Caller must perform CAS
 * and atomic disk/DB save; this pure function alone is not distributed CAS.
 * Recompute candidate from trusted inputs rather than trust a changed preview. */
export function commitWorldTurn(current:WorldRuntime,prepared:PreparedTurn,acceptedId:string,group?:AcceptedGroup,observationOnly?:true,locations?:AcceptedLocations):WorldRuntime{
 if(!safe(acceptedId)||prepared.worldId!==current.worldId||prepared.revision!==current.revision||prepared.base!==snapshot(current))throw Error('STALE_OR_INVALID_TURN');
 if(current.receipts.some(r=>r.acceptedId===acceptedId))throw Error('DUPLICATE_ACCEPTANCE');
 if(group!==undefined&&(!group||group.version!==1||!['accepted-group','accepted-single'].includes(group.basis)||prepared.input.elapsed!==0||!Array.isArray(group.actors)||(group.basis==='accepted-single'?group.actors.length!==1:group.actors.length<2||group.actors.length>3)||group.actors.some(a=>!a||!safe(a.id)||!safe(a.name))||new Set(group.actors.map(a=>a.id)).size!==group.actors.length||new Set(group.actors.map(a=>a.name)).size!==group.actors.length||typeof group.speech!=='string'||!group.speech.trim()||group.speech.length>4800||!['question','claim','correction'].includes(group.kind)))throw Error('INVALID_ACCEPTED_GROUP');
 if(observationOnly!==undefined&&(observationOnly!==true||group!==undefined||prepared.input.elapsed!==0))throw Error('INVALID_OBSERVATION_RECEIPT');
 if(locations!==undefined&&(!observationOnly||!locations||locations.version!==1||!Array.isArray(locations.observations)||locations.observations.length<1||locations.observations.length>8||locations.observations.some(o=>!o||!safe(o.actorId)||!safe(o.actorName)||!safe(o.sceneTitle)||!['present','departed'].includes(o.kind)||o.quote!=='你看見'+o.actorName+(o.kind==='present'?'在':'離開')+o.sceneTitle+'。')||new Set(locations.observations.map(o=>o.actorId)).size!==locations.observations.length))throw Error('INVALID_LOCATION_RECEIPT');
 const expected=prepareWorldTurn(current,prepared.input);
 if(snapshot(expected.next)!==snapshot(prepared.next))throw Error('PREVIEW_CHANGED');
 return {...expected.next,revision:current.revision+1,receipts:[...current.receipts,{turnId:prepared.input.turnId,acceptedId,at:expected.next.loop.lab.tick,scene:prepared.input.scene,...(group?{group:structuredClone(group)}:{}),...(observationOnly?{observationOnly}:{}),...(locations?{locations:structuredClone(locations)}:{})}]};
}
/** Narrator receives discoverable facts only; no separate hidden prompt,
 * no mandatory scene, no replacement of user's fixed or variable text. */
export function appendWorldEvents(parts:Worldline2PromptParts,prepared:PreparedTurn,enabled:boolean):Worldline2PromptParts{
 if(!enabled||!parts.variable.trim()||!prepared.visible.length)return parts;
 const events=prepared.visible.slice(-12).map(e=>'['+e.id+'；虛構時間 '+e.at+'] '+e.description);
 const appendix=['【世界引擎已發生的可接觸事件】','這些是獨立NPC已完成的客觀事件或現場可查資訊；並非玩家已知或已參與。只在玩家目前行動、場景或可信消息渠道相關時自然呈現，不強迫加入主線，不代玩家承諾。','目前虛構時間：'+prepared.next.loop.lab.tick+'；本輪獲准推進：'+prepared.input.elapsed, ...events].join('\n');
 return {...parts,variable:parts.variable+'\n\n'+appendix};
}
