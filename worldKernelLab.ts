/**
 * World Kernel lab v1: replayable actor-local information and decision events.
 * The clock is fictional and explicitly advanced. Routes are authorised
 * fictional communication channels, not a global broadcast. Reports change
 * beliefs, never objective world facts. No production writes or model calls.
 */
import {composeStrategy,type PlannerActor,type Primitive,type Plan} from './worldStrategyLab.js';

export type Report={
 id:string;origin:string;topic:string;key:string;value:boolean;
 revision:number;evidenceId:string;confidence:'firm'|'tentative';
};
export type Channel={from:string;to:string;topic:string;delay:number};
type Delivery={at:number;recipient:string;reportId:string;via:string};
type Known={reportId:string;at:number;via:string};
export type Decision={
 at:number;actorId:string;reason:string;status:string;steps:string[];
};
type ActorState={
 profile:PlannerActor;inbox:readonly Known[];plan?:Plan;
 decisionCount:number;
};
export type Kernel={
 tick:number;actors:readonly ActorState[];reports:readonly Report[];
 channels:readonly Channel[];queue:readonly Delivery[];decisions:readonly Decision[];
};
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const safe=(x:unknown,max=200):x is string=>typeof x==='string'&&x.length>0&&x.length<=max&&!['__proto__','constructor','prototype'].includes(x)&&!/[\u0000-\u001f\u007f]/u.test(x);
const integer=(x:number,min:number,max:number)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const ordered=(a:Delivery,b:Delivery)=>a.at-b.at||a.recipient.localeCompare(b.recipient)||a.reportId.localeCompare(b.reportId)||a.via.localeCompare(b.via);
const actorOf=(w:Kernel,id:string)=>w.actors.find(a=>a.profile.id===id);
const reportOf=(w:Kernel,id:string)=>w.reports.find(r=>r.id===id);
const replace=(w:Kernel,a:ActorState):Kernel=>({...w,actors:w.actors.map(x=>x.profile.id===a.profile.id?a:x)});
function validateReport(r:Report){
 if(!safe(r.id)||!safe(r.origin)||!safe(r.topic)||!safe(r.key)||!safe(r.evidenceId)||!integer(r.revision,1,1e9)||typeof r.value!=='boolean'||!['firm','tentative'].includes(r.confidence))throw Error('INVALID_REPORT');
}
export function createKernel(actors:readonly PlannerActor[],channels:readonly Channel[]):Kernel{
 const ids=new Set(actors.map(a=>a.id));
 if(actors.length>128||ids.size!==actors.length||actors.some(a=>!safe(a.id))||channels.length>1024)throw Error('INVALID_ACTORS_OR_CHANNELS');
 const keys=new Set<string>();
 for(const c of channels){
  const k=JSON.stringify([c.from,c.to,c.topic]);
  if(!ids.has(c.from)||!ids.has(c.to)||c.from===c.to||!safe(c.topic)||!integer(c.delay,1,100000)||keys.has(k))throw Error('INVALID_CHANNEL');
  keys.add(k);
 }
 return {tick:0,actors:actors.map(profile=>({profile:structuredClone(profile),inbox:[],decisionCount:0})),reports:[],channels:structuredClone(channels),queue:[],decisions:[]};
}
function schedule(w:Kernel,d:Delivery):Kernel{
 if(!actorOf(w,d.recipient)||!reportOf(w,d.reportId)||!integer(d.at,w.tick,Number.MAX_SAFE_INTEGER))throw Error('INVALID_DELIVERY');
 if(actorOf(w,d.recipient)!.inbox.some(x=>x.reportId===d.reportId))return w;
 const existing=w.queue.find(x=>x.recipient===d.recipient&&x.reportId===d.reportId);
 if(existing&&ordered(existing,d)<=0)return w;
 if(w.queue.length>=20000&&!existing)throw Error('QUEUE_LIMIT');
 return {...w,queue:[...w.queue.filter(x=>!(x.recipient===d.recipient&&x.reportId===d.reportId)),d].sort(ordered)};
}
/** Trusted fictional observation from the current scene or an acknowledged
 * source. The caller identifies actual witnesses; no implicit public event.
 * Revisions from the same origin supersede only that origin's own reports.
 */
export function observe(w:Kernel,r:Report,witnesses:readonly string[]):Kernel{
 validateReport(r);
 if(!actorOf(w,r.origin)||!witnesses.includes(r.origin)||!witnesses.every(id=>!!actorOf(w,id)))throw Error('INVALID_WITNESSES');
 const prior=reportOf(w,r.id);
 if(prior){
  if(JSON.stringify(prior)!==JSON.stringify(r))throw Error('REPORT_ID_CONFLICT');
  // Idempotent retry cannot silently extend the original recipient list.
  return w;
 }
 if(w.reports.some(x=>x.origin===r.origin&&x.key===r.key&&x.revision===r.revision))throw Error('REVISION_CONFLICT');
 if(w.reports.length>=10000)throw Error('REPORT_LIMIT');
 let next:Kernel={...w,reports:[...w.reports,structuredClone(r)]};
 for(const recipient of [...new Set(witnesses)].sort())next=schedule(next,{at:w.tick,recipient,reportId:r.id,via:r.origin});
 return next;
}
/** Reuse an actual report for a newly verified witness. The caller must
 * establish the fictional contact route; no fabricated report or revision. */
export function shareObservedReport(w:Kernel,reportId:string,recipient:string):Kernel{
 const r=reportOf(w,reportId),a=actorOf(w,recipient);
 if(!r||!a||!actorOf(w,r.origin)?.inbox.some(x=>x.reportId===reportId))throw Error('UNSUPPORTED_REPORT_SHARE');
 return schedule(w,{at:w.tick,recipient,reportId,via:r.origin});
}
/** Resolve the latest report per origin, without treating arrival order as
 * authority. Conflicting firm reports are unknown. Tentative reports alone
 * do not satisfy a capability prerequisite. Original profile beliefs remain
 * until a report addresses the same key; no silent global truth refresh.
 */
export function localBeliefs(w:Kernel,actorId:string){
 const a=actorOf(w,actorId);if(!a)throw Error('UNKNOWN_ACTOR');
 const belief={...a.profile.beliefs};
 const latest=new Map<string,Report>();
 for(const k of a.inbox){
  const r=reportOf(w,k.reportId)!;const id=JSON.stringify([r.origin,r.key]);
  const old=latest.get(id);if(!old||old.revision<r.revision)latest.set(id,r);
 }
 const groups=new Map<string,Report[]>();
 for(const r of latest.values()){const list=groups.get(r.key)||[];list.push(r);groups.set(r.key,list);}
 for(const [key,rows] of groups){
  const firm=rows.filter(r=>r.confidence==='firm');
  if(firm.length&&firm.every(r=>r.value===firm[0].value))belief[key]=firm[0].value;
  else delete belief[key];
 }
 return belief;
}
const signature=(x:Readonly<Record<string,boolean>>)=>JSON.stringify(Object.entries(x).sort());
function receive(w:Kernel,d:Delivery):Kernel{
 const a=actorOf(w,d.recipient)!,r=reportOf(w,d.reportId)!;
 if(a.inbox.some(x=>x.reportId===d.reportId))return w;
 let next=replace(w,{...a,inbox:[...a.inbox,{reportId:r.id,at:w.tick,via:d.via}]});
 // Forward only along configured topic-specific channels. Loops terminate
 // through recipient/report deduplication, not through an arbitrary hop cap.
 for(const c of next.channels.filter(c=>c.from===d.recipient&&c.topic===r.topic)){
  next=schedule(next,{at:w.tick+c.delay,recipient:c.to,reportId:r.id,via:c.from});
 }
 return next;
}
function decide(w:Kernel,actorId:string,catalog:Readonly<Record<string,readonly Primitive[]>>,reason:string):Kernel{
 const a=actorOf(w,actorId)!;
 const available=own(catalog,actorId)?catalog[actorId]:[];
 const result=composeStrategy({...a.profile,beliefs:localBeliefs(w,actorId)},available);
 const {plan:previousPlan,...rest}=a;
 const next=replace(w,{...rest,...(result.plan?{plan:result.plan}:{}),decisionCount:a.decisionCount+1});
 return {...next,decisions:[...next.decisions,{at:w.tick,actorId,reason,status:result.status,steps:result.plan?.steps.map(x=>x.id)||[]}]};
}
/** Process current-time observations or advance a verified fictional interval.
 * Each same-time batch triggers at most one replan per affected actor.
 * Budget failure throws before returning a new state, so callers retain the
 * previous immutable checkpoint. No chat-turn or wall-clock trigger.
 */
export function advanceKernel(w:Kernel,elapsed:number,catalog:Readonly<Record<string,readonly Primitive[]>>,eventLimit=10000):Kernel{
 if(!integer(elapsed,0,1e6)||!integer(w.tick+elapsed,0,Number.MAX_SAFE_INTEGER)||!integer(eventLimit,1,20000))throw Error('INVALID_ADVANCE');
 const target=w.tick+elapsed;let next=w,processed=0;
 while(next.queue.length&&next.queue[0].at<=target){
  const at=next.queue[0].at;const batch=next.queue.filter(x=>x.at===at);
  if(processed+batch.length>eventLimit)throw Error('EVENT_BUDGET_EXHAUSTED');
  processed+=batch.length;
  next={...next,tick:at,queue:next.queue.filter(x=>x.at!==at)};
  const recipients=[...new Set(batch.map(x=>x.recipient))].sort();
  const before=new Map(recipients.map(id=>[id,signature(localBeliefs(next,id))]));
  for(const d of batch)next=receive(next,d);
  for(const id of recipients)if(before.get(id)!==signature(localBeliefs(next,id)))next=decide(next,id,catalog,'actor-local information changed');
 }
 return next.tick===target?next:{...next,tick:target};
}
/** Goals change only via a specific actor's acknowledged decision, never by
 * the narrator silently editing everyone else's desires.
 */
export function reviseActorGoals(w:Kernel,actorId:string,goals:PlannerActor['goals'],evidenceId:string,catalog:Readonly<Record<string,readonly Primitive[]>>):Kernel{
 const a=actorOf(w,actorId);if(!a||!safe(evidenceId)||!a.inbox.some(k=>reportOf(w,k.reportId)?.evidenceId===evidenceId))throw Error('UNSUPPORTED_GOAL_REVISION');
 const next=replace(w,{...a,profile:{...a.profile,goals:structuredClone(goals)}});
 return decide(next,actorId,catalog,'actor goal revision: '+evidenceId);
}
