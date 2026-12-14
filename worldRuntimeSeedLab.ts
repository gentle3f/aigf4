/** R25: model-authored fictional world definitions become executable data,
 * not narrated results. Strict bounded compiler; no provider or persistence. */
import {createLoop, advanceLoop, type Operator, type LoopWorld, type GoalTransition} from './worldKernelLoopLab.js';
import {createWorldRuntime,type WorldRuntime,type Exposure} from './worldRuntimeBridgeLab.js';
import type {PlannerActor,Facts,Literal} from './worldStrategyLab.js';
import {parseInteractions,type Interaction} from './worldRuntimeInterventionLab.js';
import type {PublicLink} from './worldRuntimePublicCauseLab.js';
export type Scene={id:string;title:string};
export type SeedMeta={title:string;premise:string;opening:string;scenes:Scene[];scope:string;actorNames:Record<string,string>;actorMotives?:Record<string,string>;interactions?:Interaction[];links?:PublicLink[];};
export type CompiledSeed={meta:SeedMeta;world:WorldRuntime};
const fail=(at:string):never=>{throw Error('INVALID_WORLD_SEED:'+at)};
const obj=(x:unknown,at:string):Record<string,any>=>{
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.getPrototypeOf(x)!==Object.prototype)fail(at);
 return x as Record<string,any>;
};
const keys=(o:Record<string,any>,allowed:string[],at:string)=>{if(Object.keys(o).some(k=>!allowed.includes(k)))fail(at+':unknown field');};
const id=(x:unknown,at:string):string=>{
 if(typeof x!=='string'||!/^[a-z][a-z0-9-]{0,47}$/.test(x)||['player','constructor','prototype'].includes(x))fail(at);
 return x as string;
};
const str=(x:unknown,max:number,at:string):string=>{
 if(typeof x!=='string'||!x.trim()||x.length>max||/[\u0000-\u001f\u007f]/u.test(x))fail(at);
 return x as string;
};
const int=(x:unknown,min:number,max:number,at:string):number=>{
 if(typeof x!=='number'||!Number.isSafeInteger(x)||x<min||x>max)fail(at);
 return x as number;
};
const arr=(x:unknown,min:number,max:number,at:string):any[]=>{
 if(!Array.isArray(x)||x.length<min||x.length>max)fail(at);
 return x as any[];
};
const unique=(xs:string[],at:string)=>{if(new Set(xs).size!==xs.length)fail(at+':duplicate');};
const bool=(x:unknown,at:string):boolean=>{if(typeof x!=='boolean')fail(at);return x as boolean;};
const has=(o:object,k:string)=>Object.hasOwn(o,k);
export function parseSeed(raw:string,premise:string,worldId:string,allowLinks=false):CompiledSeed{
 if(typeof raw!=='string'||raw.length>50000||typeof premise!=='string'||!premise.trim()||premise.length>6000||typeof worldId!=='string'||!/^r25-[a-z0-9-]{1,80}$/.test(worldId))fail('input');
 // Only strict JSON or one enclosing JSON fence. No extraction from prose.
 const t=raw.trim();const fenced=t.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
 let parsed:unknown;try{parsed=JSON.parse(fenced?fenced[1]:t);}catch{fail('json');}
 const o=obj(parsed,'root');keys(o,['title','opening','scope','scenes','startScene','facts','actors','operators','channels','interactions','transitions','links'],'root');
 const scenes:Scene[]=arr(o.scenes,2,10,'scenes').map((v,i)=>{const s=obj(v,'scene'+i);keys(s,['id','title'],'scene');return {id:id(s.id,'scene.id'),title:str(s.title,60,'scene.title')};});
 unique(scenes.map(s=>s.id),'scenes');
 const start=id(o.startScene,'startScene');if(!scenes.some(s=>s.id===start))fail('startScene');
 const fs=obj(o.facts,'facts');const facts:Record<string,boolean>={};
 if(Object.keys(fs).length<2||Object.keys(fs).length>64)fail('fact count');
 for(const [k,v] of Object.entries(fs)){if(/^(player|protagonist)(-|$)/.test(k))fail('player fact');facts[id(k,'fact key')]=bool(v,'fact '+k);}
 const literal=(v:unknown,at:string):Literal=>{const l=obj(v,at);keys(l,['key','value'],at);const k=id(l.key,at+'.key');if(!has(facts,k))fail(at+':undeclared fact');return {key:k,value:bool(l.value,at+'.value')};};
 const literals=(v:unknown,min:number,max:number,at:string)=>{const ls=arr(v,min,max,at).map(x=>literal(x,at));unique(ls.map(l=>l.key),at);return ls;};
 const actorNames:Record<string,string>={},actorMotives:Record<string,string>={};
 const actors:PlannerActor[]=arr(o.actors,3,8,'actors').map((v,i)=>{
  const a=obj(v,'actor'+i);keys(a,['id','name','effort','beliefs','goals','motivation'],'actor');
  const who=id(a.id,'actor.id');actorNames[who]=str(a.name,60,'actor.name');if(a.motivation!==undefined)actorMotives[who]=str(a.motivation,300,'actor.motivation');
  const beliefs=Object.fromEntries(literals(a.beliefs,0,32,'beliefs').map(l=>[l.key,l.value]));
  const goals=arr(a.goals,1,3,'goals').map(v=>{const g=obj(v,'goal');keys(g,['key','value','priority'],'goal');return {...literal({key:g.key,value:g.value},'goal'),priority:int(g.priority,1,5,'priority')};});
  unique(goals.map(g=>g.key),'goals');
  if(goals.every(g=>has(beliefs,g.key)&&beliefs[g.key]===g.value))fail('actor already satisfied '+who);
  return {id:who,beliefs,goals,stock:{effort:int(a.effort,1,100,'effort')},capabilities:['work'],maxRisk:.8,preferences:[]};
 });
 unique(actors.map(a=>a.id),'actors');unique(Object.values(actorNames),'actor names');
 const exposures:Exposure[]=[];
 const operators:Operator[]=arr(o.operators,4,40,'operators').map(v=>{
  const p=obj(v,'operator');keys(p,['id','actorId','requires','effects','effort','duration','risk','exclusive','topic','scene','visibility','completed','publicFacts'],'operator');
  const oid=id(p.id,'operator.id'),actorId=id(p.actorId,'actorId'),scene=id(p.scene,'scene');
  if(!actors.some(a=>a.id===actorId)||!scenes.some(s=>s.id===scene))fail('operator reference');
  if(!['public','scene','private'].includes(p.visibility))fail('visibility');
  const requires=literals(p.requires,0,8,'requires'),effects=literals(p.effects,1,5,'effects');
  const owner=actors.find(a=>a.id===actorId)!;
  const effort=int(p.effort,1,100,'operator.effort');if(effort>owner.stock.effort)fail('unaffordable operator');
  const publicFacts=p.publicFacts===undefined?undefined:arr(p.publicFacts,0,5,'publicFacts').map(k=>id(k,'published fact'));
  if(publicFacts&&(p.visibility!=='public'||publicFacts.some(k=>!effects.some(e=>e.key===k))))fail('nonpublic or undeclared published effect');
  if(publicFacts)unique(publicFacts,'published facts');
  exposures.push({operatorId:oid,scene,visibility:p.visibility,completed:str(p.completed,200,'completed'),...(publicFacts?{publicFacts}:{})});
  return {id:oid,actorId,capability:'work',method:'work',requires,effects,cost:{effort},gain:{},duration:int(p.duration,1,100,'duration'),risk:int(p.risk,0,80,'risk')/100,...(p.exclusive!==undefined?{exclusive:id(p.exclusive,'exclusive')}:{}),...(p.topic!==undefined?{reportTopic:id(p.topic,'topic')}: {})};
 });
 unique(operators.map(p=>p.id),'operators');
 for(const a of actors){
  if(!operators.some(p=>p.actorId===a.id))fail('actor no operator');
  for(const g of a.goals)if(!operators.some(p=>p.actorId===a.id&&p.effects.some(e=>e.key===g.key&&e.value===g.value)))fail('goal no effect');
 }
 if(!exposures.some(e=>e.visibility!=='private'))fail('no discoverable outcome');
 const channels=arr(o.channels,0,24,'channels').map(v=>{
  const c=obj(v,'channel');keys(c,['from','to','topic','delay'],'channel');
  const from=id(c.from,'from'),to=id(c.to,'to'),topic=id(c.topic,'topic');
  if(from===to||!actors.some(a=>a.id===from)||!actors.some(a=>a.id===to)||!operators.some(p=>p.actorId===from&&p.reportTopic===topic))fail('channel reference');
  return {from,to,topic,delay:int(c.delay,1,100,'delay')};
 });
 unique(channels.map(c=>[c.from,c.to,c.topic].join(':')),'channels');
 const transitions:GoalTransition[]=o.transitions===undefined?[]:arr(o.transitions,0,24,'transitions').map(v=>{
  const t=obj(v,'transition');keys(t,['id','actorId','from','when','evidenceKey','goals'],'transition');
  const actorId=id(t.actorId,'transition.actorId');
  if(!actors.some(a=>a.id===actorId))fail('transition actor');
  const from=literal(t.from,'transition.from'),when=literals(t.when,1,5,'transition.when'),evidenceKey=id(t.evidenceKey,'transition.evidenceKey');
  if(!when.some(l=>l.key===evidenceKey))fail('transition evidence not in when');
  const goals=arr(t.goals,1,3,'transition.goals').map(v=>{
   const g=obj(v,'transition.goal');keys(g,['key','value','priority'],'transition.goal');
   return {...literal({key:g.key,value:g.value},'transition.goal'),priority:int(g.priority,1,5,'priority')};
  });
  unique(goals.map(g=>g.key),'transition goals');
  if(goals.some(g=>g.key===from.key&&g.value===from.value))fail('transition retains source goal');
  for(const g of goals)if(!operators.some(p=>p.actorId===actorId&&p.effects.some(e=>e.key===g.key&&e.value===g.value)))fail('transition goal no effect');
  return {id:id(t.id,'transition.id'),actorId,from,when,evidenceKey,goals};
 });
 unique(transitions.map(t=>t.id),'transitions');
 for(const t of transitions){
  if(!actors.find(a=>a.id===t.actorId)!.goals.some(g=>g.key===t.from.key&&g.value===t.from.value)&&!transitions.some(x=>x.id!==t.id&&x.actorId===t.actorId&&x.goals.some(g=>g.key===t.from.key&&g.value===t.from.value)))fail('transition source goal unknown');
 }
 const links:PublicLink[]=o.links===undefined?[]:arr(o.links,0,6,'links').map(v=>{
  if(!allowLinks)fail('links only allowed in expansion');
  const l=obj(v,'link');keys(l,['alias','eventId','key'],'link');
  const alias=id(l.alias,'link.alias'),eventId=str(l.eventId,200,'link.eventId'),key=str(l.key,80,'link.key');
  if(!has(facts,alias)||operators.some(o=>o.effects.some(e=>e.key===alias)))fail('link must be read-only declared fact');
  return {alias,eventId,key};
 });
 unique(links.map(l=>l.alias),'link aliases');
 unique(links.map(l=>l.key),'link targets');
 const meta={title:str(o.title,100,'title'),premise,opening:str(o.opening,2400,'opening'),scope:str(o.scope,500,'scope'),scenes,actorNames,...(Object.keys(actorMotives).length?{actorMotives}:{})};
 const initial=createLoop(actors,channels,facts,operators);
 const loop:LoopWorld=transitions.length?{...initial,transitions,goalChanges:[]}:initial;
 // Reject inert worlds before any commitment. This runs a disposable clone;
 // its future outcomes never enter the initial state or the narrator.
 const probe=advanceLoop(loop,300,1000);
 const completed=probe.lab.outcomes.filter(x=>x.result==='completed');
 if(new Set(completed.map(x=>x.actorId)).size<2||!completed.some(x=>exposures.some(e=>e.operatorId===x.primitiveId&&e.visibility!=='private')))fail('inert world in 300-tick probe');
 const interactions=parseInteractions(o.interactions,loop,scenes);
 if(interactions.some(i=>i.effects.some(e=>links.some(l=>l.alias===e.key))))fail('link interaction writes old fact');
 return {meta:{...meta,interactions,...(links.length?{links}:{})},world:createWorldRuntime(worldId,'player',start,loop,exposures)};
}
export function seedRequest(premise:string){
 if(typeof premise!=='string'||!premise.trim()||premise.length>6000)fail('premise');
 return [{role:'system',content:`你負責建立虛構互動小說的可執行世界初始狀態，不是寫已發生的劇情。只輸出一個嚴格 JSON object，不要 Markdown 或其他文字。尊重玩家給定身份、能力、財產；不能把玩家加入 NPC 決策引擎或替玩家承諾。3至8個有獨立動機的 NPC/勢力；至少一條不相關的愉快機遇、技藝、生活或探索方向；不要所有人都追逐主角或同一陰謀。可有合理敵對人物，強弱不自動升級。每個 NPC 的 goals 是明確可驗證的布林狀態，operators 是可以嘗試的行為，不是預定成功。已知 facts 初始布林值，所有引用鍵必須先宣告，初始未完成事項為 false；beliefs 只列該 NPC 已知的事，不知道則省略。每個行為消耗 effort（抽象人力，非玩家錢），duration 為正數故事時間，risk 0至80整數。可用互斥資源 exclusive 與消息 topic/channel 產生競爭與反應；至少一個目標有不同合法達成途徑。玩家不必參與。completed 只寫該行為完成時可證實的結果；private 不送給旁白，scene 只於當地，public 需有可信公開渠道。不要在 opening 洩漏私人計劃或未完成事件。scope 是公開世界中由引擎管理的事項類別，不列具體未來結果或秘密。英文小寫 id 與事實鍵用 a-z、0-9、連字符，長度最多48。以下是字段格式（數組內可有多項，不是指定故事）：
{"title":"世界名","opening":"自然的開場，未替玩家行動","scope":"引擎管理事項的公開概述","scenes":[{"id":"town","title":"城中"},{"id":"home","title":"住處"}],"startScene":"home","facts":{"material":true,"exhibit":false},"actors":[{"id":"maker","name":"匠師","effort":8,"beliefs":[{"key":"material","value":true}],"goals":[{"key":"exhibit","value":true,"priority":5}]}],"operators":[{"id":"make-display","actorId":"maker","requires":[{"key":"material","value":true}],"effects":[{"key":"exhibit","value":true}],"effort":2,"duration":3,"risk":5,"scene":"town","visibility":"scene","completed":"匠師展示完成的作品","topic":"display-news"}],"channels":[]}
實際輸出須有3至8 actors、4至40 operators、2至10 scenes、2至64 facts、0至24 channels；channel 格式 {"from":"actor-id","to":"actor-id","topic":"sender-topic","delay":2}。每個 actor 增加 motivation（300字內，人物獨立性格、背景、長期志向及原有能力範圍；不寫將來必定發生的結果），用於日後既有角色自主發展；不需要日後活躍的角色可省略。所有 actors 的 goals 必須有自己可執行的達成行為，且初始未全部滿足。禁止添加額外字段、玩家代理、直接改寫玩家財產或未宣告事實。可以使用 exclusive 字段表示同一資源。public operator 可選 publicFacts 陣列（只列該公告確實公開的 effects key，非所有內部結果），供後續局勢引用。private/scene 不可使用 publicFacts。中文文字不要含換行控制字元。世界應有值得期待的具體人物和事物，而不是抽象任務。可選 interactions 陣列（最多12項），是當地公開可操作、無須額外能力、無須付款或他人同意的環境控制。例如玩家親自打開公開通道或按公開展示裝置的開關。每項字段 {"id":"open-display","scene":"town","action":"打開展示開關","hint":"現場有可自由操作的展示開關","requires":[{"key":"display-open","value":false}],"effects":[{"key":"display-open","value":true}],"witnesses":["maker"],"completed":"展示開關已打開。"}。所有事實必須已宣告、至少改變一個前置條件、只限該玩家有權操作的公開環境，不得保證戰鬥、交易、他人同意或改寫玩家能力財產。witnesses 是當地確實可觀察的 NPC ID，不是全世界。action 是單一直接行動，不含假設、對話、條件。無合理操作就用空陣列。可選 transitions 陣列最多24項，表示同一 NPC 經歷具體事情後改變目標。格式 {"id":"new-ambition","actorId":"maker","from":{"key":"exhibit","value":true},"when":[{"key":"exhibit","value":true}],"evidenceKey":"exhibit","goals":[{"key":"teach","value":true,"priority":5}]}。from 必須是該 NPC 初始或前一階段的目標，goals 是取代目標而非把結果設真，均需有自身可執行 operator，when 只按收到的消息或親身結果，evidenceKey 必須出現在 when，不能靠時間或旁白猜想觸發。每次轉換只發生一次；新的目標需有實際意義，例如成功發明後想教學，失去機會後尋找新方向，避免一味升級敵人。所有事實先宣告。編譯器約束：exclusive 是單一英文 id 字串，不是陣列。每項初始可行操作的全部 requires（包括 false）必須存在於該角色的 beliefs 且與 facts 相同；未知不等於 false。至少兩位 NPC 能在起始狀態獨立完成可行工作。每個 channel 的 topic 必須逐字等於 from 角色某個 operator 的 topic，沒有實際訊息需要就用 channels:[]。interactions 只限玩家能單獨直接控制的環境、必須改變至少一個前置事實；閱讀、詢問、購買、抽獎、比試勝負及他人答允不是環境控制。自己的工作不等於他人必然批准或勝利，目標應符合既有動機；至少一條真正獨立於當前主線的生活或技藝方向。簡單而有意義的可行計劃優先，沒有必要不要加入可選字段。只給 JSON。`},{role:'user',content:premise}];
}
