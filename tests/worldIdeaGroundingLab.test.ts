import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLocalIdeaRequest,evaluateGeneratedIdeas,exhaustiveGroundingBaseline,selectGroundedStrategy,fact,type LocalView} from '../worldIdeaGroundingLab.js';
import type {PlannerActor} from '../worldStrategyLab.js';
const F=(predicate:string,args:string[],value=true)=>({predicate,args,value});
const entities=[
 {id:'moon-glass',sort:'material',label:'月光玻璃',evidenceId:'glass-note'},
 {id:'copper-leaf',sort:'material',label:'銅葉',evidenceId:'copper-note'},
 {id:'river-clay',sort:'material',label:'河泥',evidenceId:'clay-note'},
 {id:'fog-beacon',sort:'device',label:'霧中訊號燈',evidenceId:'beacon-note'},
 {id:'music-box',sort:'device',label:'音樂盒',evidenceId:'box-note'},
 {id:'hidden-crystal',sort:'material',label:'其他角色私藏的晶體',evidenceId:'private-note'},
 {id:'guild',sort:'person',label:'工匠會代表',evidenceId:'guild-note'},
];
const evidenceIds=['glass-note','copper-note','clay-note','beacon-note','box-note','guild-note'];
const initial=[fact('owned',['moon-glass']),fact('owned',['copper-leaf']),fact('owned',['river-clay']),fact('compatible',['moon-glass','fog-beacon']),fact('compatible',['copper-leaf','music-box'])];
const actor:PlannerActor={id:'maker',beliefs:Object.fromEntries(initial.map(l=>[l.key,l.value])),stock:{funds:4,hours:8},capabilities:['inspect','assemble','verify','contact'],goals:[{...fact('verified',['fog-beacon']),priority:5}],maxRisk:.5,preferences:['research']};
const base={method:'research',cost:{hours:1},gain:{},risk:.02,duration:1};
const view:LocalView={actor,entities,evidenceIds,rules:[
 {...base,id:'inspect-material',capability:'inspect',slots:[{name:'material',sort:'material'}],requires:[F('owned',['$material'])],effects:[F('characterized',['$material'])]},
 {...base,id:'assemble-device',capability:'assemble',slots:[{name:'material',sort:'material'},{name:'device',sort:'device'}],requires:[F('characterized',['$material']),F('compatible',['$material','$device'])],effects:[F('prototype',['$device'])],cost:{funds:2,hours:2}},
 {...base,id:'bench-test',capability:'verify',slots:[{name:'device',sort:'device'}],requires:[F('prototype',['$device'])],effects:[F('verified',['$device'])]},
 {...base,id:'invite-guild',capability:'contact',slots:[{name:'recipient',sort:'person'}],requires:[],effects:[F('meeting-proposed',['$recipient'])],contactSlot:'recipient'},
]};
// These suggestions were composed for this synthetic scene in the chat,
// not obtained from an external provider or from the user's saved story.
const response={ideas:[
 {id:'glass-spectrum',label:'先量度月光玻璃的訊號響應',rationale:'確認玻璃可用特性，避免直接把相容性當成已驗證成品。',ruleId:'inspect-material',bindings:{material:'moon-glass'}},
 {id:'fog-prototype',label:'用已知相容的月光玻璃組裝霧中訊號燈',rationale:'把材料測試轉化成目標裝置的原型。',ruleId:'assemble-device',bindings:{material:'moon-glass',device:'fog-beacon'}},
 {id:'fog-verification',label:'在工作台驗證訊號燈原型',rationale:'完成實際驗證前，不宣稱裝置已可用。',ruleId:'bench-test',bindings:{device:'fog-beacon'}},
],hypotheses:[
 {label:'分層玻璃是否延長訊號保留時間',claim:'玻璃的疊層可能使訊號保持更久；未知。',test:'比較單層與雙層樣本的訊號衰減曲線，保留相同照明及量測條件。',evidenceIds:['glass-note','beacon-note']},
]};
const run=(v=view,r:unknown=response)=>evaluateGeneratedIdeas(v,JSON.stringify(r));
test('local model request does not disclose unobserved entities or private evidence',()=>{
 const request=buildLocalIdeaRequest(view);
 assert.doesNotMatch(JSON.stringify(request),/hidden-crystal|private-note|私藏/);
 assert.match(request[1].content,/moon-glass/);
 const actorWithoutAbility={...view,actor:{...actor,capabilities:['inspect']}};
 assert.doesNotMatch(buildLocalIdeaRequest(actorWithoutAbility)[1].content,/assemble-device/);
});
test('generated tactical proposals bind reviewed rules and yield multi-step plan',()=>{
 const before=JSON.stringify(view);const r=run();
 assert.equal(r.accepted.length,3);assert.equal(r.rejected.length,0);
 assert.equal(r.strategy.status,'proposed');
 assert.deepEqual(r.strategy.plan?.steps.map(s=>JSON.parse(s.id)[0]),['inspect-material','assemble-device','bench-test']);
 assert.equal(r.strategy.plan?.stock.funds,2);
 assert.equal(r.strategy.plan?.stock.hours,4);
 assert.equal(r.hypotheses.length,1);
 assert.equal(actor.beliefs[fact('verified',['fog-beacon']).key],undefined);
 assert.equal(JSON.stringify(view),before);
});
test('model cannot invent an operator, entity, type, resource gain, direct effect, or reduced duration',()=>{
 const i=response.ideas[0];
 const bad=[
 {...i,id:'invent-rule',ruleId:'instant-create'},
 {...i,id:'secret',bindings:{material:'hidden-crystal'}},
 {...i,id:'wrong-type',bindings:{material:'fog-beacon'}},
 {...i,id:'wrong-slot',bindings:{sample:'moon-glass'}},
 {...i,id:'extra-field',effects:[F('verified',['fog-beacon'])]},
 {...i,id:'free-money',gain:{funds:1000000}},
 {...i,id:'instant',duration:0},
 ];
 const r=run(view,{ideas:bad,hypotheses:[]});
 assert.equal(r.accepted.length,0);assert.equal(r.rejected.length,bad.length);assert.equal(r.strategy.plan,undefined);
});
test('new mechanism remains a hypothesis, cannot enter executable planning and requires local evidence reference',()=>{
 const h=response.hypotheses[0];
 const r=run(view,{ideas:[],hypotheses:[h,{...h,evidenceIds:['private-note']},{...h,evidenceIds:[]},{...h,effects:[F('verified',['fog-beacon'])]}]});
 assert.deepEqual(r.hypotheses,[h]);assert.equal(r.strategy.plan,undefined);
});
test('different ideas with identical semantic binding are deduplicated',()=>{
 const r=run(view,{ideas:[response.ideas[0],{...response.ideas[0],id:'new-description',label:'另一個名稱'}],hypotheses:[]});
 assert.equal(r.accepted.length,1);assert.equal(r.rejected[0].reason,'DUPLICATE_GROUNDING');
});
test('knowledge and resources remain binding even with well-formed proposals',()=>{
 const poor={...view,actor:{...actor,stock:{funds:0,hours:8}}};
 assert.equal(run(poor).strategy.plan,undefined);
 const unknown={...view,actor:{...actor,beliefs:{[fact('owned',['moon-glass']).key]:true}}};
 assert.equal(run(unknown).strategy.plan,undefined);
 const lacksAbility={...view,actor:{...actor,capabilities:['inspect','verify']}};
 assert.equal(run(lacksAbility).rejected[0].reason,'NO_REVIEWED_CAPABILITY');
});
test('invitation grounding derives recipient from typed local entity and never commits acceptance',()=>{
 const r=run(view,{ideas:[{id:'invite',label:'邀請工匠會討論',rationale:'先取得合作意向。',ruleId:'invite-guild',bindings:{recipient:'guild'}}],hypotheses:[]});
 assert.equal(r.accepted[0].primitive.contact,'guild');assert.equal(r.strategy.plan,undefined);
 assert.equal(actor.beliefs[fact('meeting-proposed',['guild']).key],undefined);
});
test('exhaustive null baseline finds same solution; sparse ideas reduce search but incomplete proposals can fail',()=>{
 const r=run();const exhaustive=exhaustiveGroundingBaseline(view);
 assert.equal(exhaustive.truncated,false);assert.equal(exhaustive.examined,12);
 assert.equal(r.strategy.plan?.objectiveScore,exhaustive.strategy.plan?.objectiveScore);
 assert.ok(r.strategy.expanded<exhaustive.strategy.expanded);
 const incomplete=run(view,{ideas:response.ideas.slice(1),hypotheses:[]});
 assert.equal(incomplete.strategy.plan,undefined);
 assert.equal(exhaustiveGroundingBaseline(view,1).truncated,true);
});
test('invalid or oversized responses fail without mutating the view',()=>{
 const before=JSON.stringify(view);
 assert.throws(()=>evaluateGeneratedIdeas(view,'not json'));
 assert.throws(()=>evaluateGeneratedIdeas(view,' '.repeat(24001)));
 assert.throws(()=>run(view,{ideas:[],hypotheses:[],worldUpdate:{}}));
 assert.equal(JSON.stringify(view),before);
});

test('fallback recovers an omitted prerequisite without another model call',()=>{
 const incomplete=JSON.stringify({ideas:response.ideas.slice(1),hypotheses:response.hypotheses});
 const x=selectGroundedStrategy(view,incomplete);assert.equal(x.source,'baseline');assert.equal(x.strategy.plan?.objectiveScore,5);assert.equal(x.generated?.hypotheses.length,1);
 const invalid=selectGroundedStrategy(view,'invalid');assert.equal(invalid.source,'baseline');assert.equal(invalid.strategy.plan?.objectiveScore,5);assert.ok(invalid.error);
 const full=selectGroundedStrategy(view,JSON.stringify(response));assert.equal(full.source,'generated');assert.equal(full.strategy.plan?.objectiveScore,5);
});
test('accidental extra fields are excluded from actor-local model request',()=>{
 const extra={...view,actor:{...view.actor,privateWorldDump:'SECRET_OUTSIDE_VIEW'},entities:view.entities.map(e=>({...e,privateMetadata:'SECRET_OUTSIDE_VIEW'})),rules:view.rules.map(r=>({...r,globalDebug:'SECRET_OUTSIDE_VIEW'}))};
 assert.doesNotMatch(buildLocalIdeaRequest(extra)[1].content,/SECRET_OUTSIDE_VIEW/);
});
