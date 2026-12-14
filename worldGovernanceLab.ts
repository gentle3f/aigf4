/** V3E: opt-in persistent institutions over actual V3D ventures.
 * Members vote by their own declared utilities. No player actions, provider or IO.
 * Charter, appraisal and majority rule are explicit experimental assumptions.
 */
import {advanceSociety,type Society} from './worldSocietyLab.js';
import {CREDIT} from './worldMarketLab.js';
import {localBeliefs} from './worldKernelLab.js';
import type {PlannerActor,Stock} from './worldStrategyLab.js';
export type Preference={id:string;continuity:number;liquidity:number;research:number;leadership:number;renew?:boolean;licenseRenew?:boolean;joinCapital?:number;exitWealth?:number;grantCash?:number};
type Member={id:string;units:number;joined:number};
type Motion={kind:'admit';candidate:string;capital:number}|{kind:'elect';candidate:string}|{kind:'grant';recipient:string;tech:string;quantity:number;cash:number}|{kind:'dividend';cash:number}|{kind:'retain'};
type Ballot={member:string;choice:string;score:number};
type Decision={at:number;institution:string;motion:Motion|'charter'|'exit';result:'passed'|'rejected'|'executed'|'deferred';ballots:readonly Ballot[];actor?:string;detail?:string};
type Pending={at:number;due:number;choices:readonly Motion[];signature:string};
type Institution={id:string;at:number;leader:string;members:readonly Member[];reserve:number;royaltyPaid:number;pending?:Pending;attempted:readonly string[];grants:readonly string[];exits:readonly {id:string;at:number;stock:Stock}[]};
export type Governance={society:Society;preferences:readonly Preference[];institutions:readonly Institution[];charterReviewed:readonly string[];decisions:readonly Decision[]};
const int=(x:number,l=0,h=1000000)=>Number.isSafeInteger(x)&&x>=l&&x<=h;
const tick=(w:Governance)=>w.society.market.evolution.loop.lab.tick;
const a=(w:Governance,id:string)=>w.society.market.evolution.loop.lab.actors.find(x=>x.id===id)!;
const cash=(w:Governance,id:string)=>a(w,id).stock[CREDIT]??0;
const pref=(w:Governance,id:string)=>w.preferences.find(x=>x.id===id);
const members=(i:Institution)=>i.members.reduce((n,m)=>n+m.units,0);
const local=(w:Governance,x:string,y:string)=>w.society.market.links.find(l=>(l.a===x&&l.b===y)||(l.a===y&&l.b===x));
const quiet=(w:Governance,id:string)=>!w.society.market.trades.some(t=>t.status==='escrow'&&(t.buyer===id||t.seller===id))&&!w.society.market.evolution.loop.lab.running.some(r=>r.actorId===id)&&!w.society.market.batches.some(b=>b.actor===id&&!w.society.market.evolution.loop.lab.outcomes.some(o=>o.primitiveId===b.id));
const label=(m:Motion)=>m.kind==='retain'?'retain':m.kind==='dividend'?'dividend':m.kind+':'+('candidate' in m?m.candidate:m.recipient+':'+m.tech);
const known=(w:Governance,id:string,tech:string)=>{
 const k=w.society.market.evolution.loop.kernel,who=k.actors.find(x=>x.profile.id===id);
 return !!who&&localBeliefs(k,id)['evo-knowledge:'+tech]===true&&who.inbox.some(i=>k.reports.some(r=>r.id===i.reportId&&r.id.startsWith('evo-proof:')&&r.key==='evo-knowledge:'+tech));
};
export function createGovernance(society:Society,preferences:readonly Preference[]):Governance{
 const ids=preferences.map(p=>p.id);
 if(society.market.evolution.loop.lab.tick!==0||society.ventures.length||ids.length>64||new Set(ids).size!==ids.length||
 preferences.some(p=>!society.market.evolution.loop.lab.actors.some(a=>a.id===p.id)||![p.continuity,p.liquidity,p.research,p.leadership].every(x=>int(x,0,10))||
 (p.joinCapital!==undefined&&!int(p.joinCapital,1,100000))||(p.exitWealth!==undefined&&!int(p.exitWealth,1,1000000))||(p.grantCash!==undefined&&!int(p.grantCash,0,100000))))throw Error('INVALID_GOVERNANCE_SEED');
 return structuredClone({society,preferences,institutions:[],charterReviewed:[],decisions:[]});
}
function patch(w:Governance,i:Institution):Governance{return {...w,institutions:w.institutions.map(x=>x.id===i.id?i:x)};}
function log(w:Governance,i:string,m:Decision['motion'],result:Decision['result'],ballots:readonly Ballot[],detail?:string,actor?:string):Governance{
 if(w.decisions.length>=4096)throw Error('GOVERNANCE_DECISION_LIMIT');
 return {...w,decisions:[...w.decisions,{at:tick(w),institution:i,motion:m,result,ballots,...(detail?{detail}:{}),...(actor?{actor}:{})}]};
}
function move(w:Governance,from:string,to:string,stock:Stock):Governance{
 if(from===to)throw Error('SELF_TRANSFER');
 const m=w.society.market,l=m.evolution.loop;
 const change=(x:PlannerActor)=>{
  if(x.id!==from&&x.id!==to)return x;
  const s={...x.stock};for(const [k,v] of Object.entries(stock)){if(!int(v))throw Error('INVALID_TRANSFER');const n=(s[k]??0)+(x.id===from?-v:v);if(!int(n))throw Error('GOVERNANCE_BALANCE');s[k]=n;}
  return {...x,stock:s};
 };
 return {...w,society:{...w.society,market:{...m,evolution:{...m.evolution,loop:{...l,lab:{...l.lab,actors:l.lab.actors.map(change)},kernel:{...l.kernel,actors:l.kernel.actors.map(x=>({...x,profile:change(x.profile)}))},wake:[...new Set([...l.wake,from,to])].sort()}}}}};
}
/** Realized historical sale proceeds minus settled input purchases and fee.
 * No unrealized stock valuation enters the licensing royalty. */
function royaltyDue(w:Governance,i:Institution){
 const v=w.society.ventures.find(x=>x.id===i.id)!;
 const net=w.society.market.trades.filter(t=>t.status==='settled').reduce((n,t)=>n+(t.seller===i.id?t.qty*t.price:t.buyer===i.id?-t.qty*t.price:0),-v.fee);
 return Math.max(0,Math.floor(Math.max(0,net)*v.royaltyBps/10000)-i.royaltyPaid);
}
function royalties(w:Governance,i:Institution):Governance{
 const v=w.society.ventures.find(x=>x.id===i.id)!;
 const due=Math.min(cash(w,i.id),royaltyDue(w,i));
 if(!due||cash(w,v.licensor)+due>1000000)return w;
 return patch(move(w,i.id,v.licensor,{[CREDIT]:due}),{...i,royaltyPaid:i.royaltyPaid+due});
}
function charter(w:Governance):Governance{
 let next=w;
 for(const v of w.society.ventures.filter(v=>v.status==='active'&&!w.charterReviewed.includes(v.id))){
  if(!quiet(next,v.id)||cash(next,v.id)<=v.founderStake+v.investorStake)continue;
  const ids=[v.founder,v.investor,v.licensor];
  const ballots=ids.map(id=>{const p=pref(next,id),score=p?p.continuity+p.research-p.liquidity:0;const yes=id===v.licensor?p?.licenseRenew===true:p?.renew===true&&score>=0;return {member:id,choice:yes?'renew':'decline',score};});
  const yes=ballots.every(b=>b.choice==='renew');
  next={...next,charterReviewed:[...next.charterReviewed,v.id]};
  next=log(next,v.id,'charter',yes?'passed':'rejected',ballots);
  if(!yes)continue;
  const i:Institution={id:v.id,at:tick(next),leader:v.founder,members:[{id:v.founder,units:v.founderStake*1000,joined:tick(next)},{id:v.investor,units:v.investorStake*1000,joined:tick(next)}],reserve:4*v.originalProducer.inputBid,royaltyPaid:0,attempted:[],grants:[],exits:[]};
  next={...next,institutions:[...next.institutions,i]};next=royalties(next,i);
 }
 return next;
}
/** Conservative appraisal from treasury cash and the institution's own last
 * settled transaction for each good. Unpriced goods are not assigned a price. */
function appraisal(w:Governance,i:Institution){
 return Math.max(1,Object.entries(a(w,i.id).stock).reduce((n,[k,v])=>{
  if(k===CREDIT)return n+v;
  const trade=[...w.society.market.trades].reverse().find(t=>t.status==='settled'&&t.good===k&&(t.buyer===i.id||t.seller===i.id));
  return n+v*(trade?.price??0);
 },0));
}
function candidates(w:Governance,i:Institution):Motion[]{
 const active=new Set([...w.institutions.flatMap(x=>x.members.map(m=>m.id)),...w.society.ventures.filter(v=>v.status!=='closed').flatMap(v=>[v.founder,v.investor]),...w.society.proposals.filter(p=>p.status==='pending').flatMap(p=>[p.founder,p.investor])]);
 const admission=w.preferences.filter(p=>p.joinCapital&&p.renew&&p.continuity+p.research>=p.liquidity&&!active.has(p.id)&&!i.exits.some(e=>e.id===p.id)&&local(w,i.id,p.id)&&cash(w,p.id)>=p.joinCapital&&cash(w,i.id)+p.joinCapital<=1000000&&Math.floor(p.joinCapital*members(i)/appraisal(w,i))>0).sort((a,b)=>b.joinCapital!-a.joinCapital!||a.id.localeCompare(b.id));
 const administrative:Motion[]=i.members.length<8?admission.map(p=>({kind:'admit',candidate:p.id,capital:p.joinCapital!})):[];
 const current=pref(w,i.leader)?.leadership??0;
 const leaders=i.members.filter(m=>m.id!==i.leader&&(pref(w,m.id)?.leadership??0)>current).sort((a,b)=>(pref(w,b.id)?.leadership??0)-(pref(w,a.id)?.leadership??0)||a.id.localeCompare(b.id));
 administrative.push(...leaders.map((m):Motion=>({kind:'elect',candidate:m.id})));
 const available=Math.max(0,cash(w,i.id)-i.reserve-royaltyDue(w,i));
 if(!available)return administrative;
 const grants:Motion[]=[];
 for(const r of w.society.market.evolution.researchers){
  const p=pref(w,r.id),route=local(w,i.id,r.id);if(p?.grantCash===undefined||!route||p.grantCash>available||cash(w,r.id)+p.grantCash>1000000)continue;
  // Researcher's local request: needs physical stock of a known product and
  // holds another known input. The institution sees only the offered request.
  for(const t of w.society.market.evolution.technologies){
   if(i.grants.includes(r.id+':'+t.id)||t.generation>=w.society.market.evolution.maxGeneration||!known(w,r.id,t.id)||!known(w,i.id,t.id)||(a(w,i.id).stock[t.id]??0)<2||(a(w,r.id).stock[t.id]??0)>=2||!r.inputs.some(k=>(a(w,r.id).stock[k]??0)>=2))continue;
   grants.push({kind:'grant',recipient:r.id,tech:t.id,quantity:2,cash:p.grantCash});
  }
 }
 // At most one dividend resolution for a given realized sales history.
 const paid=w.decisions.some(d=>d.institution===i.id&&d.result==='passed'&&typeof d.motion!=='string'&&d.motion.kind==='dividend'&&d.detail==='sales:'+w.society.market.trades.filter(t=>t.seller===i.id&&t.status==='settled').length);
 const options=[...grants];
 if(!paid&&available>=2)options.push({kind:'dividend',cash:Math.floor(available/2)});
 return [...administrative,...options];
}
function score(w:Governance,i:Institution,p:Preference,m:Motion){
 switch(m.kind){
  case 'retain':return 2*p.continuity;
  case 'admit':return 3*p.continuity+p.research-p.liquidity;
  case 'elect':return 2*p.continuity+2*((pref(w,m.candidate)?.leadership??0)-(pref(w,i.leader)?.leadership??0))-Math.abs(p.research-(pref(w,m.candidate)?.research??0));
  case 'grant':return 3*p.research+p.continuity-p.liquidity;
  case 'dividend':return 3*p.liquidity-p.research;
 }
}
function agenda(w:Governance,i:Institution){
 const all=candidates(w,i);
 for(const kinds of [['admit'],['elect'],['grant','dividend']]){
  const c=all.filter(m=>kinds.includes(m.kind));if(!c.length)continue;
  const signature=JSON.stringify([i.members.map(m=>m.id),i.leader,c,cash(w,i.id),w.society.market.evolution.technologies.length]);
  if(!i.attempted.includes(signature))return {c,signature};
 }
 return undefined;
}
function propose(w:Governance,i:Institution):Governance{
 if(i.pending||!quiet(w,i.id))return w;
 const next=agenda(w,i);if(!next)return w;
 return patch(w,{...i,pending:{at:tick(w),due:tick(w)+1,choices:[...next.c,{kind:'retain'}],signature:next.signature}});
}
function decide(w:Governance,i:Institution):Governance{
 const p=i.pending;if(!p||p.due>tick(w)||!quiet(w,i.id))return w;
 const nextChoices=candidates(w,i);
 const choices=p.choices.filter(m=>m.kind==='retain'||nextChoices.some(c=>JSON.stringify(c)===JSON.stringify(m)));
 const votes=i.members.map(m=>{
  const profile=pref(w,m.id)!;
  const ranked=choices.map(c=>({choice:label(c),score:score(w,i,profile,c)})).sort((a,b)=>b.score-a.score||(a.choice==='retain'?-1:b.choice==='retain'?1:a.choice.localeCompare(b.choice)));
  return {member:m.id,...ranked[0]};
 });
 const winner=choices.find(c=>votes.filter(v=>v.choice===label(c)).length>i.members.length/2);
 const {pending,...rest}=i;
 let updated:Institution={...rest,attempted:[...i.attempted,p.signature]};
 let next=patch(w,updated);
 if(!winner||winner.kind==='retain')return log(next,i.id,p.choices[0],'rejected',votes,winner?'status quo':'no majority');
 if(winner.kind==='admit'){
  const units=Math.floor(winner.capital*members(i)/appraisal(next,i));
  if(units<=0||!int(units,1,1000000000))return log(next,i.id,winner,'rejected',votes,'unrepresentable equity');
  next=move(next,winner.candidate,i.id,{[CREDIT]:winner.capital});
  updated={...updated,members:[...updated.members,{id:winner.candidate,units,joined:tick(next)}]};
 }else if(winner.kind==='elect'){
  updated={...updated,leader:winner.candidate};
 }else if(winner.kind==='grant'){
  next=move(next,i.id,winner.recipient,{[CREDIT]:winner.cash,[winner.tech]:winner.quantity});
  updated={...updated,grants:[...updated.grants,winner.recipient+':'+winner.tech]};
  // The research sponsor and recipient agree to a forward publication link;
  // the sponsor receives subsequent actual reports, not future knowledge now.
  const m=next.society.market,l=m.evolution.loop,k=l.kernel;
  if(!k.channels.some(c=>c.from===winner.recipient&&c.to===i.id&&c.topic==='evo-research')){
   const delay=local(next,i.id,winner.recipient)!.delay;
   if(k.channels.length>=1024)throw Error('GOVERNANCE_CHANNEL_LIMIT');
   next={...next,society:{...next.society,market:{...m,evolution:{...m.evolution,loop:{...l,kernel:{...k,channels:[...k.channels,{from:winner.recipient,to:i.id,topic:'evo-research',delay}]}}}}}};
  }
 }else{
  // Pay pro rata with floor rounding; residue stays in the treasury.
  for(const member of i.members){const n=Math.floor(winner.cash*member.units/members(i));if(n)next=move(next,i.id,member.id,{[CREDIT]:n});}
 }
 next=patch(next,updated);
 return log(next,i.id,winner,'passed',votes,winner.kind==='dividend'?'sales:'+next.society.market.trades.filter(t=>t.seller===i.id&&t.status==='settled').length:undefined);
}
function exits(w:Governance,i:Institution):Governance{
 if(i.pending||!quiet(w,i.id)||i.members.length<=2)return w;
 const v=w.society.ventures.find(x=>x.id===i.id)!;
 for(const m of i.members){
  // Founding operator's delegation is a separate contract. This prototype
  // cannot transfer that obligation, so founder exit is not simulated.
  if(m.id===v.founder||m.id===i.leader)continue;
  const target=pref(w,m.id)?.exitWealth;if(target===undefined)continue;
  const stock=Object.fromEntries(Object.entries(a(w,i.id).stock).map(([k,n])=>[k,Math.floor(n*m.units/members(i))]));
  const amount=stock[CREDIT]??0;
  if(cash(w,m.id)+amount<target||cash(w,i.id)-amount<i.reserve+royaltyDue(w,i)||Object.entries(stock).some(([k,n])=>(a(w,m.id).stock[k]??0)+n>1000000))continue;
  const next=move(w,i.id,m.id,stock);
  return log(patch(next,{...i,members:i.members.filter(x=>x.id!==m.id),exits:[...i.exits,{id:m.id,at:tick(w),stock}]}),i.id,'exit','executed',[],'voluntary redemption',m.id);
 }
 return w;
}
export function advanceGovernance(w:Governance,elapsed:number):Governance{
 if(!int(elapsed,0,10000)||!Number.isSafeInteger(tick(w)+elapsed))throw Error('INVALID_GOVERNANCE_ADVANCE');
 let next=w;
 for(let n=0;n<elapsed;n++){
  next={...next,society:advanceSociety(next.society,1,next.institutions.map(i=>i.id))};
  next=charter(next);
  for(const id of next.institutions.map(i=>i.id)){
   const get=()=>next.institutions.find(i=>i.id===id)!;
   if(quiet(next,id))next=royalties(next,get());
   next=decide(next,get());
   // Give membership, leadership and research motions a chance before redemption.
   if(!get().pending&&!agenda(next,get())?.c.some(c=>c.kind==='admit'||c.kind==='elect'||c.kind==='grant'))next=exits(next,get());
   next=propose(next,get());
  }
 }
 return next;
}
