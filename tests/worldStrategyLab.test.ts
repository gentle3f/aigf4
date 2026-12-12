import test from 'node:test';
import assert from 'node:assert/strict';
import {composeStrategy,arbitrateFirstSteps,type PlannerActor,type Primitive} from '../worldStrategyLab.js';
import {advanceLabClock,startLabAction,proposeLabStrategies,type LabWorld,type CatalogEntry} from '../worldMultiActorLab.js';
import {derivePlayerPace,decidePresentation} from '../worldPacingLab.js';
const L=(key:string,value=true)=>({key,value});
const actor=(id:string,overrides:Partial<PlannerActor>={}):PlannerActor=>({id,beliefs:{ore:true},stock:{funds:2,material:0},goals:[{...L('sample'),priority:5}],capabilities:['gather','refine','study'],maxRisk:.5,preferences:['research'],...overrides});
const primitive=(id:string,capability:string,requires:Primitive['requires'],effects:Primitive['effects'],overrides:Partial<CatalogEntry>={}):CatalogEntry=>({id,capability,method:'research',requires,effects,cost:{},gain:{},risk:.05,duration:1,...overrides});
const catalog:CatalogEntry[]=[
 primitive('obtain-ore','gather',[L('ore')],[L('raw')],{cost:{funds:1},gain:{material:1}}),
 primitive('refine-ore','refine',[L('raw')],[L('refined')],{cost:{material:1},exclusive:'furnace',duration:2}),
 primitive('analyze','study',[L('refined')],[L('sample')]),
];
const world=(actors:PlannerActor[],facts:LabWorld['facts']={ore:true}):LabWorld=>({tick:0,actors,facts,running:[],outcomes:[]});
test('planner constructs a multi-step solution not supplied as a plan; insufficient depth cannot reach it',()=>{
 const a=actor('A');const before=JSON.stringify({a,catalog});
 assert.equal(composeStrategy(a,catalog,{depth:2}).plan,undefined);
 const r=composeStrategy(a,catalog);assert.equal(r.status,'proposed');assert.deepEqual(r.plan?.steps.map(s=>s.id),['obtain-ore','refine-ore','analyze']);
 assert.equal(r.plan?.objectiveScore,5);assert.equal(JSON.stringify({a,catalog}),before);
 assert.deepEqual(composeStrategy(a,[...catalog].reverse()),r);
});
test('unseen combination of arbitrary renamed primitives works without domain scripts',()=>{
 const names=new Map([['ore','x7'],['raw','m3'],['refined','z2'],['sample','b4']]);
 const rename=(l:{key:string;value:boolean})=>({...l,key:names.get(l.key)!});
 const c=catalog.map((p,i)=>({...p,id:'operator-'+i,requires:p.requires.map(rename),effects:p.effects.map(rename)}));
 const a=actor('B',{beliefs:{x7:true},goals:[{key:'b4',value:true,priority:5}]});
 assert.deepEqual(composeStrategy(a,c).plan?.steps.map(s=>s.id),['operator-0','operator-1','operator-2']);
});
test('capabilities, unknowns, resource balance and accumulated risk constrain composition',()=>{
 assert.equal(composeStrategy(actor('A',{capabilities:['gather','study']}),catalog).plan,undefined);
 assert.equal(composeStrategy(actor('A',{stock:{funds:0,material:0}}),catalog).plan,undefined);
 assert.equal(composeStrategy(actor('A',{beliefs:{}}),catalog).plan,undefined);
 assert.equal(composeStrategy(actor('A',{maxRisk:.1}),catalog).plan,undefined);
 assert.equal(composeStrategy(actor('A',{beliefs:{sample:true}}),catalog).status,'satisfied');
 const falseOnly=primitive('false','study',[L('secret',false)],[L('sample')]);
 assert.equal(composeStrategy(actor('A'),[falseOnly]).plan,undefined);
 assert.equal(composeStrategy(actor('A'),catalog,{nodeLimit:1}).status,'budget-exhausted');
});
test('changed constraints produce different plan; the shortest direct path is not hardcoded',()=>{
 const alternative=primitive('purchase-sample','trade',[L('market')],[L('sample')],{cost:{funds:2},duration:1,method:'trade',risk:.01});
 const a=actor('A',{capabilities:['gather','refine','study','trade'],beliefs:{ore:true,market:true}});
 assert.deepEqual(composeStrategy(a,[...catalog,alternative]).plan?.steps.map(s=>s.id),['purchase-sample']);
 const poor={...a,stock:{funds:1,material:0}};
 assert.deepEqual(composeStrategy(poor,[...catalog,alternative]).plan?.steps.map(s=>s.id),['obtain-ore','refine-ore','analyze']);
});
test('world changes only with explicit clock, and privacy survives completed actions',()=>{
 const base=world([actor('A'),actor('B')]);const before=JSON.stringify(base);
 const s=startLabAction(base,catalog,'A','obtain-ore');assert.equal(s.status,'started');assert.equal(s.world.facts.raw,undefined);
 assert.equal(s.world.actors[0].stock.funds,1);assert.equal(s.world.actors[0].stock.material,0);
 const h=[{role:'user',content:{text:'我想逐步研究'}},...Array.from({length:30},()=>[{role:'model',content:{text:'研究結果'}},{role:'user',content:{text:'繼續'}}]).flat()];
 assert.equal(derivePlayerPace(h).mode,'focus');assert.equal(decidePresentation(derivePlayerPace(h),'discretionary-contact'),'defer-contact');
 for(let i=0;i<30;i++)assert.equal(advanceLabClock(s.world,catalog,0),s.world);
 const next=advanceLabClock(s.world,catalog,1);assert.equal(next.facts.raw,true);assert.equal(next.actors[0].beliefs.raw,true);assert.equal(next.actors[1].beliefs.raw,undefined);
 assert.equal(next.actors[0].stock.material,1);assert.equal(JSON.stringify(base),before);
});
test('workshop contention causes independent replanning; a busy actor cannot start twice',()=>{
 const a=actor('A',{beliefs:{raw:true},stock:{funds:0,material:1}});
 const b=actor('B',{beliefs:{raw:true},stock:{funds:0,material:1}});
 const w=world([a,b],{raw:true});
 const plans=proposeLabStrategies(w,catalog).flatMap(p=>p.plan?[{actorId:p.actorId,plan:p.plan}]:[]);
 assert.deepEqual(arbitrateFirstSteps(plans).map(r=>r.status),['proposed','contended']);
 assert.deepEqual(arbitrateFirstSteps([...plans].reverse()),arbitrateFirstSteps(plans));
 const s=startLabAction(w,catalog,'A','refine-ore');assert.equal(s.status,'started');
 assert.equal(startLabAction(s.world,catalog,'A','refine-ore').status,'busy');
 assert.equal(startLabAction(s.world,catalog,'B','refine-ore').status,'contended');
 const half=advanceLabClock(s.world,catalog,1);assert.equal(half.facts.refined,undefined);
 const end=advanceLabClock(half,catalog,1);assert.equal(end.facts.refined,true);
 assert.equal(startLabAction(end,catalog,'B','refine-ore').status,'started');
});
test('agreement needs explicit acceptance; mere invitation neither spends resources nor reveals facts',()=>{
 const invitation=primitive('joint-study','study',[L('ore')],[L('sample')],{contact:'B',witnesses:['B']});
 const w=world([actor('A'),actor('B'),actor('C')]);const c=[invitation];
 assert.equal(startLabAction(w,c,'A',invitation.id).status,'consent-needed');
 assert.equal(startLabAction(w,c,'A',invitation.id,{actorId:'A',primitiveId:invitation.id,recipientId:'C'}).status,'consent-needed');
 const s=startLabAction(w,c,'A',invitation.id,{actorId:'A',primitiveId:invitation.id,recipientId:'B'});
 const next=advanceLabClock(s.world,c,1);assert.equal(next.actors[1].beliefs.sample,true);assert.equal(next.actors[2].beliefs.sample,undefined);
});
test('two actors can invalidate each other’s expectations without omniscient disclosure',()=>{
 const seize=primitive('remove-ore','gather',[L('ore')],[L('ore',false)],{duration:1});
 const gather=primitive('collect','gather',[L('ore')],[L('sample')],{duration:2,cost:{funds:1}});
 const c=[seize,gather];const w=world([actor('A'),actor('B')]);
 const a=startLabAction(w,c,'A','remove-ore');const b=startLabAction(a.world,c,'B','collect');
 const end=advanceLabClock(b.world,c,2);
 assert.equal(end.facts.sample,undefined);assert.equal(end.actors[1].beliefs.ore,true);
 assert.deepEqual(end.outcomes.map(o=>o.result),['completed','failed']);
 assert.equal(end.actors[1].stock.funds,1);
 assert.equal(startLabAction(end,c,'B','collect').status,'blocked');
});
test('no-op and previously achieved goals cannot accumulate artificial strategy',()=>{
 const c=[primitive('idle','study',[],[])];
 assert.equal(composeStrategy(actor('A'),c).plan,undefined);
 assert.equal(composeStrategy(actor('A',{goals:[]}),c).expanded,0);
});

test('observed contention triggers an alternative strategy, not a fixed rival event',()=>{
 const a=actor('A',{beliefs:{raw:true},stock:{funds:0,material:1}});
 const b=actor('B',{beliefs:{raw:true},stock:{funds:0,material:1},capabilities:['refine','study','improvise']});
 const improvise=primitive('cold-refining','improvise',[L('raw')],[L('refined')],{cost:{material:1},duration:4,risk:.15});
 const c=[...catalog,improvise];
 const base=world([a,b],{raw:true});
 const started=startLabAction(base,c,'A','refine-ore');
 assert.equal(proposeLabStrategies(started.world,c)[0].plan?.steps[0].id,'refine-ore');
 assert.equal(startLabAction(started.world,c,'B','refine-ore').status,'contended');
 const retry=proposeLabStrategies(started.world,c,{B:['furnace']})[0];
 assert.equal(retry.actorId,'B');assert.deepEqual(retry.plan?.steps.map(s=>s.id),['cold-refining','analyze']);
 const other=startLabAction(started.world,c,'B',retry.plan!.steps[0].id);
 assert.equal(other.status,'started');
 const end=advanceLabClock(other.world,c,4);
 assert.deepEqual(end.outcomes.map(o=>o.result),['completed','completed']);
});
test('invitation does not acquire an exclusive asset before agreement',()=>{
 const p=primitive('invite','study',[L('ore')],[L('sample')],{contact:'B',exclusive:'furnace'});
 const q=primitive('solo','study',[L('ore')],[L('sample')],{exclusive:'furnace'});
 const x=composeStrategy(actor('A'),[p]).plan!,y=composeStrategy(actor('B'),[q]).plan!;
 assert.deepEqual(arbitrateFirstSteps([{actorId:'A',plan:x},{actorId:'B',plan:y}]).map(r=>r.status),['invitation','proposed']);
});
