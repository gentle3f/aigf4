/** V3B recursive fictional technology lab. One shared stock per actor
 * for both research and V2 production. Knowledge is not physical possession.
 * Abstract numeric laws, bounded search; no live world, provider or IO. */
import {advanceLoop,observeLoop,type LoopWorld,type Operator} from './worldKernelLoopLab.js';
import {localBeliefs} from './worldKernelLab.js';
import type {PlannerActor} from './worldStrategyLab.js';
type Properties={strength:number;flex:number};
type Material=Properties&{id:string;generation:number};
type Mode={id:string;boost:number;interaction:number};
type Researcher={id:string;inputs:readonly string[];modes:readonly string[];need:Properties;capability:string};
type Manufacturer={id:string;need:Properties;capability:string};
type Recipe={a:string;b:string;mode:string};
type Trial={at:number;actorId:string;recipe:Recipe;measured:Properties;generation:number;passed:boolean};
type Technology={id:string;recipe:Recipe;measured:Properties;generation:number;at:number;actorId:string;evidence:readonly number[]};
type Adoption={at:number;actorId:string;techId:string};
export type Evolution={loop:LoopWorld;materials:readonly Material[];modes:readonly Mode[];researchers:readonly Researcher[];manufacturers:readonly Manufacturer[];maxGeneration:number;trials:readonly Trial[];technologies:readonly Technology[];adoptions:readonly Adoption[]};
const validId=(x:string)=>/^[A-Za-z0-9_-]{1,32}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const int=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const distinct=(x:readonly string[])=>new Set(x).size===x.length;
const validProperties=(p:Properties)=>int(p.strength,0,100)&&int(p.flex,0,100);
const fits=(p:Properties,n:Properties)=>p.strength>=n.strength&&p.flex>=n.flex;
const recipeKey=(r:Recipe)=>JSON.stringify([r.a,r.b,r.mode]);
const knowledge=(id:string)=>'evo-knowledge:'+id;
const produced=(actor:string,id:string)=>'evo-made:'+actor+':'+id;
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const actor=(w:Evolution,id:string)=>w.loop.lab.actors.find(a=>a.id===id)!;
const material=(w:Evolution,id:string)=>w.materials.find(m=>m.id===id)??w.technologies.find(t=>t.id===id);
const props=(m:Material|Technology)=>'measured' in m?m.measured:m;
const gen=(w:Evolution,r:Recipe)=>Math.max(material(w,r.a)!.generation,material(w,r.b)!.generation)+1;
const clip=(n:number)=>Math.max(0,Math.min(100,n));
function measure(w:Evolution,r:Recipe):Properties{
 const a=props(material(w,r.a)!),b=props(material(w,r.b)!),m=w.modes.find(m=>m.id===r.mode)!;
 const s=Math.floor(Math.abs(a.strength-b.strength)*Math.abs(a.flex-b.flex)*m.interaction/10000);
 return {strength:clip(Math.floor((a.strength+b.strength)/2)+m.boost+s),flex:clip(Math.floor((a.flex+b.flex)/2)+m.boost+s)};
}
const hasKnowledge=(w:Evolution,id:string,t:Technology)=>{
 const a=w.loop.kernel.actors.find(a=>a.profile.id===id)!;
 return localBeliefs(w.loop.kernel,id)[knowledge(t.id)]===true&&a.inbox.some(k=>w.loop.kernel.reports.some(r=>r.id===k.reportId&&r.key===knowledge(t.id)&&r.id.startsWith('evo-proof:')));
};
function updateActor(w:Evolution,id:string,fn:(a:PlannerActor)=>PlannerActor):Evolution{
 return {...w,loop:{...w.loop,lab:{...w.loop.lab,actors:w.loop.lab.actors.map(a=>a.id===id?fn(a):a)},kernel:{...w.loop.kernel,actors:w.loop.kernel.actors.map(a=>a.profile.id===id?{...a,profile:fn(a.profile)}:a)}}};
}
export function createEvolution(loop:LoopWorld,materials:readonly Omit<Material,'generation'>[],modes:readonly Mode[],researchers:readonly Researcher[],manufacturers:readonly Manufacturer[],maxGeneration=4):Evolution{
 const ids=materials.map(m=>m.id),actors=loop.lab.actors;
 const reserved=(k:string)=>k.startsWith('evo-');
 const eligible=(id:string,cap:string)=>validId(id)&&validId(cap)&&actors.some(a=>a.id===id&&a.capabilities.includes(cap));
 if(loop.lab.tick!==0||loop.kernel.tick!==0||!int(maxGeneration,1,8)||materials.length>24||modes.length>8||researchers.length>16||manufacturers.length>32||
 !distinct(ids)||materials.some(m=>!validId(m.id)||reserved(m.id)||!validProperties(m))||
 !distinct(modes.map(m=>m.id))||modes.some(m=>!validId(m.id)||!int(m.boost,-100,100)||!int(m.interaction,-100,100))||
 !distinct(researchers.map(r=>r.id))||researchers.some(r=>!eligible(r.id,r.capability)||!validProperties(r.need)||!distinct(r.inputs)||!distinct(r.modes)||r.inputs.some(i=>!ids.includes(i))||r.modes.some(i=>!modes.some(m=>m.id===i)))||
 !distinct(manufacturers.map(m=>m.id))||manufacturers.some(m=>!eligible(m.id,m.capability)||!validProperties(m.need))||
 Object.keys(loop.lab.facts).some(reserved)||loop.kernel.reports.length||loop.lab.running.length||loop.lab.outcomes.length||
 actors.some(a=>[...Object.keys(a.stock),...Object.keys(a.beliefs),...a.goals.map(g=>g.key)].some(reserved)||Object.entries(a.stock).some(([k,v])=>ids.includes(k)&&!int(v,0,1000000)))||
 loop.operators.some(o=>[o.id,...o.requires.map(r=>r.key),...o.effects.map(e=>e.key),...Object.keys(o.cost),...Object.keys(o.gain)].some(reserved)))throw Error('INVALID_EVOLUTION_SEED');
 return structuredClone({loop,materials:materials.map(m=>({...m,generation:0})),modes,researchers,manufacturers,maxGeneration,trials:[],technologies:[],adoptions:[]});
}
function candidates(w:Evolution,r:Researcher):Recipe[]{
 const a=actor(w,r.id);
 // Only initial known materials and actually held, locally known products.
 const ids=[...r.inputs,...w.technologies.filter(t=>hasKnowledge(w,r.id,t)).map(t=>t.id)].filter(i=>(a.stock[i]??0)>=1).sort();
 const out:Recipe[]=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)for(const mode of [...r.modes].sort()){
  const p={a:ids[i],b:ids[j],mode};if(gen(w,p)<=w.maxGeneration)out.push(p);
 }
 // Higher generations first; prefer balanced known inputs for further refinement.
 // Base input properties are initial local measurements; derived properties
 // are available only with a received proof. No candidate outcome is consulted.
 const balance=(p:Recipe)=>{
  const a=props(material(w,p.a)!),b=props(material(w,p.b)!);
  return Math.min(a.strength+b.strength,a.flex+b.flex);
 };
 return out.sort((a,b)=>gen(w,b)-gen(w,a)||(gen(w,a)>1?balance(b)-balance(a):0)||recipeKey(a).localeCompare(recipeKey(b)));
}
function research(w:Evolution,busy:ReadonlySet<string>):Evolution{
 let next=w;
 for(const r of [...w.researchers].sort((a,b)=>a.id.localeCompare(b.id))){
  if(busy.has(r.id)||next.loop.lab.running.some(x=>x.actorId===r.id))continue;
  const previous=next.trials.filter(t=>t.actorId===r.id);
  const options=candidates(next,r).filter(p=>!next.technologies.some(t=>recipeKey(t.recipe)===recipeKey(p)&&hasKnowledge(next,r.id,t)));
  const first=options.find(p=>{const ts=previous.filter(t=>recipeKey(t.recipe)===recipeKey(p));return ts.length===1&&ts[0].passed;});
  const p=first??options.find(p=>!previous.some(t=>recipeKey(t.recipe)===recipeKey(p)));
  if(!p)continue;
  if(next.trials.length>=10000)throw Error('EVOLUTION_TRIAL_LIMIT');
  const m=measure(next,p),a=props(material(next,p.a)!),b=props(material(next,p.b)!);
  const passed=fits(m,r.need)&&m.strength>=Math.max(a.strength,b.strength)&&m.flex>=Math.max(a.flex,b.flex)&&(m.strength>Math.max(a.strength,b.strength)||m.flex>Math.max(a.flex,b.flex));
  const at=next.loop.kernel.tick,generation=gen(next,p),index=next.trials.length;
  next=updateActor(next,r.id,a=>({...a,stock:{...a.stock,[p.a]:a.stock[p.a]-1,[p.b]:a.stock[p.b]-1}}));
  next={...next,trials:[...next.trials,{at,actorId:r.id,recipe:p,measured:m,generation,passed}]};
  const prior=previous.find(t=>t.passed&&recipeKey(t.recipe)===recipeKey(p)&&t.measured.strength===m.strength&&t.measured.flex===m.flex);
  if(!passed||!prior)continue;
  const existing=next.technologies.find(t=>recipeKey(t.recipe)===recipeKey(p));
  if(!existing&&next.technologies.length>=128)throw Error('EVOLUTION_TECH_LIMIT');
  const id=existing?.id??'evo-t'+String(next.technologies.length+1).padStart(4,'0');
  const evidence=[next.trials.indexOf(prior),index];
  const t:Technology={id,recipe:p,measured:m,generation,at,actorId:r.id,evidence};
  const key=knowledge(id);
  const loop={...next.loop,lab:{...next.loop.lab,facts:{...next.loop.lab.facts,[key]:true}}};
  next={...next,technologies:existing?next.technologies:[...next.technologies,t],loop:observeLoop(loop,{id:'evo-proof:'+r.id+':'+id,origin:r.id,topic:'evo-research',key,value:true,revision:1,evidenceId:'evo-trials:'+evidence.join(','),confidence:'firm'},[r.id])};
 }
 return next;
}
function adopt(w:Evolution):Evolution{
 let next=w;
 for(const c of [...w.manufacturers].sort((a,b)=>a.id.localeCompare(b.id))){
  const a=actor(next,c.id);
  // Queue only affordable recipes; every adoption requires actual local proof.
  // One new production project per actor per tick, never a forced player action.
  if(next.loop.lab.running.some(r=>r.actorId===c.id))continue;
  const t=[...next.technologies].sort((a,b)=>b.generation-a.generation||a.id.localeCompare(b.id)).find(t=>
   !next.adoptions.some(x=>x.actorId===c.id&&x.techId===t.id)&&fits(t.measured,c.need)&&hasKnowledge(next,c.id,t)&&
   (a.stock[t.recipe.a]??0)>=2&&(a.stock[t.recipe.b]??0)>=2);
  if(!t)continue;
  const key=produced(c.id,t.id);
  const op:Operator={id:'evo-produce:'+c.id+':'+t.id,actorId:c.id,capability:c.capability,method:'production',requires:[{key:knowledge(t.id),value:true}],effects:[{key,value:true}],cost:{[t.recipe.a]:2,[t.recipe.b]:2},gain:{[t.id]:4},risk:0,duration:2,reportTopic:'evo-production'};
  next=updateActor(next,c.id,a=>({...a,stock:{...a.stock,[t.id]:a.stock[t.id]??0},goals:[...a.goals,{key,value:true,priority:3}]}));
  next={...next,loop:{...next.loop,operators:[...next.loop.operators,op],wake:[...new Set([...next.loop.wake,c.id])].sort()},adoptions:[...next.adoptions,{at:next.loop.kernel.tick,actorId:c.id,techId:t.id}]};
 }
 return next;
}
export function advanceEvolution(w:Evolution,elapsed:number):Evolution{
 if(!int(elapsed,0,10000)||!Number.isSafeInteger(w.loop.kernel.tick+elapsed))throw Error('INVALID_EVOLUTION_ADVANCE');
 let next={...w,loop:advanceLoop(w.loop,0)};
 for(let i=0;i<elapsed;i++){
  const busy=new Set(next.loop.lab.running.map(r=>r.actorId));
  next={...next,loop:advanceLoop(next.loop,1)};
  // Already known affordable production takes precedence over research.
  next=adopt(next);next={...next,loop:advanceLoop(next.loop,0)};
  next=research(next,busy);next={...next,loop:advanceLoop(next.loop,0)};
  next=adopt(next);next={...next,loop:advanceLoop(next.loop,0)};
 }
 return next;
}
