/**
 * Phase 3B lab: bounded compositional planning with actor-local beliefs.
 * Primitives describe available fictional capabilities, not plot templates.
 * A plan is a hypothesis, never proof of success or an actual story event.
 * No model calls, network, persistence or production integration.
 */
export type Facts=Readonly<Record<string,boolean>>;
export type Stock=Readonly<Record<string,number>>;
export type Literal={key:string;value:boolean};
export type Objective=Literal&{priority:number};
export type PlannerActor={
 id:string;beliefs:Facts;stock:Stock;capabilities:readonly string[];
 goals:readonly Objective[];maxRisk:number;preferences:readonly string[];
};
export type Primitive={
 id:string;capability:string;method:string;requires:readonly Literal[];
 effects:readonly Literal[];cost:Stock;gain:Stock;risk:number;duration:number;
 // Optional exclusively occupied asset (e.g. one workshop).
 exclusive?:string;contact?:string;
};
export type Plan={steps:Primitive[];objectiveScore:number;risk:number;duration:number;cost:number;beliefs:Facts;stock:Stock};
type Node=Plan&{style:number};
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const validKey=(k:string)=>typeof k==='string'&&k.length>0&&k.length<=200&&!['__proto__','prototype','constructor'].includes(k);
const finite=(n:number,min=0,max=1e6)=>Number.isFinite(n)&&n>=min&&n<=max;
const lookup=(f:Facts,k:string,v:boolean)=>own(f,k)&&f[k]===v;
const validLiteral=(l:Literal)=>!!l&&validKey(l.key)&&typeof l.value==='boolean';
const validStock=(s:Stock)=>!!s&&Object.entries(s).every(([k,v])=>validKey(k)&&finite(v));
const validPrimitive=(p:Primitive)=>validKey(p.id)&&validKey(p.capability)&&validKey(p.method)&&p.requires.every(validLiteral)&&p.effects.every(validLiteral)&&new Set(p.effects.map(e=>e.key)).size===p.effects.length&&validStock(p.cost)&&validStock(p.gain)&&finite(p.risk,0,1)&&finite(p.duration,1,1000)&&(!p.exclusive||validKey(p.exclusive))&&(!p.contact||validKey(p.contact));
const objective=(f:Facts,goals:readonly Objective[])=>goals.reduce((s,g)=>s+(lookup(f,g.key,g.value)?g.priority:0),0);
const order=(a:Node,b:Node)=>b.objectiveScore-a.objectiveScore||a.risk-b.risk||a.duration-b.duration||a.cost-b.cost||b.style-a.style||a.steps.map(s=>s.id).join('|').localeCompare(b.steps.map(s=>s.id).join('|'));
const signature=(n:Node)=>JSON.stringify([Object.entries(n.beliefs).sort(),Object.entries(n.stock).sort()]);
/** Hypothetical state transition. All prerequisites must be known true/false;
 * absence never means false. Gains are only hypothetical until execution.
 */
function step(n:Node,p:Primitive,a:PlannerActor):Node|null{
 if(!a.capabilities.includes(p.capability)||!p.requires.every(r=>lookup(n.beliefs,r.key,r.value)))return null;
 const risk=1-(1-n.risk)*(1-p.risk);if(risk>a.maxRisk+1e-12)return null;
 const stock={...n.stock};let cost=n.cost;
 for(const [k,v] of Object.entries(p.cost)){
  if(!own(stock,k)||stock[k]<v)return null;
  stock[k]-=v;cost+=v;
 }
 for(const [k,v] of Object.entries(p.gain)){
  if(!own(stock,k)||!finite(stock[k]+v))return null;stock[k]+=v;
 }
 const beliefs={...n.beliefs};for(const e of p.effects)beliefs[e.key]=e.value;
 if(JSON.stringify([Object.entries(beliefs).sort(),Object.entries(stock).sort()])===signature(n))return null;
 return {steps:[...n.steps,p],beliefs,stock,objectiveScore:objective(beliefs,a.goals),risk,duration:n.duration+p.duration,cost,style:n.style+(a.preferences.includes(p.method)?1:0)};
}
function dominates(a:Node,b:Node){
 return a.risk<=b.risk&&a.duration<=b.duration&&a.cost<=b.cost&&a.style>=b.style;
}
export function composeStrategy(actor:PlannerActor,primitives:readonly Primitive[],options:{depth?:number;nodeLimit?:number;beam?:number;blockedFirstExclusive?:readonly string[]}={}){
 const depth=Math.max(1,Math.min(8,Math.floor(options.depth??5)||1)),limit=Math.max(1,Math.min(20000,Math.floor(options.nodeLimit??2500)||1)),beam=Math.max(1,Math.min(512,Math.floor(options.beam??128)||1));
 if(!validKey(actor.id)||!finite(actor.maxRisk,0,1)||!validStock(actor.stock)||!Object.entries(actor.beliefs).every(([k,v])=>validKey(k)&&typeof v==='boolean')||!actor.goals.every(g=>validLiteral(g)&&finite(g.priority,1,5))||new Set(actor.goals.map(g=>g.key)).size!==actor.goals.length)throw Error('INVALID_ACTOR');
 const available=primitives.filter(p=>validPrimitive(p)&&actor.capabilities.includes(p.capability)).sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(available.map(p=>p.id)).size!==available.length)throw Error('DUPLICATE_PRIMITIVE');
 const base:Node={steps:[],beliefs:{...actor.beliefs},stock:{...actor.stock},objectiveScore:objective(actor.beliefs,actor.goals),risk:0,duration:0,cost:0,style:0};
 const goalTotal=actor.goals.reduce((s,g)=>s+g.priority,0);
 if(base.objectiveScore===goalTotal)return {status:'satisfied' as const,plan:undefined,alternatives:[],expanded:0,truncated:false};
 const frontier=new Map<string,Node[]>();frontier.set(signature(base),[base]);
 let layer=[base],expanded=0,truncated=false;const candidates:Node[]=[];
 for(let d=0;d<depth&&layer.length;d++){
  const next:Node[]=[];
  for(const n of layer){
   for(const p of available){
    if(expanded>=limit){truncated=true;break;}
    expanded++;
    if(!n.steps.length&&p.exclusive&&options.blockedFirstExclusive?.includes(p.exclusive))continue;
    const child=step(n,p,actor);if(!child)continue;
    const sig=signature(child),old=frontier.get(sig)||[];
    if(old.some(v=>dominates(v,child)))continue;
    frontier.set(sig,[...old.filter(v=>!dominates(child,v)),child]);
    if(child.objectiveScore>base.objectiveScore)candidates.push(child);
    next.push(child);
   }
   if(expanded>=limit)break;
  }
  next.sort(order);
  if(next.length>beam)truncated=true;
  layer=next.slice(0,beam);
  if(expanded>=limit)break;
 }
 candidates.sort(order);
 const best=candidates[0];
 const status=best?'proposed':truncated?'budget-exhausted':'no-plan-found';
 return {status,plan:best,alternatives:candidates.slice(0,4),expanded,truncated};
}
/** World-level arbitration only for the first proposed action of each plan.
 * The player is never an actor. An invitation does not bind the recipient.
 * Reservations use a stable ordering, not arbitrary input-array order.
 */
export function arbitrateFirstSteps(proposals:readonly {actorId:string;plan:Plan}[],occupied:readonly string[]=[]){
 const reserved=new Set(occupied),actorIds=new Set<string>();
 const sorted=[...proposals].sort((a,b)=>a.plan.duration-b.plan.duration||a.actorId.localeCompare(b.actorId));
 return sorted.map(p=>{
  if(actorIds.has(p.actorId))throw Error('DUPLICATE_ACTOR_PROPOSAL');
  actorIds.add(p.actorId);
  const action=p.plan.steps[0];
  if(!action)return {actorId:p.actorId,status:'wait' as const};
  if(action.exclusive&&reserved.has(action.exclusive))return {actorId:p.actorId,action,status:'contended' as const};
  if(action.contact)return {actorId:p.actorId,action,status:'invitation' as const};
  if(action.exclusive)reserved.add(action.exclusive);
  return {actorId:p.actorId,action,status:'proposed' as const};
 });
}
