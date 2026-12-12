/**
 * Isolated fictional simulation for Phase 3B. Start and finish are separate.
 * Actual world facts are NOT the same as any actor's beliefs. Only explicit
 * clock advances run scheduled work; chat turns do not affect the clock.
 * The caller supplies the physics/capability catalog and trusted test facts.
 */
import {composeStrategy,type Facts,type PlannerActor,type Primitive,type Stock} from './worldStrategyLab.js';
type Running={actorId:string;primitiveId:string;startedAt:number;dueAt:number;exclusive?:string};
type Outcome={at:number;actorId:string;primitiveId:string;result:'completed'|'failed';reason?:string};
export type LabWorld={
 tick:number;facts:Facts;actors:readonly PlannerActor[];running:readonly Running[];outcomes:readonly Outcome[];
};
export type CatalogEntry=Primitive&{witnesses?:readonly string[]};
export type StartResult={world:LabWorld;status:'started'|'busy'|'contended'|'consent-needed'|'unavailable'|'blocked'};
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const match=(f:Facts,key:string,value:boolean)=>own(f,key)&&f[key]===value;
const available=(s:Stock,c:Stock)=>Object.entries(c).every(([k,v])=>Number.isFinite(v)&&v>=0&&own(s,k)&&Number.isFinite(s[k])&&s[k]>=v);
const applyStock=(stock:Stock,delta:Stock,sign:number)=>{
 const next={...stock};
 for(const [key,v] of Object.entries(delta)){
  if(!own(next,key)||!Number.isFinite(v)||v<0)throw Error('INVALID_STOCK_DELTA');
  const result=next[key]+sign*v;if(!Number.isFinite(result)||result<0||result>1e6)throw Error('INVALID_STOCK_BALANCE');
  next[key]=result;
 }
 return next;
};
const replaceActor=(actors:readonly PlannerActor[],actor:PlannerActor)=>actors.map(a=>a.id===actor.id?actor:a);
function validatedCatalog(catalog:readonly CatalogEntry[]){
 const map=new Map<string,CatalogEntry>();
 for(const p of catalog){
  if(map.has(p.id)||!p.id||!Number.isSafeInteger(p.duration)||p.duration<1||p.duration>1000||!Number.isFinite(p.risk)||p.risk<0||p.risk>1)throw Error('INVALID_CATALOG');
  for(const l of [...p.requires,...p.effects])if(!l.key||['__proto__','prototype','constructor'].includes(l.key)||typeof l.value!=='boolean')throw Error('INVALID_LITERAL');
  map.set(p.id,p);
 }
 return map;
}
/** Consent is an explicit fixture input tied to the precise actor/action/recipient.
 * The simulated player is never assigned a choice or treated as an NPC.
 */
export type Consent={actorId:string;primitiveId:string;recipientId:string};
export function startLabAction(w:LabWorld,catalog:readonly CatalogEntry[],actorId:string,primitiveId:string,consent?:Consent):StartResult{
 const p=validatedCatalog(catalog).get(primitiveId),a=w.actors.find(x=>x.id===actorId);
 if(!p||!a)return {world:w,status:'unavailable'};
 if(w.running.some(r=>r.actorId===actorId))return {world:w,status:'busy'};
 if(p.contact&&(!consent||consent.actorId!==actorId||consent.primitiveId!==p.id||consent.recipientId!==p.contact))return {world:w,status:'consent-needed'};
 if(p.exclusive&&w.running.some(r=>r.exclusive===p.exclusive))return {world:w,status:'contended'};
 if(!a.capabilities.includes(p.capability)||p.risk>a.maxRisk||!p.requires.every(r=>match(a.beliefs,r.key,r.value))||!available(a.stock,p.cost))return {world:w,status:'blocked'};
 // Unknown actual prerequisites are never treated as success.
 // A false belief can motivate an attempt, but its action cannot alter truth.
 if(!p.requires.every(r=>match(w.facts,r.key,r.value)))return {world:w,status:'blocked'};
 const actor={...a,stock:applyStock(a.stock,p.cost,-1)};
 const running={actorId,primitiveId,startedAt:w.tick,dueAt:w.tick+p.duration,...(p.exclusive?{exclusive:p.exclusive}:{})};
 return {status:'started',world:{...w,actors:replaceActor(w.actors,actor),running:[...w.running,running]}};
}
export function advanceLabClock(w:LabWorld,catalog:readonly CatalogEntry[],elapsed:number):LabWorld{
 if(!Number.isSafeInteger(elapsed)||elapsed<0||elapsed>1e6||!Number.isSafeInteger(w.tick+elapsed))throw Error('INVALID_ELAPSED');
 if(elapsed===0)return w;
 const map=validatedCatalog(catalog),target=w.tick+elapsed;
 const due=[...w.running].filter(r=>r.dueAt<=target).sort((a,b)=>a.dueAt-b.dueAt||a.actorId.localeCompare(b.actorId));
 let next:LabWorld={...w,tick:target,running:w.running.filter(r=>r.dueAt>target)};
 for(const r of due){
  const p=map.get(r.primitiveId),a=next.actors.find(x=>x.id===r.actorId);
  if(!p||!a)throw Error('RUNNING_ACTION_CONTEXT_MISSING');
  if(!p.requires.every(req=>match(next.facts,req.key,req.value))){
   next={...next,outcomes:[...next.outcomes,{at:r.dueAt,actorId:r.actorId,primitiveId:r.primitiveId,result:'failed',reason:'prerequisite changed during action'}]};continue;
  }
  // Deterministic success fixture only. No probability sampling or LLM truth.
  const facts={...next.facts};
  for(const e of p.effects)facts[e.key]=e.value;
  const witnesses=new Set([a.id,...(p.witnesses||[])]);
  const actors=next.actors.map(x=>{
   if(!witnesses.has(x.id))return x;
   const beliefs={...x.beliefs};for(const e of p.effects)beliefs[e.key]=e.value;
   return {...x,beliefs,...(x.id===a.id?{stock:applyStock(x.stock,p.gain,1)}:{})};
  });
  next={...next,facts,actors,outcomes:[...next.outcomes,{at:r.dueAt,actorId:r.actorId,primitiveId:r.primitiveId,result:'completed'}]};
 }
 return next;
}
export function proposeLabStrategies(w:LabWorld,catalog:readonly CatalogEntry[],knownOccupied:Readonly<Record<string,readonly string[]>>={}){
 // A denied booking or explicit local observation may inform replanning.
 // Do not pass secret occupancy of other actors to every planner.
 return w.actors.filter(a=>!w.running.some(r=>r.actorId===a.id)).map(actor=>({actorId:actor.id,...composeStrategy(actor,catalog,{blockedFirstExclusive:Object.hasOwn(knownOccupied,actor.id)?knownOccupied[actor.id]:[]})}));
}
