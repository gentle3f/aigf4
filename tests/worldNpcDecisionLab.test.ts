import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {derivePlayerPace,classifyPlayerPace,decidePresentation,compilePlayerPace} from '../worldPacingLab.js';
import {deliberateWorld,deliberateActor,receiveDisclosure,type Actor,type Action,type Disclosure} from '../worldNpcDecisionLab.js';
const row=(role:string,text:string)=>({role,content:{text}});
const focus=classifyPlayerPace('我想一步一步研究四力合一，唔好跳過過程');
const natural=classifyPlayerPace('你好');
test('thirty detailed turns may remain in the same work session',()=>{
 const h=[row('user','我想研究四力合一'),...Array.from({length:30},(_,i)=>[row('model','實驗結果 '+i),row('user',i%2?'繼續':'點解會有呢個結果？')]).flat()];
 assert.equal(derivePlayerPace(h).mode,'focus');
 assert.equal(derivePlayerPace(h,'我想逐步驗證下一個假設').mode,'focus');
 assert.equal(derivePlayerPace(h,'研究結束，回到主線').mode,'natural');
});
test('time jumps are intentional and one-shot, not questions or estimates',()=>{
 assert.equal(classifyPlayerPace('閉關三個月').mode,'advance');
 assert.equal(classifyPlayerPace('直接跳過三個月',focus).mode,'advance');
 assert.equal(classifyPlayerPace('假如閉關三個月會怎樣？',focus).mode,'focus');
 assert.equal(classifyPlayerPace('要閉關三個月嗎？').mode,'natural');
 assert.equal(classifyPlayerPace('我想逐步研究三個月').mode,'focus');
 assert.equal(classifyPlayerPace('做完再跳過三個月',focus).mode,'focus');
 assert.equal(classifyPlayerPace('唔好跳過時間').mode,'focus');
 assert.equal(classifyPlayerPace('直接跳過三個月',focus).explicit,true);
 const h=[row('user','直接跳過三個月'),row('model','外界過了三個月。'),row('user','繼續')];
 assert.equal(derivePlayerPace(h).mode,'natural');
});
test('narrator cannot choose player pacing, and branch replay respects retained requests',()=>{
 const h=[row('user','繼續研究'),row('model','直接跳過三個月'),row('user','繼續'),row('model','不要再工作'),row('user','下一步')];
 assert.equal(derivePlayerPace(h).mode,'focus');
 assert.equal(derivePlayerPace(h.slice(1)).mode,'natural');
 assert.equal(classifyPlayerPace('「直接跳過三個月。」他說。').mode,'natural');
 assert.equal(classifyPlayerPace('I want to work on this longer').mode,'focus');
 assert.equal(classifyPlayerPace('skip ahead',focus).mode,'advance');
});
test('background movement is compatible with protected player focus',()=>{
 assert.equal(decidePresentation(focus,'background'),'offstage');
 assert.equal(decidePresentation(focus,'discretionary-contact'),'defer-contact');
 assert.equal(decidePresentation(focus,'immediate-unavoidable',false),'defer-contact');
 assert.equal(decidePresentation(focus,'immediate-unavoidable',true),'in-scene');
 assert.equal(decidePresentation(natural,'discretionary-contact'),'optional-contact');
});
// Synthetic fixtures, NOT claims about the user's actual characters or canon.
const actors:Actor[]=[
 {id:'scholar',goals:[{id:'understanding',priority:5,remaining:1}],beliefs:[],resources:{time:3,funds:1},preferredMethods:['research'],rejectedMethods:['coercion'],riskTolerance:.4,commitments:[]},
 {id:'merchant',goals:[{id:'trade',priority:5,remaining:1}],beliefs:[],resources:{time:2,funds:5},preferredMethods:['trade'],rejectedMethods:[],riskTolerance:.3,commitments:[]},
 {id:'rival',goals:[{id:'security',priority:5,remaining:1}],beliefs:[],resources:{time:4,funds:2},preferredMethods:['investigation'],rejectedMethods:[],riskTolerance:.6,commitments:[]}
];
const event:Disclosure={evidenceId:'public-demonstration',proposition:'new technology demonstrated',value:true,confidence:'firm',recipients:actors.map(a=>a.id)};
const make=(actorId:string,id:string,method:string,goal:string,progress:number,extra:Partial<Action>={}):Action=>({id,actorId,description:id,method,requires:[{proposition:event.proposition,value:true,confidence:'firm'}],costs:{time:1},progress:{[goal]:progress},risk:.1,pressure:'discretionary-contact',...extra});
const actions:Action[]=[
 make('scholar','request-research','research','understanding',.9),
 make('scholar','buy-licensed-sample','trade','understanding',.5,{costs:{funds:1}}),
 make('scholar','coerce-designer','coercion','understanding',1),
 make('merchant','offer-license','trade','trade',.9,{costs:{funds:3}}),
 make('merchant','observe-market','investigation','trade',.3,{pressure:'background'}),
 make('rival','investigate-impact','investigation','security',.8,{pressure:'background'}),
 make('rival','direct-confrontation','confrontation','security',1,{risk:.9,pressure:'immediate-unavoidable'}),
];
test('same disclosed event yields distinct decisions from independent goals and methods',()=>{
 const informed=actors.map(a=>receiveDisclosure(a,event));
 const before=JSON.stringify({informed,actions});
 const choices=deliberateWorld(informed,actions,focus);
 assert.deepEqual(choices.map(c=>c.status==='proposed'?c.selected.id:c.status),['request-research','offer-license','investigate-impact']);
 assert.deepEqual(choices.map(c=>c.status==='proposed'?c.presentation:c.status),['defer-contact','defer-contact','offstage']);
 assert.equal(JSON.stringify({informed,actions}),before);
 assert.equal(choices[0].evaluations.find(x=>x.action.id==='coerce-designer')?.eligible,false);
 assert.equal(choices[2].evaluations.find(x=>x.action.id==='direct-confrontation')?.eligible,false);
});
test('private disclosure does not make the world omniscient',()=>{
 const privateEvent={...event,recipients:['scholar']};
 const informed=actors.map(a=>receiveDisclosure(a,privateEvent));
 assert.deepEqual(deliberateWorld(informed,actions,focus).map(c=>c.status),['proposed','wait','wait']);
 assert.equal(informed[1],actors[1]);assert.equal(informed[2],actors[2]);
});
test('resources, mistaken beliefs, completed goals and new evidence change decisions',()=>{
 const rich=receiveDisclosure(actors[1],event);
 const poor={...rich,resources:{...rich.resources,funds:0}};
 const p=deliberateActor(poor,actions,focus);assert.equal(p.status,'proposed');if(p.status==='proposed')assert.equal(p.selected.id,'observe-market');
 const misinformed=receiveDisclosure(rich,{...event,evidenceId:'rumour',value:false});
 assert.equal(deliberateActor(misinformed,actions,focus).status,'wait');
 const corrected=receiveDisclosure(misinformed,{...event,evidenceId:'verified-demonstration'});
 assert.equal(deliberateActor(corrected,actions,natural).status,'proposed');
 const complete={...corrected,goals:[{id:'trade',priority:5,remaining:0}]};
 assert.equal(deliberateActor(complete,actions,focus).status,'wait');
 const unsure=receiveDisclosure(actors[1],{...event,confidence:'tentative'});
 assert.equal(deliberateActor(unsure,actions,focus).status,'wait');
});
test('invalid resources, missing commitments and actions without benefit cannot win',()=>{
 const s=receiveDisclosure(actors[0],event);
 const bad=[make('scholar','fake-resource','research','understanding',1,{costs:{unknown:1}}),make('scholar','negative-cost','research','understanding',1,{costs:{funds:-1}}),make('scholar','not-promised','research','understanding',1,{commitmentId:'unknown'}),make('scholar','irrelevant','research','other',1)];
 assert.equal(deliberateActor(s,bad,focus).status,'wait');
});
test('decision changes if objectives change, not because a faction is named rival',()=>{
 const original=receiveDisclosure(actors[2],event);
 const c=make('rival','open-negotiation','trade','cooperation',1,{pressure:'discretionary-contact'});
 const peaceful={...original,goals:[{id:'cooperation',priority:5,remaining:1}]};
 const p=deliberateActor(peaceful,[...actions,c],focus);
 assert.equal(p.status,'proposed');if(p.status==='proposed')assert.equal(p.selected.id,'open-negotiation');
});

test('runtime guidance maintains focus without inventing a time freeze or overriding player choices',()=>{
 const h=[row('user','我想一步一步研究四力合一'),row('model','先驗證第一項'),row('user','繼續')];
 const p=compilePlayerPace(h,'繼續');assert.match(p,/Preserve their chosen focus/);assert.match(p,/Existing unavoidable consequences still apply/);assert.match(p,/not per chat turn/);
 assert.match(compilePlayerPace(h,'直接跳過三個月'),/exact scope only/);
 assert.equal(compilePlayerPace(h,'研究結束，回到主線'),'');
 assert.equal(compilePlayerPace([row('user','直接跳過三個月'),row('model','三個月後')]),'');
 const app=readFileSync(new URL('../index.tsx',import.meta.url),'utf8');
 assert.match(app,/compilePlayerPace\(memoryManager\.peekChatHistory\(key\),query\),formatDirector\(director\)/);
});
