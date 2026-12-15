/** R59: finite, recoverable NPC effort, never currency or inventory.
 * Recovery is a deterministic fictional-time event, not a chat-turn bonus. */
import type {LoopWorld} from './worldKernelLoopLab.js';
export type RestCycle={version:1;actors:Readonly<Record<string,{capacity:number;idleHours:number;recovered:number}>>};
export const RECOVERY_HOURS=8;
/** Derive original capacity from actual debits, not invented extra stock.
 * Only actors whose effort has no other gain operator participate. */
export function validateRestCycle(w:LoopWorld){
 const cycle=w.restCycle;if(cycle===undefined)return;
 if(!cycle||cycle.version!==1||!cycle.actors||typeof cycle.actors!=='object'||Array.isArray(cycle.actors))throw Error('INVALID_LOCAL_REST_CYCLE');
 for(const [id,r] of Object.entries(cycle.actors)){
  const a=w.lab.actors.find(a=>a.id===id),k=w.kernel.actors.find(a=>a.profile.id===id);
  if(!a||!k||!r||!Number.isSafeInteger(r.capacity)||r.capacity<1||r.capacity>1000||!Number.isSafeInteger(r.idleHours)||r.idleHours<0||r.idleHours>=RECOVERY_HOURS||!Number.isSafeInteger(r.recovered)||r.recovered<0||!Number.isSafeInteger(a.stock.effort)||a.stock.effort<0||a.stock.effort>r.capacity||a.stock.effort!==k.profile.stock.effort)throw Error('INVALID_LOCAL_REST_ACTOR');
 }
}
export function syncRestCycle(w:LoopWorld):LoopWorld{
 if(!w.restCycle)return w;
 validateRestCycle(w);
 const actors={...w.restCycle.actors};let changed=false;
 for(const a of w.lab.actors){
  if(Object.hasOwn(actors,a.id))continue;
  const ops=w.operators.filter(o=>o.actorId===a.id);
  if(!Number.isSafeInteger(a.stock.effort)||a.stock.effort<0||!a.capabilities.includes('work')||ops.some(o=>(o.gain.effort??0)>0))continue;
  const byId=new Map(ops.map(o=>[o.id,o]));
  const spent=w.attempts.filter(x=>x.actorId===a.id&&x.result==='started').reduce((sum,x)=>sum+(byId.get(x.operatorId)?.cost.effort??0),0);
  const capacity=a.stock.effort+spent;
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>1000)continue;
  actors[a.id]={capacity,idleHours:0,recovered:0};changed=true;
 }
 return changed?{...w,restCycle:{version:1,actors}}:w;
}
export function enableRestCycle(w:LoopWorld):LoopWorld{return syncRestCycle(w.restCycle?w:{...w,restCycle:{version:1,actors:{}}});}
export function nextRestAt(w:LoopWorld):number{
 if(!w.restCycle)return Infinity;
 let at=Infinity;
 for(const a of w.lab.actors){
  const r=w.restCycle.actors[a.id];
  if(!r||a.stock.effort>=r.capacity||w.lab.running.some(x=>x.actorId===a.id))continue;
  at=Math.min(at,w.lab.tick+RECOVERY_HOURS-r.idleHours);
 }
 return at;
}
/** Called after completing the interval, but uses the pre-interval running
 * set so working until this boundary does not count as resting. */
export function accrueRest(before:LoopWorld,after:LoopWorld,elapsed:number):LoopWorld{
 if(!before.restCycle||elapsed<=0)return after;
 const rows={...before.restCycle.actors},wake=new Set(after.wake);
 const actors=after.lab.actors.map(a=>{
  const r=rows[a.id];if(!r)return a;
  if(before.lab.running.some(x=>x.actorId===a.id)){rows[a.id]={...r,idleHours:0};return a;}
  const old=before.lab.actors.find(x=>x.id===a.id);
  if(!old||old.stock.effort>=r.capacity||a.stock.effort>=r.capacity){rows[a.id]={...r,idleHours:0};return a;}
  const hours=r.idleHours+elapsed,gain=Math.min(r.capacity-a.stock.effort,Math.floor(hours/RECOVERY_HOURS));
  const effort=a.stock.effort+gain;
  rows[a.id]={...r,idleHours:effort>=r.capacity?0:hours%RECOVERY_HOURS,recovered:r.recovered+gain};
  if(!gain)return a;
  // Reconsider affordable existing goals; do not clear failed/consent blocks.
  wake.add(a.id);return {...a,stock:{...a.stock,effort}};
 });
 const stocks=new Map(actors.map(a=>[a.id,a.stock]));
 return {...after,restCycle:{version:1,actors:rows},wake:[...wake].sort(),lab:{...after.lab,actors},kernel:{...after.kernel,actors:after.kernel.actors.map(a=>({...a,profile:{...a.profile,stock:{...stocks.get(a.profile.id)!}}}))}};
}
