import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyLedger,parseWorldExtraction,appendWorldBatches,projectWorld,compileWorldLedger,canonObservationSelector,type Observation} from '../worldLedger.js';
import {playerCorrections,correctionContext} from '../worldContinuity.js';
import {makeWorldline,forkWorldlineAt,parseWorldlineRegistry,updateWorldlineRegistry} from '../worldline.js';
import {readCanonPatch,applyCanonPatch,canonHistoryFingerprint} from '../worldCanonPatch.js';
import type {WorldSource} from '../worldOs.js';
const msg=(id:string,text:string,role:'user'|'model'='model'):WorldSource=>({id,role,content:{text}});
const a=msg('a','大潮倒計時三日。'),b=msg('b','大潮已完成。'),c=msg('c','大潮即將來臨。'),d=msg('d','前兩天才大潮了，蘅兒合體了，眼睛也認主了','user');
const o=(s:WorldSource,value:string,state:Observation['state']='established'):Observation=>({sourceId:s.id!,quote:s.content.text!,kind:'thread',subject:'大潮',key:'cycle',value,state});
const h=[a,b,c,d];
const ledger=appendWorldBatches(emptyLedger(),'w',parseWorldExtraction(JSON.stringify({observations:[o(a,'倒計時','plan'),o(b,'已完成','resolved'),o(c,'即將來臨')]}),h),h);
test('closed arcs resist unsupported restart, stale plans do not re-enter current context',()=>{
 const p=projectWorld(ledger,'w',h);
 assert.equal(p.closed[0].value,'已完成');assert.equal(p.open.length,0);
 assert.equal(p.currentUncertain.length,0);assert.equal(p.uncertain.length,1);
 assert.equal(p.conflicts[0].value,'即將來臨');
 const prompt=compileWorldLedger(ledger,'w',h,'繼續');assert.match(prompt,/CLOSED.*已完成/);assert.doesNotMatch(prompt,/CURRENT.*即將來臨/);
});
test('raw player correction survives empty extraction, deletion and branch prefix are respected',()=>{
 assert.equal(playerCorrections(h).length,1);
 assert.match(compileWorldLedger(emptyLedger(),'w',h,'繼續'),/前兩天才大潮了/);
 assert.equal(correctionContext(h.slice(0,3),'繼續'),'');
 assert.equal(correctionContext([msg('new','我想找一位老師。','user')],'繼續'),'');
});
test('archive keeps source history but excludes exact retired keys from current and generated recall',()=>{
 const raw=appendWorldBatches(emptyLedger(),'w',parseWorldExtraction(JSON.stringify({observations:[o(a,'倒計時'),o(c,'即將來臨')]}),h),h);
 const excluded=[canonObservationSelector(o(a,'倒計時')),canonObservationSelector(o(c,'即將來臨'))];
 const p=projectWorld(raw,'w',h,excluded);assert.equal(p.archived.length,2);assert.equal(p.timeline.length,2);assert.equal(p.current.length,0);
 assert.doesNotMatch(compileWorldLedger(raw,'w',h,'繼續',10000,excluded),/CURRENT.*即將來臨/);
});
test('canon patch only changes allowed fields on exact history, retains original premise and chronology, stays branch scoped',()=>{
 const world=makeWorldline('w',{title:'世界',genre:'xianxia',premise:'原本世界',mainQuest:'原本主線'});
 const patch=readCanonPatch(JSON.stringify({schema:'aigf-world-canon-patch-v1',conversationKey:'w',historyCount:h.length,historyFingerprint:canonHistoryFingerprint(h),summary:'校訂',archiveObservations:[canonObservationSelector(o(c,'即將來臨'))],edits:{chapter:'新章',location:'城內',ability:'初境',questProgress:'舊篇完結',facts:['大潮完成'],threads:['新機會'],npcs:[]}}));
 const fixed=applyCanonPatch(world,h,patch);assert.equal(fixed.chapter,'新章');assert.equal(fixed.mainQuest,world.mainQuest);assert.equal(fixed.premise,world.premise);assert.deepEqual(fixed.chronicle,world.chronicle);
 assert.throws(()=>applyCanonPatch(world,[...h,msg('extra','新事件')],patch),/不符/);
 assert.throws(()=>applyCanonPatch(world,[a,b,c,msg('d','已改內容','user')],patch),/不符/);
 assert.throws(()=>applyCanonPatch({...world,conversationKey:'fork'},h,patch),/不符/);
 assert.equal(parseWorldlineRegistry(updateWorldlineRegistry(null,'w',fixed)).records.w.world?.canonArchived?.length,1);
 assert.equal(forkWorldlineAt(fixed,'branch',[]).canonArchived,undefined);
});
