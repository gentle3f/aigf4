/** One authored world seed; actual action ordering and outcomes are
 * determined by the previously implemented goal planner and executor. */
import {createLoop,type Operator} from './worldKernelLoopLab.js';
import {createWorldRuntime,type Exposure} from './worldRuntimeBridgeLab.js';
import type {PlannerActor,Facts} from './worldStrategyLab.js';
const L=(key:string,value=true)=>({key,value});
const actor=(id:string,goal:string,beliefs:Facts,work:number):PlannerActor=>({id,beliefs,stock:{work},capabilities:['work'],goals:[{key:goal,value:true,priority:5}],maxRisk:.5,preferences:[]});
const op=(id:string,actorId:string,requires:ReturnType<typeof L>[],effects:ReturnType<typeof L>[],duration:number,cost:number,risk:number,extra:Partial<Operator>={}):Operator=>({id,actorId,capability:'work',method:'work',requires,effects,cost:{work:cost},gain:{},duration,risk,...extra});
export const scenes=[{id:'harbor',title:'港務廣場'},{id:'workshop',title:'私人煉器室'},{id:'market',title:'雲燈市集'},{id:'school',title:'匠師書院'}] as const;
export function createHarborWorld(guildBudget=8){
 const facts={ 'lease-open':true,'private-supplier':true,'craft-material':true };
 const actors=[
  actor('a-guild','guild-supply',{'lease-open':true,'private-supplier':true},guildBudget),
  actor('b-coop','coop-supply',{'lease-open':true},5),
  actor('c-artisan','lantern-display',{'craft-material':true},4),
  actor('d-school','school-showcase',{},3)
 ];
 const ops:Operator[]=[
  op('guild-lease','a-guild',[L('lease-open')],[L('lease-open',false),L('guild-supply')],2,6,.01,{exclusive:'warehouse-lease',reportTopic:'lease-result'}),
  op('guild-private','a-guild',[L('private-supplier')],[L('guild-supply')],4,3,.12),
  op('coop-lease','b-coop',[L('lease-open')],[L('lease-open',false),L('coop-supply')],3,4,.01,{exclusive:'warehouse-lease',reportTopic:'lease-result'}),
  op('coop-alternative','b-coop',[L('lease-open',false)],[L('coop-supply')],3,2,.05),
  op('artisan-prototype','c-artisan',[L('craft-material')],[L('lantern-made')],2,1,.01),
  op('artisan-display','c-artisan',[L('lantern-made')],[L('lantern-display')],1,1,.01,{reportTopic:'exhibition-news'}),
  op('school-showcase','d-school',[L('lantern-display')],[L('school-showcase')],2,1,.01)
 ];
 const exposures:Exposure[]=[
  {operatorId:'guild-lease',scene:'harbor',visibility:'public',completed:'港務處公布：玄潮商會取得北倉租約；原來的公開租賃名額已用完。'},
  {operatorId:'guild-private',scene:'harbor',visibility:'private',completed:'玄潮商會與私人供應商簽成供貨協議。'},
  {operatorId:'coop-lease',scene:'harbor',visibility:'public',completed:'港務處公布：白帆合作社取得北倉租約；原來的公開租賃名額已用完。'},
  {operatorId:'coop-alternative',scene:'harbor',visibility:'public',completed:'白帆合作社掛出新公告：已組成沿岸聯合供應網，不再等候北倉租約。'},
  {operatorId:'artisan-prototype',scene:'market',visibility:'private',completed:'匠師蘇月已完成第一盞能隨風轉動的雲燈。'},
  {operatorId:'artisan-display',scene:'market',visibility:'scene',completed:'雲燈市集出現蘇月的風旋雲燈：燈翼隨微風轉動，不需要靈力驅動；攤位已開放觀看。'},
  {operatorId:'school-showcase',scene:'school',visibility:'scene',completed:'匠師書院已安排蘇月雲燈工藝的公開展示，公告在書院門外；參觀並非任務。'}
 ];
 const channels=[{from:'a-guild',to:'b-coop',topic:'lease-result',delay:1},{from:'c-artisan',to:'d-school',topic:'exhibition-news',delay:2}];
 return createWorldRuntime('r23-harbor','player','workshop',createLoop(actors,channels,facts,ops),exposures);
}
export const actorNames:Record<string,string>={'a-guild':'玄潮商會','b-coop':'白帆合作社','c-artisan':'匠師蘇月','d-school':'匠師書院'};
