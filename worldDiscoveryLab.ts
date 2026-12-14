/** V3 experimental discovery bridge. Fictional abstract materials only.
 * Search generates recipes from composable inputs and process modes, not from
 * a list of inventions. Measurements are produced by the simulator, not NPCs.
 * Research inventories are separate from ordinary production inventory.
 * No production integration, provider calls, or player decisions.
 */
import {advanceLoop,observeLoop,type LoopWorld,type Operator} from './worldKernelLoopLab.js';
import {localBeliefs} from './worldKernelLab.js';
import type {Stock} from './worldStrategyLab.js';
type Material={id:string;strength:number;flex:number};
type Mode={id:string;strengthDelta:number;flexDelta:number;interaction:number};
type Need={strength:number;flex:number};
type Researcher={id:string;inputs:readonly string[];modes:readonly string[];need:Need;stock:Stock};
type Consumer={id:string;need:Need;capability:string};
type Recipe={id:string;a:string;b:string;mode:string};
type Measurement={strength:number;flex:number};
type Trial={at:number;actorId:string;recipe:Recipe;measurement:Measurement;passed:boolean};
type Discovery={at:number;actorId:string;recipe:Recipe;measurement:Measurement;evidence:readonly number[]};
type Adoption={at:number;actorId:string;recipeId:string};
export type DiscoveryWorld={loop:LoopWorld;materials:readonly Material[];modes:readonly Mode[];researchers:readonly Researcher[];consumers:readonly Consumer[];trials:readonly Trial[];discoveries:readonly Discovery[];adoptions:readonly Adoption[]};
const ID=/^[A-Za-z0-9_-]{1,32}$/;
const validId=(x:string)=>ID.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const bounded=(x:number,min:number,max:number)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const validNeed=(n:Need)=>bounded(n.strength,0,100)&&bounded(n.flex,0,100);
const fits=(m:Measurement,n:Need)=>m.strength>=n.strength&&m.flex>=n.flex;
const known=(xs:readonly {id:string}[],id:string)=>xs.some(x=>x.id===id);
const distinct=(xs:readonly string[])=>new Set(xs).size===xs.length;
const tech=(r:Recipe)=>'discovery:'+r.id;
const made=(actor:string,r:Recipe)=>'produced:'+actor+':'+r.id;
const recipeList=(r:Researcher):Recipe[]=>{
 const inputs=[...r.inputs].sort(), modes=[...r.modes].sort(), out:Recipe[]=[];
 for(let i=0;i<inputs.length;i++)for(let j=i+1;j<inputs.length;j++)for(const mode of modes){
  const a=inputs[i],b=inputs[j];out.push({id:a+'+'+b+'@'+mode,a,b,mode});
 }
 return out;
};
const clamp=(x:number)=>Math.max(0,Math.min(100,x));
/** Only the simulation executor calls this physical law; candidate generation
 * receives input IDs and prior observations, not hidden material properties.
 * The interaction term makes a mixture not simply an average. */
function measure(w:DiscoveryWorld,r:Recipe):Measurement{
 const a=w.materials.find(x=>x.id===r.a)!,b=w.materials.find(x=>x.id===r.b)!,m=w.modes.find(x=>x.id===r.mode)!;
 const synergy=Math.floor(Math.abs(a.strength-b.strength)*Math.abs(a.flex-b.flex)*m.interaction/10000);
 return {strength:clamp(Math.floor((a.strength+b.strength)/2)+m.strengthDelta+synergy),flex:clamp(Math.floor((a.flex+b.flex)/2)+m.flexDelta+synergy)};
}
export function createDiscovery(loop:LoopWorld,materials:readonly Material[],modes:readonly Mode[],researchers:readonly Researcher[],consumers:readonly Consumer[]):DiscoveryWorld{
 const actors=loop.kernel.actors.map(x=>x.profile);
 if(loop.kernel.tick!==0||loop.lab.tick!==0||materials.length>32||modes.length>8||researchers.length>16||consumers.length>32||
 !distinct(materials.map(x=>x.id))||!distinct(modes.map(x=>x.id))||!distinct(researchers.map(x=>x.id))||!distinct(consumers.map(x=>x.id))||
 materials.some(x=>!validId(x.id)||!validNeed(x))||modes.some(x=>!validId(x.id)||!bounded(x.strengthDelta,-100,100)||!bounded(x.flexDelta,-100,100)||!bounded(x.interaction,-100,100))||
 researchers.some(r=>!validId(r.id)||!known(actors,r.id)||!validNeed(r.need)||r.inputs.length>12||!distinct(r.inputs)||!distinct(r.modes)||r.inputs.some(i=>!known(materials,i))||r.modes.some(i=>!known(modes,i))||Object.entries(r.stock).some(([k,v])=>!known(materials,k)||!bounded(v,0,10000)))||
 consumers.some(c=>!validId(c.id)||!validId(c.capability)||!validNeed(c.need)||!actors.some(a=>a.id===c.id&&a.capabilities.includes(c.capability)))||
 Object.keys(loop.lab.facts).some(k=>k.startsWith('discovery:')||k.startsWith('produced:'))||
 actors.some(a=>Object.keys(a.beliefs).some(k=>k.startsWith('discovery:')||k.startsWith('produced:'))||a.goals.some(g=>g.key.startsWith('discovery:')||g.key.startsWith('produced:')))||
 loop.operators.some(o=>o.id.startsWith('discovery-production:')||o.effects.some(e=>e.key.startsWith('discovery:')||e.key.startsWith('produced:'))))throw Error('INVALID_DISCOVERY_SEED');
 return structuredClone({loop,materials,modes,researchers,consumers,trials:[],discoveries:[],adoptions:[]});
}
function research(w:DiscoveryWorld):DiscoveryWorld{
 let next=w;
 for(const id of w.researchers.map(r=>r.id).sort()){
  const r=next.researchers.find(x=>x.id===id)!;
  if(next.discoveries.some(d=>d.actorId===id))continue;
  const prior=next.trials.filter(t=>t.actorId===id);
  const available=(p:Recipe)=>(r.stock[p.a]??0)>0&&(r.stock[p.b]??0)>0;
  // A promising observation triggers replication before unexplored recipes.
  const candidates=recipeList(r).filter(available);
  const p=candidates.find(x=>prior.some(t=>t.recipe.id===x.id&&t.passed)&&prior.filter(t=>t.recipe.id===x.id).length===1)
    ??candidates.find(x=>!prior.some(t=>t.recipe.id===x.id));
  if(!p)continue;
  if(next.trials.length>=10000)throw Error('DISCOVERY_TRIAL_LIMIT');
  const measurement=measure(next,p),passed=fits(measurement,r.need),at=next.loop.kernel.tick;
  const index=next.trials.length;
  next={...next,researchers:next.researchers.map(x=>x.id===id?{...x,stock:{...x.stock,[p.a]:x.stock[p.a]-1,[p.b]:x.stock[p.b]-1}}:x),
   trials:[...next.trials,{at,actorId:id,recipe:p,measurement,passed}]};
  const replicate=prior.find(t=>t.recipe.id===p.id&&t.passed&&t.measurement.strength===measurement.strength&&t.measurement.flex===measurement.flex);
  if(!passed||!replicate)continue;
  const evidence=[next.trials.indexOf(replicate),index];
  const d:Discovery={at,actorId:id,recipe:p,measurement,evidence};
  const key=tech(p);
  const loop={...next.loop,lab:{...next.loop.lab,facts:{...next.loop.lab.facts,[key]:true}}};
  next={...next,discoveries:[...next.discoveries,d],loop:observeLoop(loop,{id:'research:'+id+':'+p.id,origin:id,topic:'research-discovery',key,value:true,revision:1,evidenceId:'trials:'+evidence.join(','),confidence:'firm'},[id])};
 }
 return next;
}
function adopt(w:DiscoveryWorld):DiscoveryWorld{
 let next=w;
 for(const c of [...w.consumers].sort((a,b)=>a.id.localeCompare(b.id))){
  if(next.adoptions.some(a=>a.actorId===c.id))continue;
  const belief=localBeliefs(next.loop.kernel,c.id);
  const actor=next.loop.kernel.actors.find(a=>a.profile.id===c.id)!;
  const d=next.discoveries.find(x=>belief[tech(x.recipe)]===true&&fits(x.measurement,c.need)&&actor.inbox.some(k=>next.loop.kernel.reports.some(r=>r.id===k.reportId&&r.id==='research:'+x.actorId+':'+x.recipe.id)));
  if(!d)continue;
  const p=d.recipe,key=made(c.id,p),product='product:'+p.id;
  const op:Operator={id:'discovery-production:'+c.id+':'+p.id,actorId:c.id,capability:c.capability,method:'production',requires:[{key:tech(p),value:true}],effects:[{key,value:true}],cost:{[p.a]:1,[p.b]:1},gain:{[product]:1},risk:0,duration:2,reportTopic:'production-discovery'};
  const update=(a:typeof actor.profile)=>a.id===c.id?{...a,stock:{...a.stock,[product]:a.stock[product]??0},goals:[...a.goals,{key,value:true,priority:3}]}:a;
  const loop={...next.loop,operators:[...next.loop.operators,op],wake:[...new Set([...next.loop.wake,c.id])].sort(),
   kernel:{...next.loop.kernel,actors:next.loop.kernel.actors.map(a=>({...a,profile:update(a.profile)}))},
   lab:{...next.loop.lab,actors:next.loop.lab.actors.map(update)}};
  next={...next,loop,adoptions:[...next.adoptions,{at:loop.kernel.tick,actorId:c.id,recipeId:p.id}]};
 }
 return next;
}
/** Each positive fictional tick permits one experiment per researcher. Zero
 * time only settles the existing kernel; it cannot run experiments. */
export function advanceDiscovery(w:DiscoveryWorld,elapsed:number):DiscoveryWorld{
 if(!bounded(elapsed,0,10000)||!Number.isSafeInteger(w.loop.kernel.tick+elapsed))throw Error('INVALID_DISCOVERY_ADVANCE');
 let next={...w,loop:advanceLoop(w.loop,0)};
 for(let i=0;i<elapsed;i++){
  next={...next,loop:advanceLoop(next.loop,1)};
  next=research(next);
  next={...next,loop:advanceLoop(next.loop,0)};
  next=adopt(next);
  next={...next,loop:advanceLoop(next.loop,0)};
 }
 return next;
}
