/** Opt-in, read-only bridge from the existing evidence ledger to the
 * experimental planner. Plans describe preparatory actions, not success.
 * No extra model calls, no durable world changes, no new fictional powers.
 */
import type {WorldSource} from './worldOs.js';
import type {projectWorld} from './worldLedger.js';
import {simulateLivingWorld} from './worldLivingSimulation.js';
import {derivePlayerPace,decidePresentation} from './worldPacingLab.js';
import {exhaustiveGroundingBaseline,fact,type LocalView} from './worldIdeaGroundingLab.js';
export const EXPERIMENTAL_WORLD_KEY='wlExperimentalStrategyLocalV1:';
type Store={getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void;removeItem:(key:string)=>void};
export function experimentalWorldEnabled(store:Pick<Store,'getItem'>,key:string){
 try{return !!key&&store.getItem(EXPERIMENTAL_WORLD_KEY+key)==='1';}catch{return false;}
}
export function setExperimentalWorldEnabled(store:Store,key:string,on:boolean){
 if(!key||key.length>180)throw Error('找不到世界');
 if(on)store.setItem(EXPERIMENTAL_WORLD_KEY+key,'1');else store.removeItem(EXPERIMENTAL_WORLD_KEY+key);
}
type Projection=ReturnType<typeof projectWorld>;
type Family='research'|'exchange'|'logistics';
const families:{kind:Family;match:RegExp;steps:readonly [string,string]}[]=[
 {kind:'research',match:/(?:研究|研習|推導|驗證|實驗|研發|測試|解析|解構|學習|research|study|experiment|verify|analy[sz]e)/iu,steps:['整理已知問題及待驗證條件','擬訂驗證方法與下一步研究問題']},
 {kind:'exchange',match:/(?:合作|交流|談判|商議|洽談|交涉|交易|協商|結盟|trade|negotiat|cooperat|exchange)/iu,steps:['整理自身立場與可接受條件','草擬交流提案，待對方回應']},
 {kind:'logistics',match:/(?:籌備|準備|調查|規劃|考察|製造|建造|工程|運送|出使|巡查|prepare|investigat|construct|manufactur|deliver|survey)/iu,steps:['核對已知前提與未確定資源','擬訂可行步驟及備案']},
];
// Do not infer ability, knowledge of other actors, wealth or consent from a
// goal alone. The only grounded operators here are preparatory deliberation.
export function proposeExperimentalWorld(history:readonly WorldSource[],p:Projection,query:string){
 const sim=simulateLivingWorld(history,p);
 const pace=derivePlayerPace(history,query.trim()?query:undefined);
 const out:{actor:string;goal:string;position:number;steps:string[];family:Family;presentation:string}[]=[];
 const seen=new Set<string>();
 for(const a of sim.agenda){
  if(out.length>=3)break;
  if(seen.has(a.actor)||a.status==='waiting'||a.status==='unclocked')continue;
  const source=history[a.position];
  if(!source?.id||source.id!==a.sourceId||source.role!=='model')continue;
  const o=[...p.open,...p.currentUncertain].find(o=>o.sourceId===a.sourceId&&o.subject===a.actor&&o.key===a.key&&o.value===a.goal);
  if(!o||!source.content.text?.includes(o.quote)||!o.quote.includes(o.subject))continue;
  // Narrow scope to neutral technical, commercial and logistical objectives.
  // Both the extracted goal and the source must identify the same activity.
  const family=families.find(f=>f.match.test(a.goal)&&f.match.test(o.quote));if(!family)continue;
  const topic='objective';
  const known=fact('objective-known',[topic]);
  const view:LocalView={
   actor:{id:'actor',beliefs:{[known.key]:true},stock:{},capabilities:['deliberate'],goals:[{...fact('draft-prepared',[topic]),priority:1}],maxRisk:0,preferences:['preparation']},
   entities:[{id:topic,sort:'objective',label:'已知自身目標',evidenceId:a.sourceId}],
   evidenceIds:[a.sourceId],
   rules:[
    {id:'review',capability:'deliberate',method:'preparation',slots:[{name:'topic',sort:'objective'}],requires:[{predicate:'objective-known',args:['$topic'],value:true}],effects:[{predicate:'requirements-reviewed',args:['$topic'],value:true}],cost:{},gain:{},risk:0,duration:1},
    {id:'draft',capability:'deliberate',method:'preparation',slots:[{name:'topic',sort:'objective'}],requires:[{predicate:'requirements-reviewed',args:['$topic'],value:true}],effects:[{predicate:'draft-prepared',args:['$topic'],value:true}],cost:{},gain:{},risk:0,duration:1},
   ],
  };
  const plan=exhaustiveGroundingBaseline(view,8).strategy.plan;
  if(!plan||plan.steps.length!==2)continue;
  out.push({actor:a.actor,goal:a.goal,position:a.position,steps:[...family.steps],family:family.kind,presentation:decidePresentation(pace,family.kind==='exchange'?'discretionary-contact':'background')});
  seen.add(a.actor);
 }
 return out;
}
export function compileExperimentalWorld(history:readonly WorldSource[],p:Projection,query:string){
 const proposals=proposeExperimentalWorld(history,p,query);
 if(!proposals.length)return '';
 const header='EXPERIMENTAL STRATEGY — optional, read-only candidate plans; not events, commands, acquired abilities, successful outcomes or new canon. Develop original alternatives from each actor’s own confirmed knowledge, interests and capabilities. Keep unknown resources and timing unknown. Do not force player participation, reveal private knowledge, or repeat completed arcs. If no useful development follows, continue the player’s scene normally.';
 return [header,...proposals.map(a=>JSON.stringify({actor:a.actor.slice(0,90),goal:a.goal.slice(0,220),source:a.position+1,preparation:a.steps,presentation:a.presentation}))].join('\n');
}
