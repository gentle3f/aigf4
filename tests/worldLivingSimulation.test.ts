import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateLivingWorld,compileLivingWorld} from '../worldLivingSimulation.js';
import {emptyLedger,appendWorldBatches,parseWorldExtraction,projectWorld,compileWorldLedger,canonObservationSelector, type Observation} from '../worldLedger.js';
import type {WorldSource} from '../worldOs.js';
const m=(id:string,text:string,role:WorldSource['role']='model'):WorldSource=>({id,role,content:{text}});
const a=m('a','東城商盟決定三個月後派出使團。');
const b=m('b','現世過了兩個月。');
const c=m('c','現世又過了一個月。');
const d=m('d','東城商盟使團已經抵達，出使任務結束。');
const plan:Observation={sourceId:'a',quote:a.content.text!,kind:'faction',subject:'東城商盟',key:'envoy',value:'派出使團',state:'plan'};
const done:Observation={...plan,sourceId:'d',quote:d.content.text!,value:'出使任務結束',state:'resolved'};
function ledger(h:WorldSource[],rows:Observation[]){
 return appendWorldBatches(emptyLedger(),'w',parseWorldExtraction(JSON.stringify({observations:rows}),h),h);
}
function simulate(h:WorldSource[],rows:Observation[],archive:string[]=[]){
 return simulateLivingWorld(h,projectWorld(ledger(h,rows),'w',h,archive));
}
test('independent agenda changes with verified world time, not turns or wall time',()=>{
 const first=simulate([a],[plan]);assert.equal(first.agenda[0].status,'unclocked');
 const waiting=simulate([a,b],[plan]);assert.equal(waiting.total.month,2);assert.equal(waiting.agenda[0].status,'waiting');assert.equal(waiting.agenda[0].remaining,1);
 const due=simulate([a,b,c],[plan]);assert.equal(due.total.month,3);assert.equal(due.agenda[0].status,'due');
 assert.match(compileLivingWorld(due),/DUE TO ACT.*東城商盟/);
 assert.match(compileWorldLedger(ledger([a,b,c],[plan]),'w',[a,b,c],'繼續'),/DUE TO ACT.*東城商盟/);
 assert.equal(simulate([a,b,c,d],[plan,done]).agenda.length,0);
 assert.deepEqual(simulate([a,b,c],[plan]),due);
});
test('unrelated turns, countdowns, inner time, player proposals, speech and duplicate IDs never advance clock',()=>{
 const h=[a,m('u','我希望現世過了三個月。','user'),m('inner','時光屋內過了三個月。'),m('speech','「現世過了三個月。」'),m('count','現世還有三個月就會開會。'),m('q','假如現世過了三個月，就出發。'),b,b];
 const q=simulate(h,[plan]);
 assert.equal(q.total.month,2);assert.equal(q.ticks.length,1);assert.equal(q.agenda[0].remaining,1);
});
test('mixed calendars do not invent conversion; later branch recall removes time and plans',()=>{
 const h=[a,b,m('z','現世過了十日。')];const q=simulate(h,[plan]);assert.equal(q.agenda[0].status,'unclocked');
 assert.equal(q.total.day,10);assert.equal(simulate([a,b],[plan]).agenda[0].status,'waiting');
 assert.equal(simulate([a,b,c],[plan],[canonObservationSelector(plan)]).agenda.length,0);
 const l=ledger([a,b,c],[plan]);assert.equal(simulateLivingWorld([b,c],projectWorld(l,'w',[b,c])).agenda.length,0);
});
test('explicit clock extracted mid-scene is evidence linked and not counted twice',()=>{
 const s=m('s','城門開啟。現世又過了十日。');const t:Observation={sourceId:s.id!,quote:'現世又過了十日',subject:'世界時間',kind:'event',key:'elapsed-world-time',value:'10日',state:'established'};
 const q=simulate([s],[t]);assert.equal(q.total.day,10);
 assert.equal(simulate([s],[t],[canonObservationSelector(t)]).ticks.length,0);
 const v=m('v','現世又過了十日。');const o={...t,sourceId:'v'};
 assert.equal(simulate([v],[o]).total.day,10);
 const f=m('f','如果現世又過了十日，才會出發。');assert.equal(simulate([f],[{...t,sourceId:'f'}]).ticks.length,0);
 const l=ledger([s],[t]);const changed=m('s','城門開啟。現世過了三日。');assert.equal(simulateLivingWorld([changed],projectWorld(l,'w',[changed])).ticks.length,0);
});
test('no ledger state writes, bounded packet and distinct actors',()=>{
 const h=[a,b,c];const l=ledger(h,[plan]);const before=JSON.stringify(l);
 const p=projectWorld(l,'w',h),beforeP=JSON.stringify(p);const s=simulateLivingWorld(h,p);
 assert.equal(JSON.stringify(l),before);assert.equal(JSON.stringify(p),beforeP);
 assert.ok(compileLivingWorld(s,900).length<=900);assert.equal(compileLivingWorld(s,20),'');
});

test('scene headings are local anchors, never global day jumps',()=>{
 const h=[a,m('x','**【九重谷・休養期第三日・晨・《修行》】**'),m('y','**【九重谷・休養期第五日・夜】**')];
 const sim=simulate(h,[plan]);assert.equal(sim.scene?.day,5);assert.equal(sim.scene?.phase,'休養期');assert.equal(sim.total.day,0);assert.equal(sim.agenda[0].status,'unclocked');
 const newer=[...h,m('z','**【雲澗城・晨光・《開工》】**')];assert.equal(simulate(newer,[plan]).scene?.label,'晨光');
 assert.match(compileLivingWorld(sim),/Latest scene-local clock/);
});
test('stale undated plans and passive faction membership do not dominate an active agenda',()=>{
 const passive=m('p','東城商盟有五位長老。');
 const row={...plan,sourceId:'p',quote:passive.content.text!,state:'established' as const,key:'membership',value:'五位長老'};
 const filler=Array.from({length:161},(_,i)=>m('f'+i,'一個普通回合。'));
 const h=[a,passive,...filler];assert.equal(simulate(h,[plan,row]).agenda.length,0);
 const recent=m('r','東城商盟決定尋找合作伙伴。');const goal={...plan,sourceId:'r',quote:recent.content.text!,key:'cooperation',value:'尋找合作伙伴'};
 assert.equal(simulate([...h,recent],[plan,row,goal]).agenda[0].key,'cooperation');
});
