import test from 'node:test';
import assert from 'node:assert/strict';
import {canonMemoryHash,projectCanonMemories,verifyCanonMemoryEdits,normalizeCanonMemoryEdits} from '../worldMemoryCanon.js';
import {makeWorldline,updateWorldlineRegistry,parseWorldlineRegistry,forkWorldlineAt} from '../worldline.js';
import {readCanonPatch,applyCanonPatch,canonHistoryFingerprint} from '../worldCanonPatch.js';
import {buildWorldReadModel} from '../worldOs.js';
import type {WorldSource} from '../worldOs.js';
const h:WorldSource[]=[{id:'a',role:'model',content:{text:'工程準備中'}},{id:'b',role:'model',content:{text:'工程已完成'}}];
const m={id:'m',title:'工程',summary:'工程準備中',kind:'event',unresolved:true,sourceMessageIds:['a']};
const e={id:'m',expected:canonMemoryHash(m),evidenceIds:['b'],summary:'工程已完成',unresolved:false};
test('canon repair preserves old memory and resolves the projected entry',()=>{
 verifyCanonMemoryEdits([e],[m],h);
 const result=projectCanonMemories([m],h,[e]);assert.equal(result[0].unresolved,false);assert.equal(result[0].summary,e.summary);assert.deepEqual(result[0].sourceMessageIds,['a','b']);assert.equal(m.unresolved,true);assert.equal(buildWorldReadModel(h,result).records[0].unresolved,false);
 assert.deepEqual(projectCanonMemories([m],h.slice(0,1),[e]),[m]);assert.deepEqual(projectCanonMemories([{...m,summary:'updated'}],h,[e]),[{...m,summary:'updated'}]);assert.throws(()=>verifyCanonMemoryEdits([e],[m],h.slice(0,1)));
});
test('import requires matching evidence and original memory and persists across registry reload',()=>{
 const world=makeWorldline('w',{title:'fixture',genre:'xianxia',premise:'fixture'});
 const p=readCanonPatch(JSON.stringify({schema:'aigf-world-canon-patch-v1',conversationKey:'w',historyCount:h.length,historyFingerprint:canonHistoryFingerprint(h),summary:'修訂',memoryEdits:[e],edits:{chapter:'新章',location:'城',ability:'初境',questProgress:'完成',facts:['工程完成'],threads:['新事'],npcs:[]}}));
 assert.throws(()=>applyCanonPatch(world,h,p,[]));assert.throws(()=>applyCanonPatch(world,h,p,[{...m,summary:'changed'}]));
 const next=applyCanonPatch(world,h,p,[m]);assert.deepEqual(next.canonMemoryEdits,[e]);assert.deepEqual(parseWorldlineRegistry(updateWorldlineRegistry(null,'w',next)).records.w.world?.canonMemoryEdits,[e]);assert.equal(forkWorldlineAt(next,'new',[]).canonMemoryEdits,undefined);
 assert.deepEqual(normalizeCanonMemoryEdits([{...e,evidenceIds:[]}]),[]);
});
