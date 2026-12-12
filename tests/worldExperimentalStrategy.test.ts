import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {experimentalWorldEnabled,setExperimentalWorldEnabled,compileExperimentalWorld,proposeExperimentalWorld} from '../worldExperimentalStrategy.js';
import {projectWorld,emptyLedger,appendWorldBatches,parseWorldExtraction,canonObservationSelector,type Observation} from '../worldLedger.js';
import type {WorldSource} from '../worldOs.js';
const m=(id:string,text:string,role:WorldSource['role']='model'):WorldSource=>({id,role,content:{text}});
const a=m('a','東城學會決定研究新型材料。');
const b=m('b','南城商盟決定洽談合作。');
const c=m('c','東城學會完成材料研究。');
const d=m('d','南城商盟決定三個月後洽談合作。');
const r=(s:WorldSource,subject:string,key:string,value:string,state:Observation['state']):Observation=>({sourceId:s.id!,quote:s.content.text!,subject,key,value,kind:'goal',state});
const ar=r(a,'東城學會','material-research','研究新型材料','plan');
const br=r(b,'南城商盟','exchange','洽談合作','plan');
const cr=r(c,'東城學會','material-research','材料研究完成','resolved');
const dr=r(d,'南城商盟','exchange','三個月後洽談合作','plan');
const p=(h:WorldSource[],rows:Observation[],archive:string[]=[])=>projectWorld(appendWorldBatches(emptyLedger(),'w',parseWorldExtraction(JSON.stringify({observations:rows}),h),h),'w',h,archive);
test('experimental mode is off by default, per-world, reversible, and not cloud state',()=>{
 const data=new Map<string,string>(),s={getItem:(k:string)=>data.get(k)||null,setItem:(k:string,v:string)=>{data.set(k,v)},removeItem:(k:string)=>{data.delete(k)}};
 assert.equal(experimentalWorldEnabled(s,'w'),false);setExperimentalWorldEnabled(s,'w',true);assert.equal(experimentalWorldEnabled(s,'w'),true);assert.equal(experimentalWorldEnabled(s,'x'),false);
 setExperimentalWorldEnabled(s,'w',false);assert.equal(experimentalWorldEnabled(s,'w'),false);assert.equal(data.size,0);
 const app=readFileSync(new URL('../index.tsx',import.meta.url),'utf8');assert.match(app,/if\(experimentalWorldEnabled\(localStorage,key\)\)/);assert.match(app,/compilePlayerPace\(history,query\),experimental,formatDirector\(director\)/);
 const settings=readFileSync(new URL('../appSettings.ts',import.meta.url),'utf8');assert.doesNotMatch(settings,/wlExperimentalStrategyLocalV1/);
});
test('current source-grounded independent goals yield distinct preparatory plans without writing facts',()=>{
 const h=[a,b,m('u','我想逐步研究','user')],state=p(h,[ar,br]);const before=JSON.stringify(state);
 const result=proposeExperimentalWorld(h,state,'我想逐步研究');assert.equal(result.length,2);
 assert.deepEqual(new Set(result.map(x=>x.family)),new Set(['research','exchange']));
 assert.equal(result.find(x=>x.family==='exchange')?.presentation,'defer-contact');
 assert.match(compileExperimentalWorld(h,state,'繼續'),/not events, commands/);
 assert.equal(JSON.stringify(state),before);
});
test('closed, archived and not-yet-due goals do not generate experimental plans',()=>{
 assert.equal(proposeExperimentalWorld([a,c],p([a,c],[ar,cr]),'繼續').length,0);
 assert.equal(proposeExperimentalWorld([a],p([a],[ar],[canonObservationSelector(ar)]),'繼續').length,0);
 assert.equal(proposeExperimentalWorld([d],p([d],[dr]),'繼續').length,0);
 assert.equal(compileExperimentalWorld([],p([],[]),'繼續'),'');
});
