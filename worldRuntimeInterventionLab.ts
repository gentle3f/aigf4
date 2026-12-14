/** R26 bounded player/world interaction contract.
 * Model may propose declarative controls at world creation. Actual effect
 * requires an exact affirmative player instruction in the relevant scene.
 * Not a general free-text semantic adjudicator. */
import {observeLoop,type LoopWorld} from './worldKernelLoopLab.js';
import type {Report} from './worldKernelLab.js';
import type {Literal} from './worldStrategyLab.js';
export type Interaction={id:string;scene:string;action:string;hint:string;requires:Literal[];effects:Literal[];witnesses:string[];completed:string};
export type Intervention={id:string;turnId:string;at:number;scene:string;quote:string;description:string;interactionId:string;result:'completed'|'unavailable'};
const validId=(s:unknown):s is string=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(s)&&!['constructor','prototype','player'].includes(s);
const clean=(s:unknown,max:number):s is string=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=max&&!/[\u0000-\u001f\u007f]/u.test(s);
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const match=(facts:Readonly<Record<string,boolean>>,l:Literal)=>own(facts,l.key)&&facts[l.key]===l.value;
export function parseInteractions(raw:unknown,loop:LoopWorld,scenes:readonly {id:string}[]):Interaction[]{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>12)throw Error('INVALID_INTERACTIONS');
 const ids=new Set<string>(),actions=new Set<string>();
 const parseL=(x:unknown,min:number):Literal[]=>{
  if(!Array.isArray(x)||x.length<min||x.length>5)throw Error('INVALID_INTERACTION_LITERALS');
  const ls=x.map(v=>{
   if(!v||typeof v!=='object'||Object.keys(v).sort().join(',')!=='key,value'||!validId(v.key)||!own(loop.lab.facts,v.key)||typeof v.value!=='boolean'||/^(player|protagonist)(-|$)/.test(v.key))throw Error('INVALID_INTERACTION_FACT');
   return {key:v.key,value:v.value};
  });
  if(new Set(ls.map(v=>v.key)).size!==ls.length)throw Error('DUPLICATE_INTERACTION_FACT');
  return ls;
 };
 return raw.map(v=>{
  if(!v||typeof v!=='object'||Object.keys(v).sort().join(',')!=='action,completed,effects,hint,id,requires,scene,witnesses'||!validId(v.id)||ids.has(v.id)||!scenes.some(s=>s.id===v.scene)||!clean(v.action,80)||!clean(v.hint,200)||!clean(v.completed,200)||!Array.isArray(v.witnesses)||v.witnesses.length>8||new Set(v.witnesses).size!==v.witnesses.length||v.witnesses.some((a:unknown)=>!validId(a)||!loop.lab.actors.some(x=>x.id===a)))throw Error('INVALID_INTERACTION');
  if(/[？！?！「」『』"；;。\n]/u.test(v.action)||/^(如果|假如|若|唔|不|想|我想|我不|我唔)/u.test(v.action))throw Error('NON_DIRECT_INTERACTION');
  const a=v.scene+':'+v.action.replace(/^我\s*/u,'').trim();if(actions.has(a))throw Error('AMBIGUOUS_INTERACTION');
  actions.add(a);ids.add(v.id);
  const requires=parseL(v.requires,1),effects=parseL(v.effects,1);
  // Require a change to the explicit precondition, preventing a repeat
  // action or an unconditional grant. Only seed-declared world facts.
  if(!effects.some(e=>requires.some(r=>r.key===e.key&&r.value!==e.value)))throw Error('INTERACTION_MUST_CHANGE_PRECONDITION');
  return {id:v.id,scene:v.scene,action:v.action,hint:v.hint,completed:v.completed,requires,effects,witnesses:[...v.witnesses]};
 });
}
export function localInteractions(items:readonly Interaction[],scene:string,history:readonly Intervention[]){
 return items.filter(x=>x.scene===scene&&!history.some(h=>h.interactionId===x.id&&h.result==='completed')).map(({id,action,hint})=>({id,action,hint}));
}
export function applyInteraction(loop:LoopWorld,items:readonly Interaction[],history:readonly Intervention[],scene:string,player:string,turnId:string,matchedId?:string){
 // Whole instruction matching: no substring match, no hypothetical/quoted
 // action, no automatic completion of a request to someone else.
 const direct=player.trim().replace(/^我\s*/u,'').replace(/[。！!]$/u,'').trim();
 const matches=items.filter(x=>x.scene===scene&&(matchedId!==undefined?x.id===matchedId:(x.action===direct||x.action===player.trim()))&&!history.some(h=>h.interactionId===x.id&&h.result==='completed'));
 if(matches.length!==1)return {loop,history,applied:null as Intervention|null};
 const x=matches[0];
 const success=x.requires.every(r=>match(loop.lab.facts,r));
 const event:Intervention={id:'intervention:'+turnId,turnId,at:loop.lab.tick,scene,quote:player,description:success?x.completed:'此操作目前未能改變指定狀態；沒有提交任何效果。',interactionId:x.id,result:success?'completed':'unavailable'};
 if(!success)return {loop,history:[...history,event],applied:event};
 const facts={...loop.lab.facts};for(const e of x.effects)facts[e.key]=e.value;
 let next:LoopWorld={...loop,lab:{...loop.lab,facts}};
 // Each named witness directly observes the changed fact, with its own
 // source ID. No global belief refresh. Delivery happens on later positive
 // elapsed time; zero-time turn does not settle or spend NPC resources.
 for(const who of x.witnesses)for(const e of x.effects){
  const revision=1+next.kernel.reports.filter(r=>r.origin===who&&r.key===e.key).reduce((m,r)=>Math.max(m,r.revision),0);
  const report:Report={id:'intervention-report:'+history.length+':'+x.witnesses.indexOf(who)+':'+x.effects.indexOf(e),origin:who,topic:'player-observation:'+who,key:e.key,value:e.value,revision,evidenceId:event.id,confidence:'firm'};
  next=observeLoop(next,report,[who]);
 }
 return {loop:next,history:[...history,event],applied:event};
}
