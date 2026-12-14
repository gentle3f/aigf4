/** V3D: bounded voluntary joint ventures over the fictional V3C market.
 * Membership is discovered from local offers, not a preset roster.
 * Charter rules are fixed; funding, trades and distributions are actual stock movements.
 * No live IO or production integration. */
import {advanceMarket,CREDIT,type Market,type Trader} from './worldMarketLab.js';
import {observeLoop} from './worldKernelLoopLab.js';
import {localBeliefs} from './worldKernelLab.js';
import type {PlannerActor,Stock} from './worldStrategyLab.js';
type Founder={stake:number;minGain:number;idleLimit:number;term:number};
type Investor={maxStake:number;minGain:number;maxTerm:number};
type Licensor={fee:number;royaltyBps:number};
export type Participant={id:string;founder?:Founder;investor?:Investor;licensor?:Licensor};
type Proposal={id:string;at:number;due:number;founder:string;investor:string;licensor:string;tech:string;founderStake:number;investorStake:number;fee:number;royaltyBps:number;estimate:number;term:number;idleLimit:number;status:'pending'|'accepted'|'rejected';reason?:string};
type Distribution={actor:string;stock:Stock};
type Venture={id:string;proposal:string;tech:string;founder:string;investor:string;licensor:string;founderStake:number;investorStake:number;fee:number;royaltyBps:number;at:number;term:number;idleLimit:number;originalProducer:NonNullable<Trader['producer']>;status:'active'|'winding-down'|'closed';exitAt?:number;exitBy?:string;reason?:string;closedAt?:number;royalty?:number;distributions?:readonly Distribution[]};
export type Society={market:Market;participants:readonly Participant[];proposals:readonly Proposal[];ventures:readonly Venture[]};
type Tech=Market['evolution']['technologies'][number];
const int=(x:number,lo=0,hi=1000000)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const tick=(s:Society)=>s.market.evolution.loop.lab.tick;
const actor=(s:Society,id:string)=>s.market.evolution.loop.lab.actors.find(a=>a.id===id)!;
const cash=(s:Society,id:string)=>actor(s,id).stock[CREDIT]??0;
const trader=(s:Society,id:string)=>s.market.traders.find(t=>t.id===id);
const participant=(s:Society,id:string)=>s.participants.find(p=>p.id===id);
const route=(s:Society,a:string,b:string)=>s.market.links.find(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a));
const occupied=(s:Society,id:string)=>s.ventures.some(v=>v.status!=='closed'&&(v.founder===id||v.investor===id))||s.proposals.some(p=>p.status==='pending'&&(p.founder===id||p.investor===id));
const known=(s:Society,id:string,t:Tech)=>{
 const k=s.market.evolution.loop.kernel,a=k.actors.find(x=>x.profile.id===id)!;
 return localBeliefs(k,id)['evo-knowledge:'+t.id]===true&&a.inbox.some(i=>k.reports.some(r=>r.id===i.reportId&&r.id.startsWith('evo-proof:')&&r.key==='evo-knowledge:'+t.id));
};
const originProof=(s:Society,id:string,t:Tech)=>{
 const k=s.market.evolution.loop.kernel,a=k.actors.find(x=>x.profile.id===id)!;
 return k.reports.find(r=>r.origin===id&&r.id.startsWith('evo-proof:')&&r.key==='evo-knowledge:'+t.id&&a.inbox.some(i=>i.reportId===r.id));
};
export function createSociety(market:Market,participants:readonly Participant[]):Society{
 const actors=market.evolution.loop.lab.actors,ids=participants.map(p=>p.id);
 if(market.evolution.loop.lab.tick!==0||market.evolution.loop.kernel.tick!==0||market.trades.length||market.batches.length||participants.length>32||new Set(ids).size!==ids.length||
 actors.some(a=>a.id.startsWith('venture-'))||
 participants.some(p=>!actors.some(a=>a.id===p.id)||!market.traders.some(t=>t.id===p.id)||
 (p.founder&&(!market.traders.some(t=>t.id===p.id&&t.producer)||!int(p.founder.stake,1,100000)||!int(p.founder.minGain)||!int(p.founder.idleLimit,2,1000)||!int(p.founder.term,3,1000)||p.founder.idleLimit>p.founder.term||
 market.evolution.researchers.some(r=>r.id===p.id)||market.evolution.loop.operators.some(o=>o.actorId===p.id)))||
 (p.investor&&(!int(p.investor.maxStake,1,100000)||!int(p.investor.minGain)||!int(p.investor.maxTerm,3,1000)))||
 (p.licensor&&(!int(p.licensor.fee,0,100000)||!int(p.licensor.royaltyBps,0,10000)))))throw Error('INVALID_SOCIETY_SEED');
 return structuredClone({market,participants,proposals:[],ventures:[]});
}
function update(s:Society,id:string,fn:(a:PlannerActor)=>PlannerActor):Society{
 const m=s.market,l=m.evolution.loop;
 return {...s,market:{...m,evolution:{...m.evolution,loop:{...l,lab:{...l.lab,actors:l.lab.actors.map(a=>a.id===id?fn(a):a)},kernel:{...l.kernel,actors:l.kernel.actors.map(a=>a.profile.id===id?{...a,profile:fn(a.profile)}:a)}}}}};
}
function delta(s:Society,id:string,changes:Stock):Society{
 return update(s,id,a=>{const stock={...a.stock};for(const [k,d] of Object.entries(changes)){const v=(stock[k]??0)+d;if(!int(v))throw Error('VENTURE_BALANCE');stock[k]=v;}return {...a,stock};});
}
function margin(s:Society,founder:string,t:Tech,prod:NonNullable<Trader['producer']>){
 const ask=trader(s,founder)!.techAsk+Math.ceil(trader(s,founder)!.techAsk/4);
 const bids=s.market.quotes.filter(q=>q.side==='bid'&&q.good===t.id&&q.actor!==founder&&q.price>=ask&&route(s,founder,q.actor)).sort((a,b)=>b.price-a.price||a.actor.localeCompare(b.actor));
 let left=4,revenue=0;
 for(const b of bids){const n=Math.min(left,b.qty);revenue+=n*Math.floor((b.price+ask)/2);left-=n;if(!left)break;}
 return revenue-4*prod.inputBid-prod.hurdle;
}
const share=(profit:number,stake:number,total:number)=>Math.floor(profit*stake/total);
function gains(p:Proposal){
 const distributable=Math.max(0,p.estimate-p.fee);
 const net=distributable-Math.floor(distributable*p.royaltyBps/10000),total=p.founderStake+p.investorStake;
 return {founder:share(net,p.founderStake,total),investor:share(net,p.investorStake,total)};
}
function propose(s:Society):Society{
 let next=s;
 for(const f of [...s.participants].filter(p=>p.founder).sort((a,b)=>a.id.localeCompare(b.id))){
  const cfg=f.founder!,tr=trader(next,f.id),prod=tr?.producer;
  if(!prod||occupied(next,f.id)||cash(next,f.id)<cfg.stake||cash(next,f.id)>=4*prod.inputBid||next.market.evolution.loop.lab.running.some(r=>r.actorId===f.id))continue;
  // The inventor's published license offer and the investor's advertised funding
  // terms are visible only through direct, established commercial links.
  for(const t of [...next.market.evolution.technologies].sort((a,b)=>a.id.localeCompare(b.id))){
   if(!known(next,f.id,t)||next.proposals.some(p=>p.founder===f.id&&p.tech===t.id&&p.status!=='rejected'))continue;
   const license=next.participants.filter(p=>p.id!==f.id&&p.licensor&&route(next,f.id,p.id)&&originProof(next,p.id,t)).sort((a,b)=>a.licensor!.fee-b.licensor!.fee||a.id.localeCompare(b.id))[0];
   if(!license)continue;
   const estimated=margin(next,f.id,t,prod);
   if(estimated<=license.licensor!.fee)continue;
   const offers=next.participants.filter(p=>p.id!==f.id&&p.id!==license.id&&p.investor&&route(next,f.id,p.id)&&!occupied(next,p.id)&&!next.proposals.some(q=>q.founder===f.id&&q.tech===t.id&&q.investor===p.id&&q.status==='rejected')).sort((a,b)=>a.investor!.maxStake-b.investor!.maxStake||a.id.localeCompare(b.id));
   for(const i of offers){
    const terms=i.investor!,stake=terms.maxStake,fee=license.licensor!.fee;
    if(cfg.stake+stake<4*prod.inputBid+fee||cfg.term>terms.maxTerm)continue;
    const p:Proposal={id:'venture-proposal:'+next.proposals.length,at:tick(next),due:tick(next)+Math.max(route(next,f.id,i.id)!.delay,route(next,f.id,license.id)!.delay),founder:f.id,investor:i.id,licensor:license.id,tech:t.id,founderStake:cfg.stake,investorStake:stake,fee,royaltyBps:license.licensor!.royaltyBps,estimate:estimated,term:cfg.term,idleLimit:cfg.idleLimit,status:'pending'};
    const g=gains(p);if(g.founder<cfg.minGain||g.investor<terms.minGain)continue;
    if(next.proposals.length>=64)throw Error('VENTURE_PROPOSAL_LIMIT');
    next={...next,proposals:[...next.proposals,p]};break;
   }
   if(occupied(next,f.id))break;
  }
 }
 return next;
}
function reject(s:Society,p:Proposal,reason:string):Society{
 return {...s,proposals:s.proposals.map(x=>x.id===p.id?{...x,status:'rejected',reason}:x)};
}
function accept(s:Society,p:Proposal):Society{
 const tr=trader(s,p.founder),prod=tr?.producer,fc=participant(s,p.founder)?.founder,ic=participant(s,p.investor)?.investor,lc=participant(s,p.licensor)?.licensor;
 const t=s.market.evolution.technologies.find(t=>t.id===p.tech);
 if(!tr||!prod||!fc||!ic||!lc||!t||!route(s,p.founder,p.investor)||!route(s,p.founder,p.licensor)||!known(s,p.founder,t)||!originProof(s,p.licensor,t))return reject(s,p,'offer unavailable');
 // Each party independently checks its own actual available balance and terms.
 if(cash(s,p.founder)<p.founderStake||cash(s,p.investor)<p.investorStake)return reject(s,p,'member declined: insufficient funds');
 if(cash(s,p.licensor)+p.fee>1000000||s.market.evolution.loop.lab.running.some(r=>r.actorId===p.founder)||s.market.batches.some(b=>b.actor===p.founder&&!s.market.evolution.loop.lab.outcomes.some(o=>o.primitiveId===b.id)))return reject(s,p,'member unavailable');
 const estimate=Math.min(p.estimate,margin(s,p.founder,t,prod));
 if(estimate<=p.fee)return reject(s,p,'member declined: no viable demand');
 const g=gains({...p,estimate});
 if(g.founder<fc.minGain||g.investor<ic.minGain||p.fee<lc.fee||p.royaltyBps<lc.royaltyBps)return reject(s,p,'member declined: terms no longer attractive');
 if(s.market.evolution.loop.kernel.actors.length>=128||s.ventures.length>=32)throw Error('VENTURE_LIMIT');
 const id='venture-'+String(s.ventures.length+1).padStart(4,'0');
 const v:Venture={id,proposal:p.id,tech:p.tech,founder:p.founder,investor:p.investor,licensor:p.licensor,founderStake:p.founderStake,investorStake:p.investorStake,fee:p.fee,royaltyBps:p.royaltyBps,at:tick(s),term:p.term,idleLimit:p.idleLimit,originalProducer:prod,status:'active'};
 let next=delta(s,p.founder,{[CREDIT]:-p.founderStake});
 next=delta(next,p.investor,{[CREDIT]:-p.investorStake});next=delta(next,p.licensor,{[CREDIT]:p.fee});
 const profile:PlannerActor={id,stock:{[CREDIT]:p.founderStake+p.investorStake-p.fee},beliefs:{},goals:[],capabilities:[prod.capability],maxRisk:actor(next,p.founder).maxRisk,preferences:['market-production']};
 const m=next.market,l=m.evolution.loop;
 // Founder delegates the commercial production role exclusively; counterparties
 // accept the delegated account through the existing bilateral relationship.
 const links=m.links.filter(x=>x.a===p.founder||x.b===p.founder).map(x=>({a:id,b:x.a===p.founder?x.b:x.a,delay:x.delay}));
 const k={...l.kernel,actors:[...l.kernel.actors,{profile:structuredClone(profile),inbox:[],decisionCount:0}]};
 const loop={...l,kernel:k,lab:{...l.lab,actors:[...l.lab.actors,profile]}};
 const proof=originProof(next,p.licensor,t)!;
 const revision=1+Math.max(...k.reports.filter(r=>r.origin===p.licensor&&r.key===proof.key).map(r=>r.revision));
 const licensed=observeLoop(loop,{...proof,id:'evo-proof:license:'+id,topic:'venture-license:'+id,revision},[p.licensor,id]);
 const {producer:delegated,...rest}=tr;
 return {...next,proposals:next.proposals.map(x=>x.id===p.id?{...x,status:'accepted'}:x),ventures:[...next.ventures,v],market:{...m,traders:[...m.traders.map(x=>x.id===p.founder?rest:x),{id,raw:{},techAsk:tr.techAsk,producer:prod}],links:[...m.links,...links],evolution:{...m.evolution,loop:licensed}}};
}
function progress(s:Society,v:Venture){
 const m=s.market;
 return Math.max(v.at,...m.trades.filter(t=>t.buyer===v.id||t.seller===v.id).map(t=>t.status==='settled'?t.due:t.at),...m.batches.filter(b=>b.actor===v.id).map(b=>b.at),...m.evolution.loop.lab.outcomes.filter(o=>o.actorId===v.id).map(o=>o.at));
}
function requestExit(s:Society,v:Venture):Society{
 const at=tick(s),idle=at-progress(s,v)>=v.idleLimit,expired=at-v.at>=v.term;
 if(!idle&&!expired)return s;
 const m=s.market,l=m.evolution.loop;
 // No fresh transactions after notice. Existing escrow and running work settle.
 // Cancel only unstarted goals; retain completed and running action records.
 const keep=new Set([...l.lab.running.map(r=>r.primitiveId),...l.lab.outcomes.map(o=>o.primitiveId)]);
 const remove=new Set(l.operators.filter(o=>o.actorId===v.id&&!keep.has(o.id)).flatMap(o=>o.effects.map(e=>e.key)));
 const a=(p:PlannerActor)=>p.id===v.id?{...p,goals:p.goals.filter(g=>!remove.has(g.key))}:p;
 return {...s,ventures:s.ventures.map(x=>x.id===v.id?{...x,status:'winding-down',exitAt:at,exitBy:idle?v.investor:v.founder,reason:idle?'no-progress':'term-ended'}:x),market:{...m,traders:m.traders.filter(t=>t.id!==v.id),links:m.links.filter(l=>l.a!==v.id&&l.b!==v.id),evolution:{...m.evolution,loop:{...l,operators:l.operators.filter(o=>o.actorId!==v.id||keep.has(o.id)),lab:{...l.lab,actors:l.lab.actors.map(a)},kernel:{...l.kernel,actors:l.kernel.actors.map(x=>({...x,profile:a(x.profile)}))}}}}};
}
function close(s:Society,v:Venture):Society{
 const m=s.market;
 if(m.trades.some(t=>t.status==='escrow'&&(t.buyer===v.id||t.seller===v.id))||m.evolution.loop.lab.running.some(r=>r.actorId===v.id))return s;
 const stock=actor(s,v.id).stock,capital=v.founderStake+v.investorStake;
 const royalty=Math.floor(Math.max(0,(stock[CREDIT]??0)-capital)*v.royaltyBps/10000);
 const f:Record<string,number>={},i:Record<string,number>={};
 for(const [k,n] of Object.entries(stock)){
  const value=n-(k===CREDIT?royalty:0);f[k]=share(value,v.founderStake,capital);i[k]=value-f[k];
 }
 let next=delta(s,v.id,Object.fromEntries(Object.entries(stock).map(([k,n])=>[k,-n])));
 next=delta(next,v.licensor,{[CREDIT]:royalty});next=delta(next,v.founder,f);next=delta(next,v.investor,i);
 const distributions=[{actor:v.founder,stock:f},{actor:v.investor,stock:i},{actor:v.licensor,stock:{[CREDIT]:royalty}}];
 next=update(next,v.id,a=>({...a,goals:[],capabilities:[]}));
 return {...next,ventures:next.ventures.map(x=>x.id===v.id?{...x,status:'closed',closedAt:tick(next),royalty,distributions}:x),market:{...next.market,traders:next.market.traders.map(t=>t.id===v.founder?{...t,producer:v.originalProducer}:t)}};
}
/** Preserve a potential founder's capital when a complete batch is beyond
 * their conservative budget. Do not block other independently viable work. */
function marketTick(s:Society):Market{
 const held=new Map<string,NonNullable<Trader['producer']>>();
 const m=s.market;
 for(const p of s.participants){
  const cfg=p.founder,tr=trader(s,p.id),prod=tr?.producer;
  if(!cfg||!prod||cash(s,p.id)<cfg.stake||cash(s,p.id)>=4*prod.inputBid||
    m.evolution.loop.lab.running.some(r=>r.actorId===p.id)||m.batches.some(b=>b.actor===p.id&&!m.evolution.loop.lab.outcomes.some(o=>o.primitiveId===b.id)))continue;
  const stock=actor(s,p.id).stock;
  const viable=m.evolution.technologies.some(t=>known(s,p.id,t)&&[t.recipe.a,t.recipe.b].reduce((n,k)=>n+Math.max(0,2-(stock[k]??0))*prod.inputBid,0)<=cash(s,p.id));
  if(!viable)held.set(p.id,prod);
 }
 if(!held.size)return advanceMarket(m,1);
 const advanced=advanceMarket({...m,traders:m.traders.map(t=>{if(!held.has(t.id))return t;const {producer,...rest}=t;return rest;})},1);
 return {...advanced,traders:advanced.traders.map(t=>held.has(t.id)?{...t,producer:held.get(t.id)!}:t)};
}
/** Opt-in institution lifecycle override; default V3D behavior unchanged. */
export function advanceSociety(s:Society,elapsed:number,managedIds:readonly string[]=[]):Society{
 if(!int(elapsed,0,10000)||!Number.isSafeInteger(tick(s)+elapsed))throw Error('INVALID_SOCIETY_ADVANCE');
 let next=s;
 for(let n=0;n<elapsed;n++){
  next={...next,market:marketTick(next)};
  for(const v of next.ventures.filter(v=>v.status==='active'&&!managedIds.includes(v.id)))next=requestExit(next,v);
  for(const v of next.ventures.filter(v=>v.status==='winding-down'))next=close(next,v);
  for(const p of next.proposals.filter(p=>p.status==='pending'&&p.due<=tick(next)))next=accept(next,p);
  next=propose(next);
 }
 return next;
}
