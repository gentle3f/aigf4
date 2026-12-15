/** Closed-loop World Kernel lab. Immutable checkpoints, explicit fictional
 * time, reviewed fictional operators only. No live story or provider calls.
 * A completed action may emit an observation, which can trigger another
 * actor's plan. Invitations remain pending; no simulated player decisions.
 */
import {createKernel,observe,advanceKernel,localBeliefs,reviseActorGoals,type Kernel,type Report,type Channel} from './worldKernelLab.js';
import {startLabAction,advanceLabClock,type LabWorld,type CatalogEntry} from './worldMultiActorLab.js';
import {composeStrategy,type PlannerActor,type Facts,type Literal,type Objective} from './worldStrategyLab.js';
import {syncRestCycle,nextRestAt,accrueRest,type RestCycle} from './worldRuntimeLocalRestR59.js';
export type Operator=CatalogEntry&{actorId:string;reportTopic?:string};
type Attempt={at:number;actorId:string;operatorId:string;result:string};
/** Optional evidence-triggered NPC life stages; never a player instruction. */
export type GoalTransition={id:string;actorId:string;from:Literal;when:readonly Literal[];goals:readonly Objective[];evidenceKey:string};
export type GoalChange={id:string;actorId:string;at:number;evidenceId:string;receivedThrough:number;previous:readonly Objective[];next:readonly Objective[]};
export type LoopWorld={
 kernel:Kernel;lab:LabWorld;operators:readonly Operator[];
 attempts:readonly Attempt[];wake:readonly string[];
 blocked:Readonly<Record<string,readonly string[]>>;
 waiting:Readonly<Record<string,string>>;
 restCycle?:RestCycle;
 transitions?:readonly GoalTransition[];goalChanges?:readonly GoalChange[];
};
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const actorRules=(w:LoopWorld,id:string)=>w.operators.filter(o=>o.actorId===id);
const catalog=(w:LoopWorld)=>Object.fromEntries(w.kernel.actors.map(a=>[a.profile.id,actorRules(w,a.profile.id)]));
const enqueue=(w:LoopWorld,ids:readonly string[]):LoopWorld=>({...w,wake:[...new Set([...w.wake,...ids])].sort()});
const key=(id:string)=>JSON.stringify(id);
export function createLoop(actors:readonly PlannerActor[],channels:readonly Channel[],facts:Facts,operators:readonly Operator[]):LoopWorld{
 const kernel=createKernel(actors,channels);
 if(new Set(operators.map(o=>o.id)).size!==operators.length||operators.some(o=>!actors.some(a=>a.id===o.actorId)||!o.id||!Number.isSafeInteger(o.duration)||o.duration<1||o.duration>1000||o.witnesses?.length))throw Error('INVALID_LOOP_OPERATORS');
 // Actor-local effects are observed only through the kernel, not automatically
 // copied to other actors by the executor. Channel topics control disclosure.
 return {kernel,lab:{tick:0,facts:structuredClone(facts),actors:structuredClone(actors),running:[],outcomes:[]},operators:structuredClone(operators),attempts:[],wake:actors.map(a=>a.id).sort(),blocked:{},waiting:{}};
}
export function observeLoop(w:LoopWorld,report:Report,witnesses:readonly string[]):LoopWorld{
 if(report.id.startsWith('loop-result:'))throw Error('RESERVED_REPORT_ID');
 return {...w,kernel:observe(w.kernel,report,witnesses)};
}
function clearBlock(w:LoopWorld,id:string):LoopWorld{
 const blocked={...w.blocked},waiting={...w.waiting};delete blocked[key(id)];delete waiting[key(id)];
 return {...w,blocked,waiting};
}
function deliver(w:LoopWorld,elapsed:number):LoopWorld{
 const count=w.kernel.decisions.length;
 const kernel=advanceKernel(w.kernel,elapsed,catalog(w));
 let next={...w,kernel};
 const changed=[...new Set(kernel.decisions.slice(count).map(d=>d.actorId))];
 for(const id of changed)next=clearBlock(next,id);
 return changed.length?enqueue(next,changed):next;
}
function syncStocks(w:LoopWorld):LoopWorld{
 return {...w,kernel:{...w.kernel,actors:w.kernel.actors.map(a=>({...a,profile:{...a.profile,stock:{...w.lab.actors.find(x=>x.id===a.profile.id)!.stock}}}))}};
}
function syncActor(w:LoopWorld,id:string):LoopWorld{
 const a=w.kernel.actors.find(x=>x.profile.id===id);
 if(!a)throw Error('UNKNOWN_LOOP_ACTOR');
 const beliefs=localBeliefs(w.kernel,id);
 return {...w,lab:{...w.lab,actors:w.lab.actors.map(x=>x.id===id?{...x,goals:a.profile.goals,beliefs}:x)}};
}
function attempt(w:LoopWorld,id:string):LoopWorld{
 if(w.lab.running.some(r=>r.actorId===id))return w;
 let next=syncActor(w,id);
 const actor=next.lab.actors.find(a=>a.id===id)!;
 const blocked=[...(next.blocked[key(id)]||[])];
 const rules=actorRules(next,id);
 // A denial only reveals that specific requested resource is occupied.
 // Other actors' private schedules are not supplied to the planner.
 const denied=new Set<string>();const prior=next.waiting[key(id)];if(prior)denied.add(prior);
 for(let i=0;i<rules.length+1;i++){
  const plan=composeStrategy(actor,rules.filter(r=>!blocked.includes(r.id)),{blockedFirstExclusive:[...denied]}).plan;
  if(!plan)break;
  const p=plan.steps[0];
  const result=startLabAction(next.lab,next.operators,id,p.id);
  next={...next,lab:result.world,attempts:[...next.attempts,{at:next.kernel.tick,actorId:id,operatorId:p.id,result:result.status}]};
  if(result.status==='started'){const waiting={...next.waiting};delete waiting[key(id)];return syncStocks({...next,waiting,blocked:{...next.blocked,[key(id)]:blocked}});}
  if(result.status==='consent-needed'){
   // Try ordinary independent alternatives but do not grant acceptance.
   blocked.push(p.id);continue;
  }
  if(result.status==='contended'&&p.exclusive){denied.add(p.exclusive);next={...next,waiting:{...next.waiting,[key(id)]:p.exclusive}};continue;}
  blocked.push(p.id);
 }
 return {...next,blocked:{...next.blocked,[key(id)]:blocked}};
}
/** Only received firm evidence, not omniscient actual facts, may trigger
 * an actor's declared change of goals. One transition per actor per tick,
 * never while work is underway. Re-evaluate on subsequent real events. */
function evolveGoals(w:LoopWorld):LoopWorld{
 if(!w.transitions?.length)return w;
 let next=w;
 for(const id of next.kernel.actors.map(a=>a.profile.id).sort()){
  if(next.lab.running.some(r=>r.actorId===id)||(next.goalChanges??[]).some(c=>c.actorId===id&&c.at===next.kernel.tick))continue;
  const a=next.kernel.actors.find(x=>x.profile.id===id)!;
  const beliefs=localBeliefs(next.kernel,id);
  const watermark=(next.goalChanges??[]).filter(c=>c.actorId===id).reduce((n,c)=>Math.max(n,c.receivedThrough),0);
  const options=next.transitions!.filter(t=>t.actorId===id&&a.profile.goals.some(g=>g.key===t.from.key&&g.value===t.from.value)&&!(next.goalChanges??[]).some(c=>c.id===t.id)&&t.when.every(l=>own(beliefs,l.key)&&beliefs[l.key]===l.value));
  for(const t of options){
   const expected=t.when.find(l=>l.key===t.evidenceKey);
   if(!expected)continue;
   const received=a.inbox.map((i,index)=>({i,index,r:next.kernel.reports.find(r=>r.id===i.reportId)!})).filter(x=>x.r&&x.r.key===t.evidenceKey);
   // Latest per origin; an older report must not trigger a new life stage.
   const latest=received.filter(x=>!received.some(y=>y.r.origin===x.r.origin&&y.r.revision>x.r.revision));
   const witness=latest.filter(x=>x.index>=watermark&&x.r.confidence==='firm'&&x.r.value===expected.value).sort((x,y)=>y.i.at-x.i.at||x.r.id.localeCompare(y.r.id))[0];
   if(!witness)continue;
   const kernel=reviseActorGoals(next.kernel,id,t.goals,witness.r.evidenceId,catalog(next));
   next={...next,kernel,goalChanges:[...(next.goalChanges??[]),{id:t.id,actorId:id,at:kernel.tick,evidenceId:witness.r.evidenceId,receivedThrough:a.inbox.length,previous:a.profile.goals,next:t.goals}]};
   next=enqueue(clearBlock(next,id),[id]);
   break;
  }
 }
 return next;
}
function settle(w:LoopWorld):LoopWorld{
 w=evolveGoals(w);
 const ids=w.wake;let next:LoopWorld={...w,wake:[]};
 for(const id of ids)next=attempt(next,id);
 return next;
}
function complete(w:LoopWorld,elapsed:number):LoopWorld{
 const before=w.lab.outcomes.length;
 const lab=advanceLabClock(w.lab,w.operators,elapsed);
 let next:LoopWorld=syncStocks({...w,lab});
 for(const outcome of lab.outcomes.slice(before)){
  const op=w.operators.find(x=>x.id===outcome.primitiveId)!;
  const id=outcome.actorId;
  if(outcome.result==='completed'){
   // Each effect is a new source-backed fictional observation. The
   // performer sees its own result; other actors must receive a report.
   for(let i=0;i<op.effects.length;i++){
    const effect=op.effects[i];
    const revision=1+next.kernel.reports.filter(r=>r.origin===id&&r.key===effect.key).reduce((m,r)=>Math.max(m,r.revision),0);
    const report:Report={id:'loop-result:'+next.kernel.reports.length,origin:id,topic:op.reportTopic||'private-result:'+id,key:effect.key,value:effect.value,revision,evidenceId:'loop-outcome:'+outcome.at+':'+next.kernel.reports.length,confidence:'firm'};
    next={...next,kernel:observe(next.kernel,report,[id])};
   }
   next=clearBlock(next,id);
  }else{
   next={...next,blocked:{...next.blocked,[key(id)]:[...new Set([...(next.blocked[key(id)]||[]),op.id])]}};
  }
  next=enqueue(next,[id]);
  if(op.exclusive){
   const ids=next.kernel.actors.map(a=>a.profile.id).filter(x=>next.waiting[key(x)]===op.exclusive);
   for(const x of ids){const waiting={...next.waiting};delete waiting[key(x)];next={...next,waiting};}
   next=enqueue(next,ids);
  }
 }
 return next;
}
/** Advance only to the next real event, so a long interval is equivalent to
 * subdividing the same interval. Budget failure retains the old snapshot.
 */
export function advanceLoop(w:LoopWorld,elapsed:number,eventLimit=1000):LoopWorld{
 if(!Number.isSafeInteger(elapsed)||elapsed<0||elapsed>1e6||!Number.isSafeInteger(w.kernel.tick+elapsed)||!Number.isSafeInteger(eventLimit)||eventLimit<1)throw Error('INVALID_LOOP_ADVANCE');
 if(w.kernel.tick!==w.lab.tick)throw Error('CLOCK_MISMATCH');
 const target=w.kernel.tick+elapsed;let next=settle(deliver(syncRestCycle(w),0)),count=0;
 while(next.kernel.tick<target){
  const at=Math.min(target,next.kernel.queue[0]?.at??Infinity,...next.lab.running.map(r=>r.dueAt),nextRestAt(next));
  if(at<=next.kernel.tick)throw Error('NON_ADVANCING_EVENT');
  if(++count>eventLimit)throw Error('LOOP_EVENT_BUDGET');
  const dt=at-next.kernel.tick;
  const before=next;
  next=deliver(next,dt);
  next=complete(next,dt);
  next=accrueRest(before,next,dt);
  next=settle(deliver(next,0));
 }
 return next;
}
