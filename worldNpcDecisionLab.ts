/**
 * Phase 3A laboratory. Independent actors deliberate over supplied fictional
 * opportunities. Beliefs are actor-local; only addressed disclosures update
 * them. No narrator calls, implicit omniscience, or canonical state mutations.
 * This is a candidate evaluator, not a general-purpose action inventor.
 */
import {decidePresentation,type PaceIntent,type ScenePressure} from './worldPacingLab.js';
export type Belief={proposition:string;value:boolean;confidence:'tentative'|'firm';evidenceId:string};
export type ActorGoal={id:string;priority:number;remaining:number};
export type Actor={
 id:string;goals:readonly ActorGoal[];beliefs:readonly Belief[];
 resources:Readonly<Record<string,number>>;
 preferredMethods:readonly string[];rejectedMethods:readonly string[];
 riskTolerance:number;commitments:readonly string[];
};
export type Disclosure={evidenceId:string;proposition:string;value:boolean;confidence:Belief['confidence'];recipients:readonly string[]};
export type Action={
 id:string;actorId:string;description:string;method:string;
 requires:readonly {proposition:string;value:boolean;confidence?:Belief['confidence']}[];
 costs:Readonly<Record<string,number>>;progress:Readonly<Record<string,number>>;
 risk:number;pressure:ScenePressure;commitmentId?:string;
 confirmedImmediateCause?:boolean;
};
export type Evaluation={action:Action;eligible:boolean;reasons:string[];objectiveFit:number;styleFit:number;risk:number;costFraction:number};
const bounded=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
const own=(r:Readonly<Record<string,number>>,k:string)=>Object.hasOwn(r,k)?r[k]:undefined;
const compare=(a:Evaluation,b:Evaluation)=>b.objectiveFit-a.objectiveFit||b.styleFit-a.styleFit||a.risk-b.risk||a.costFraction-b.costFraction||a.action.id.localeCompare(b.action.id);
/** The disclosure is an observation received by that actor, not world truth. */
export function receiveDisclosure(actor:Actor,d:Disclosure):Actor{
 if(!d.evidenceId||!d.proposition||!d.recipients.includes(actor.id))return actor;
 const belief={proposition:d.proposition,value:d.value,confidence:d.confidence,evidenceId:d.evidenceId};
 return {...actor,beliefs:[...actor.beliefs.filter(b=>b.proposition!==d.proposition),belief]};
}
export function evaluateActorAction(actor:Actor,action:Action):Evaluation{
 const reasons:string[]=[];
 if(action.actorId!==actor.id)reasons.push('not this actor’s opportunity');
 if(actor.rejectedMethods.includes(action.method))reasons.push('violates actor preference');
 if(!bounded(action.risk,0,1)||!bounded(actor.riskTolerance,0,1)||action.risk>actor.riskTolerance)reasons.push('risk outside tolerance');
 if(action.commitmentId&&!actor.commitments.includes(action.commitmentId))reasons.push('unconfirmed commitment');
 let costFraction=0;
 for(const [resource,cost] of Object.entries(action.costs)){
  const balance=own(actor.resources,resource);
  if(!bounded(cost,0,Number.MAX_SAFE_INTEGER)||balance===undefined||!bounded(balance,0,Number.MAX_SAFE_INTEGER)||cost>balance){reasons.push('insufficient or unknown resource: '+resource);continue;}
  costFraction+=cost/Math.max(balance,1);
 }
 for(const req of action.requires){
  const b=actor.beliefs.find(x=>x.proposition===req.proposition);
  if(!b||!b.evidenceId||b.value!==req.value||(req.confidence==='firm'&&b.confidence!=='firm'))reasons.push('missing actor-local evidence: '+req.proposition);
 }
 let objectiveFit=0;
 for(const goal of actor.goals){
  if(!bounded(goal.priority,1,5)||!bounded(goal.remaining,0,1))continue;
  const progress=own(action.progress,goal.id)||0;
  if(!bounded(progress,-1,1)){reasons.push('invalid goal progress estimate');continue;}
  if(progress>0)objectiveFit+=Math.min(progress,goal.remaining)*goal.priority;
  else if(progress<0)objectiveFit+=progress*goal.priority;
 }
 if(objectiveFit<=0)reasons.push('no expected advancement of active objectives');
 return {action,eligible:!reasons.length,reasons,objectiveFit,styleFit:actor.preferredMethods.includes(action.method)?1:0,risk:action.risk,costFraction};
}
export function deliberateActor(actor:Actor,actions:readonly Action[],pace:PaceIntent){
 const evaluations=actions.filter(a=>a.actorId===actor.id).map(a=>evaluateActorAction(actor,a));
 const ranked=evaluations.filter(e=>e.eligible).sort(compare);
 // A goal conflict remains visible. Retain a small set of distinct trade-offs
 // instead of treating all choices as objectively equivalent.
 const dominates=(a:Evaluation,b:Evaluation)=>a.objectiveFit>=b.objectiveFit&&a.styleFit>=b.styleFit&&a.risk<=b.risk&&a.costFraction<=b.costFraction&&(a.objectiveFit>b.objectiveFit||a.styleFit>b.styleFit||a.risk<b.risk||a.costFraction<b.costFraction);
 const alternatives=ranked.filter(b=>!ranked.some(a=>a!==b&&dominates(a,b))).slice(0,4);
 const selected=ranked[0];
 if(!selected)return {actorId:actor.id,status:'wait' as const,evaluations,alternatives};
 const presentation=decidePresentation(pace,selected.action.pressure,selected.action.confirmedImmediateCause===true);
 return {actorId:actor.id,status:'proposed' as const,selected:selected.action,presentation,evaluations,alternatives};
}
export function deliberateWorld(actors:readonly Actor[],actions:readonly Action[],pace:PaceIntent){
 return actors.map(actor=>deliberateActor(actor,actions,pace));
}
