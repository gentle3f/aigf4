/** V3C decentralized fictional market over V3B. Local bilateral quotes,
 * escrow settlement and demand-driven repeat manufacturing. No live IO.
 * Fixed preference parameters are not a claim of emergent economic theory. */
import {advanceEvolution,type Evolution} from './worldEvolutionLab.js';
import {advanceLoop,type Operator} from './worldKernelLoopLab.js';
import {localBeliefs} from './worldKernelLab.js';
import type {PlannerActor,Stock} from './worldStrategyLab.js';
export const CREDIT='market-credit';
type Rule={target:number;reserve:number;bid:number;ask:number};
type TechDemand={strength:number;flex:number;target:number;bid:number};
type Producer={capability:string;inputBid:number;hurdle:number};
export type Trader={id:string;raw:Readonly<Record<string,Rule>>;techDemand?:TechDemand;techAsk:number;producer?:Producer};
export type TradeLink={a:string;b:string;delay:number};
type Quote={actor:string;good:string;side:'bid'|'ask';qty:number;price:number};
type Trade={id:string;buyer:string;seller:string;good:string;qty:number;price:number;at:number;due:number;status:'escrow'|'settled'};
type Batch={id:string;actor:string;tech:string;at:number;demand:number;unitBid:number};
export type Market={evolution:Evolution;traders:readonly Trader[];links:readonly TradeLink[];quotes:readonly Quote[];trades:readonly Trade[];batches:readonly Batch[]};
type Tech=Evolution['technologies'][number];
const int=(v:number,lo=0,hi=1000000)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const distinct=(v:readonly string[])=>new Set(v).size===v.length;
const safe=(s:string)=>/^[A-Za-z0-9_-]{1,32}$/.test(s)&&!['constructor','prototype','__proto__'].includes(s);
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const now=(w:Market)=>w.evolution.loop.lab.tick;
const get=(w:Market,id:string)=>w.evolution.loop.lab.actors.find(a=>a.id===id)!;
const link=(w:Market,a:string,b:string)=>w.links.find(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a));
const known=(w:Market,id:string,t:Tech)=>{
 const k=w.evolution.loop.kernel,a=k.actors.find(x=>x.profile.id===id)!;
 return localBeliefs(k,id)['evo-knowledge:'+t.id]===true&&a.inbox.some(i=>k.reports.some(r=>r.id===i.reportId&&r.id.startsWith('evo-proof:')&&r.key==='evo-knowledge:'+t.id));
};
const inbound=(w:Market,id:string,good:string)=>w.trades.filter(t=>t.status==='escrow'&&((good===CREDIT&&t.seller===id)||(t.buyer===id&&t.good===good))).reduce((s,t)=>s+(good===CREDIT?t.qty*t.price:t.qty),0);
const held=(w:Market,id:string,good:string)=>(get(w,id).stock[good]??0)+inbound(w,id,good);
const techFits=(t:Tech,p:TechDemand)=>t.measured.strength>=p.strength&&t.measured.flex>=p.flex;
const activeBatch=(w:Market,id:string)=>w.batches.find(b=>b.actor===id&&!w.evolution.loop.lab.outcomes.some(o=>o.primitiveId===b.id));
const cap=1000000;
export function createMarket(evolution:Evolution,traders:readonly Trader[],links:readonly TradeLink[]):Market{
 const ids=traders.map(t=>t.id),actors=evolution.loop.lab.actors,raw=evolution.materials.map(m=>m.id);
 const reserved=(k:string)=>k.startsWith('market-');
 if(evolution.loop.lab.tick!==0||evolution.loop.kernel.tick!==0||evolution.manufacturers.length||raw.includes(CREDIT)||traders.length>32||links.length>496||!distinct(ids)||
 traders.some(t=>!safe(t.id)||!actors.some(a=>a.id===t.id)||!int(t.techAsk,1,10000)||
 Object.entries(t.raw).some(([k,r])=>!raw.includes(k)||!int(r.target,0,1000)||!int(r.reserve,0,1000)||!int(r.bid,0,10000)||!int(r.ask,1,10000))||
 (t.techDemand&&(!int(t.techDemand.strength,0,100)||!int(t.techDemand.flex,0,100)||!int(t.techDemand.target,1,1000)||!int(t.techDemand.bid,1,10000)))||
 (t.producer&&(!safe(t.producer.capability)||!actors.some(a=>a.id===t.id&&a.capabilities.includes(t.producer!.capability))||!int(t.producer.inputBid,1,10000)||!int(t.producer.hurdle,0,10000))))||
 links.some(l=>!ids.includes(l.a)||!ids.includes(l.b)||l.a===l.b||!int(l.delay,1,100))||!distinct(links.map(l=>JSON.stringify([l.a,l.b].sort())))||
 actors.some(a=>!int(a.stock[CREDIT]??0)||Object.entries(a.stock).some(([k,v])=>(raw.includes(k)||k===CREDIT)&&!int(v))||
 [...Object.keys(a.beliefs),...a.goals.map(g=>g.key),...Object.keys(a.stock).filter(k=>k!==CREDIT)].some(reserved))||
 Object.keys(evolution.loop.lab.facts).some(reserved)||evolution.loop.operators.some(o=>[o.id,...o.requires.map(r=>r.key),...o.effects.map(e=>e.key),...Object.keys(o.gain),...Object.keys(o.cost)].some(reserved)))throw Error('INVALID_MARKET_SEED');
 return structuredClone({evolution,traders,links,quotes:[],trades:[],batches:[]});
}
function update(w:Market,id:string,fn:(a:PlannerActor)=>PlannerActor):Market{
 const l=w.evolution.loop;
 return {...w,evolution:{...w.evolution,loop:{...l,lab:{...l.lab,actors:l.lab.actors.map(a=>a.id===id?fn(a):a)},kernel:{...l.kernel,actors:l.kernel.actors.map(a=>a.profile.id===id?{...a,profile:fn(a.profile)}:a)},wake:[...new Set([...l.wake,id])].sort()}}};
}
function delta(w:Market,id:string,changes:Stock):Market{
 return update(w,id,a=>{
  const stock={...a.stock};
  for(const [k,d] of Object.entries(changes)){
   const v=(stock[k]??0)+d;if(!int(v))throw Error('MARKET_BALANCE');stock[k]=v;
  }
  return {...a,stock};
 });
}
function settle(w:Market):Market{
 let next=w;
 for(const t of w.trades.filter(t=>t.status==='escrow'&&t.due<=now(w))){
  next=delta(next,t.buyer,{[t.good]:t.qty});
  next=delta(next,t.seller,{[CREDIT]:t.qty*t.price});
  next={...next,trades:next.trades.map(x=>x.id===t.id?{...x,status:'settled'}:x)};
 }
 return next;
}
const visibleBids=(w:Market,id:string,good:string,quotes:readonly Quote[])=>quotes.filter(q=>q.side==='bid'&&q.good===good&&q.actor!==id&&link(w,id,q.actor)).sort((a,b)=>b.price-a.price||a.actor.localeCompare(b.actor));
/** Profit estimate uses only one's own input cap and locally visible bids.
 * No global knowledge of competitors' inventory or customer demand. */
function opportunity(w:Market,p:Trader,quotes:readonly Quote[]){
 if(!p.producer||activeBatch(w,p.id))return undefined;
 const a=get(w,p.id),pr=p.producer;
 return w.evolution.technologies.filter(t=>known(w,p.id,t)).map(t=>{
  const stock=held(w,p.id,t.id);
  const askPrice=p.techAsk+Math.ceil(p.techAsk/4);
  const bids=visibleBids(w,p.id,t.id,quotes).filter(b=>b.price>=askPrice),qty=bids.reduce((n,b)=>n+b.qty,0),short=Math.max(0,qty-stock);
  // Value at most four actually requested units, after already held stock.
  // Use an indicative clearing price, not the full bid as revenue.
  let skip=stock,left=4,revenue=0,unitBid=0;
  for(const b of bids){const used=Math.min(skip,b.qty);skip-=used;const n=Math.min(left,b.qty-used);if(n){revenue+=n*Math.floor((b.price+askPrice)/2);unitBid=b.price;left-=n;}}
  const margin=revenue-4*pr.inputBid-pr.hurdle;
  return {t,short,margin,unitBid,ready:(a.stock[t.recipe.a]??0)>=2&&(a.stock[t.recipe.b]??0)>=2};
 }).filter(x=>x.short>0&&x.margin>0).sort((a,b)=>b.margin-a.margin||a.t.id.localeCompare(b.t.id))[0];
}
function baseQuotes(w:Market):Quote[]{
 const out:Quote[]=[];
 for(const p of [...w.traders].sort((a,b)=>a.id.localeCompare(b.id))){
  const a=get(w,p.id);
  const rules:Record<string,Rule>={...p.raw};
  const t=p.techDemand;
  // Pick the best known qualifying substitute rather than demand every version.
  const choice=t?w.evolution.technologies.filter(x=>known(w,p.id,x)&&techFits(x,t)).sort((a,b)=>b.measured.strength+b.measured.flex-a.measured.strength-a.measured.flex||a.id.localeCompare(b.id))[0]:undefined;
  for(const tech of w.evolution.technologies.filter(x=>known(w,p.id,x))){
   const desired=choice?.id===tech.id?t!.target:0;
   const substituteStock=desired?w.evolution.technologies.filter(x=>known(w,p.id,x)&&techFits(x,t!)).reduce((n,x)=>n+held(w,p.id,x.id),0):0;
   rules[tech.id]={target:desired?Math.max(0,desired-substituteStock+held(w,p.id,tech.id)):0,reserve:t&&techFits(tech,t)?t.target:0,bid:desired?t!.bid:0,ask:p.techAsk};
  }
  for(const [good,r] of Object.entries(rules).sort(([a],[b])=>a.localeCompare(b))){
   const shortage=Math.max(0,r.target-held(w,p.id,good)),surplus=Math.max(0,(a.stock[good]??0)-Math.max(r.reserve,r.target));
   if(shortage&&r.bid>0&&(a.stock[CREDIT]??0)>0){
    const price=Math.max(1,Math.floor(r.bid*(0.5+0.5*shortage/Math.max(1,r.target))));
    out.push({actor:p.id,good,side:'bid',qty:Math.min(shortage,Math.floor((a.stock[CREDIT]??0)/price)),price});
   }
   if(surplus)out.push({actor:p.id,good,side:'ask',qty:surplus,price:r.ask+Math.ceil(r.ask/surplus)});
  }
 }
 return out.filter(q=>q.qty>0);
}
function procurementQuotes(w:Market,base:readonly Quote[]):Quote[]{
 const result=[...base];
 for(const p of w.traders){
  const op=opportunity(w,p,base);if(!op||!p.producer)continue;
  const pr=p.producer;
  for(const good of [op.t.recipe.a,op.t.recipe.b]){
   // Reserve ingredients for a currently visible profitable order.
   const qty=Math.max(0,2-held(w,p.id,good));
   const ownAsk=result.find(q=>q.actor===p.id&&q.good===good&&q.side==='ask');
   if(ownAsk)result.splice(result.indexOf(ownAsk),1);
   if(qty){
    const existing=result.find(q=>q.actor===p.id&&q.good===good&&q.side==='bid');
    if(existing)result.splice(result.indexOf(existing),1);
    const q=Math.min(Math.max(qty,existing?.qty??0),Math.floor((get(w,p.id).stock[CREDIT]??0)/pr.inputBid));
    if(q)result.push({actor:p.id,good,side:'bid',qty:q,price:pr.inputBid});
   }
  }
 }
 return result;
}
function match(w:Market,quotes:readonly Quote[]):{world:Market;remaining:Quote[]}{
 let next=w;const remaining=quotes.map(q=>({...q}));
 const bids=remaining.filter(q=>q.side==='bid').sort((a,b)=>b.price-a.price||a.actor.localeCompare(b.actor)||a.good.localeCompare(b.good));
 for(const b of bids){
  const asks=remaining.filter(a=>a.side==='ask'&&a.good===b.good&&a.actor!==b.actor&&a.price<=b.price&&link(w,b.actor,a.actor)).sort((a,b)=>a.price-b.price||a.actor.localeCompare(b.actor));
  for(const a of asks){
   const route=link(w,b.actor,a.actor)!;
   const price=Math.floor((a.price+b.price)/2);
   // Cash and goods leave available stock together, and are delivered later.
   const buyer=get(next,b.actor),seller=get(next,a.actor);
   const qty=Math.min(b.qty,a.qty,Math.floor((buyer.stock[CREDIT]??0)/price),seller.stock[a.good]??0,cap-held(next,b.actor,a.good),Math.floor((cap-held(next,a.actor,CREDIT))/price));
   if(qty<=0)continue;
   if(next.trades.length>=10000)throw Error('MARKET_TRADE_LIMIT');
   next=delta(next,b.actor,{[CREDIT]:-qty*price});next=delta(next,a.actor,{[a.good]:-qty});
   next={...next,trades:[...next.trades,{id:'market-trade:'+next.trades.length,buyer:b.actor,seller:a.actor,good:b.good,qty,price,at:now(w),due:now(w)+route.delay,status:'escrow'}]};
   b.qty-=qty;a.qty-=qty;if(!b.qty)break;
  }
 }
 return {world:next,remaining:remaining.filter(q=>q.qty>0)};
}
function produce(w:Market,remaining:readonly Quote[]):Market{
 let next=w;
 for(const p of [...w.traders].sort((a,b)=>a.id.localeCompare(b.id))){
  if(!p.producer||next.evolution.loop.lab.running.some(r=>r.actorId===p.id))continue;
  const op=opportunity(next,p,remaining);if(!op?.ready)continue;
  const {t}=op,id='market-batch:'+next.batches.length,key='market-done:'+next.batches.length;
  if(next.batches.length>=256)throw Error('MARKET_BATCH_LIMIT');
  if(held(next,p.id,t.id)+4>cap)continue;
  const rule:Operator={id,actorId:p.id,capability:p.producer.capability,method:'market-production',requires:[{key:'evo-knowledge:'+t.id,value:true}],effects:[{key,value:true}],cost:{[t.recipe.a]:2,[t.recipe.b]:2},gain:{[t.id]:4},risk:0,duration:2,reportTopic:'market-production'};
  next=update(next,p.id,a=>({...a,stock:{...a.stock,[t.id]:a.stock[t.id]??0},goals:[...a.goals,{key,value:true,priority:3}]}));
  const l=next.evolution.loop;
  next={...next,evolution:{...next.evolution,loop:{...l,operators:[...l.operators,rule]}},batches:[...next.batches,{id,actor:p.id,tech:t.id,at:now(w),demand:op.short,unitBid:op.unitBid}]};
 }
 return next;
}
export function advanceMarket(w:Market,elapsed:number):Market{
 if(!int(elapsed,0,10000)||!Number.isSafeInteger(now(w)+elapsed))throw Error('INVALID_MARKET_ADVANCE');
 let next=w;
 for(let i=0;i<elapsed;i++){
  next={...next,evolution:advanceEvolution(next.evolution,1)};
  next=settle(next);
  const quotes=procurementQuotes(next,baseQuotes(next));
  const matched=match(next,quotes);
  next=produce({...matched.world,quotes},matched.remaining);
  next={...next,evolution:{...next.evolution,loop:advanceLoop(next.evolution.loop,0)}};
 }
 return next;
}
