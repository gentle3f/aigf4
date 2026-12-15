/** R25 evolving, genre-neutral world. A proposed new situation is compiled
 * and added at the current fictional time; never edits existing history. */
import {type CompiledSeed,type SeedMeta,seedRequest,parseSeed} from './worldRuntimeSeedLab.js';
import {type WorldRuntime,prepareWorldTurn,commitWorldTurn,visibleEvents} from './worldRuntimeBridgeLab.js';
import {observeLoop,type LoopWorld} from './worldKernelLoopLab.js';
import {publicCauses,validatePublicLinks} from './worldRuntimePublicCauseLab.js';
import {type PlannerActor,type Literal} from './worldStrategyLab.js';
import {DEFAULT_FIXED,MODEL,type Message} from './worldRuntimePlayableLab.js';
import {applyInteraction,localInteractions,type Intervention} from './worldRuntimeInterventionLab.js';
import {needsResolution,resolutionMessages,parseResolution,type Resolution,type ActionContext} from './worldRuntimeActionResolutionLab.js';
import {reflectionTarget,reflectionMessages,applyReflection,type Reflection} from './worldRuntimeReflectionLab.js';
import {memoryBatch,memoryMessages,ingestMemory,memoryPacket,type Memory} from './worldRuntimeMemoryLab.js';
import {restScopePrompt} from './worldRuntimeRestR43.js';
export type Snapshot={world:WorldRuntime;meta:SeedMeta;renewals:number;memory?:Memory;reflections?:Reflection[];interventions?:Intervention[];causalLinks?:{alias:string;key:string;eventId:string;value:boolean;at:number}[]};
type Cost={usd:number;diem:number};
type Input={id:string;player:string;elapsed:number;scene:string;fixed:string};
type Turn={input:Input;prose:string;before:Snapshot;resolution?:Resolution};
type SeedPending={kind:'seed';id:string;premise:string;status:'creating'|'ready'|'uncertain';candidate?:Snapshot;reason?:string};
type TurnPending={kind:'turn';input:Input;status:'interpreting'|'reflecting'|'expanding'|'memorizing'|'narrating'|'ready'|'uncertain';baseRevision:number;candidate?:Snapshot;prose?:string;reason?:string;expansionIssue?:string;resolution?:Resolution};
export type Game25={schema:25;localLife?:true;current:Snapshot|null;turns:Turn[];fixed:string;pending:SeedPending|TurnPending|null;spentUSD:number;spentDiem:number;unknownCharges:number;requests:number};
export const newDynamicGame=():Game25=>({schema:25,current:null,turns:[],fixed:DEFAULT_FIXED,pending:null,spentUSD:0,spentDiem:0,unknownCharges:0,requests:0});
const active=(s:Snapshot)=>s.world.loop.lab.running.length+s.world.loop.kernel.queue.length+s.world.loop.wake.length;
const safeId=(s:string)=>typeof s==='string'&&/^[a-z0-9-]{1,80}$/.test(s);
const current=(g:Game25)=>{if(!g.current)throw Error('NO_WORLD');return g.current;};
const charge=(g:Game25,c:Cost)=>{if(!c||![c.usd,c.diem].every(n=>Number.isFinite(n)&&n>=0))throw Error('INVALID_COST');return {...g,spentUSD:g.spentUSD+c.usd,spentDiem:g.spentDiem+c.diem};};
export function startSeed(g:Game25,id:string,premise:string):Game25{
 if(g.current||g.pending||!safeId(id)||typeof premise!=='string'||!premise.trim()||premise.length>6000)throw Error('INVALID_CREATION');
 return {...g,pending:{kind:'seed',id,premise,status:'creating'},requests:g.requests+1};
}
export function finishSeed(g:Game25,raw:string,cost:Cost):Game25{
 const p=g.pending;if(p?.kind!=='seed'||p.status!=='creating')throw Error('NO_CREATION');
 const paid=charge(g,cost);
 try{
  const seed=parseSeed(raw,p.premise,'r25-'+p.id);
  return {...paid,pending:{...p,status:'ready',candidate:{...seed,renewals:0}}};
 }catch(e){return {...paid,pending:{...p,status:'uncertain',reason:e instanceof Error?e.message:'INVALID_SEED'}};}
}
export function canRenew(s:Snapshot){
 return s.renewals<6&&s.world.loop.lab.tick>0&&active(s)===0&&s.world.loop.lab.actors.length<=40&&s.world.loop.operators.length<=180;
}
/** Merge a disjoint future situation, not a replacement world. Every new
 * fact/operator/actor/topic is namespaced. Old world, including private
 * knowledge, resource totals, receipts and clock, remains unchanged. */
export function addSituation(s:Snapshot,seed:CompiledSeed):Snapshot{
 if(!canRenew(s))throw Error('WORLD_NOT_QUIET_OR_LIMIT');
 const old=s.world.loop,fresh=seed.world.loop;
 const prefix='e'+(s.renewals+1)+'-';
 const ns=(x:string)=>prefix+x;
 const links=validatePublicLinks(s.world,seed);
 const factKey=(x:string)=>links.find(l=>l.alias===x)?.key??ns(x);
 const actorNames={...s.meta.actorNames};
 const actorMotives={...(s.meta.actorMotives??{}),...Object.fromEntries(Object.entries(seed.meta.actorMotives??{}).map(([k,v])=>[ns(k),v]))};
 const knownNames=new Set(Object.values(actorNames));
 for(const [k,v] of Object.entries(seed.meta.actorNames)){
  if(knownNames.has(v))throw Error('DUPLICATE_ACTOR_NAME');
  actorNames[ns(k)]=v;knownNames.add(v);
 }
 const scenes=[...s.meta.scenes];
 for(const scene of seed.meta.scenes){
  const existing=scenes.find(x=>x.id===scene.id);
  if(existing){if(existing.title!==scene.title)throw Error('SCENE_RENAME');}
  else{if(scenes.some(x=>x.title===scene.title))throw Error('DUPLICATE_SCENE_NAME');scenes.push(scene);}
 }
 if(scenes.length>20||old.lab.actors.length+fresh.lab.actors.length>48||old.operators.length+fresh.operators.length>220)throw Error('WORLD_SIZE_LIMIT');
 const facts=Object.fromEntries(Object.entries(fresh.lab.facts).filter(([k])=>!links.some(l=>l.alias===k)).map(([k,v])=>[ns(k),v]));
 const literal=<T extends Literal>(l:T):T=>({...l,key:factKey(l.key)});
 const profile=(a:PlannerActor):PlannerActor=>({...a,id:ns(a.id),beliefs:Object.fromEntries(Object.entries(a.beliefs).map(([k,v])=>[factKey(k),v])),goals:a.goals.map(literal)});
 const operators=fresh.operators.map(o=>({...o,id:ns(o.id),actorId:ns(o.actorId),requires:o.requires.map(literal),effects:o.effects.map(literal),...(o.reportTopic?{reportTopic:ns(o.reportTopic)}:{}),...(o.exclusive?{exclusive:ns(o.exclusive)}:{})}));
 const actors=fresh.lab.actors.map(profile);
 if(actors.some(a=>old.lab.actors.some(x=>x.id===a.id))||Object.keys(facts).some(k=>Object.hasOwn(old.lab.facts,k))||operators.some(o=>old.operators.some(p=>p.id===o.id)))throw Error('NAMESPACE_COLLISION');
 let loop:LoopWorld={...old,
  kernel:{...old.kernel,actors:[...old.kernel.actors,...actors.map(a=>({profile:a,inbox:[],decisionCount:0}))],channels:[...old.kernel.channels,...fresh.kernel.channels.map(c=>({...c,from:ns(c.from),to:ns(c.to),topic:ns(c.topic)}))]},
  lab:{...old.lab,facts:{...old.lab.facts,...facts},actors:[...old.lab.actors,...actors]},
  operators:[...old.operators,...operators],wake:[...old.wake,...actors.map(a=>a.id)].sort(),
  ...((old.transitions?.length||fresh.transitions?.length)?{transitions:[...(old.transitions??[]),...(fresh.transitions??[]).map(t=>({...t,id:ns(t.id),actorId:ns(t.actorId),from:literal(t.from),when:t.when.map(literal),evidenceKey:factKey(t.evidenceKey),goals:t.goals.map(literal)}))],goalChanges:old.goalChanges??[]}: {})
 };
 // New actors with explicitly declared knowledge of a published cause
 // receive source-linked observations at the current time, not old time.
 for(const a of actors)for(const [i,l] of links.entries()){
  if(!Object.hasOwn(a.beliefs,l.key)||a.beliefs[l.key]!==l.value)continue;
  loop=observeLoop(loop,{id:'public-cause:'+s.renewals+':'+a.id+':'+i,origin:a.id,topic:'public-cause:'+a.id,key:l.key,value:l.value,revision:1,evidenceId:l.eventId,confidence:'firm'},[a.id]);
 }
 const world:WorldRuntime={...s.world,loop,exposures:[...s.world.exposures,...seed.world.exposures.map(e=>({...e,operatorId:ns(e.operatorId),...(e.publicFacts?{publicFacts:e.publicFacts.map(factKey)}:{})}))]};
 // Do not insert seed.opening as an event, or new scope as accomplished fact.
 const interactions=[...(s.meta.interactions??[]),...(seed.meta.interactions??[]).map(x=>({...x,id:ns(x.id),requires:x.requires.map(literal),effects:x.effects.map(literal),witnesses:x.witnesses.map(ns)}))];
 if(new Set(interactions.map(x=>JSON.stringify([x.scene,x.action.replace(/^我\s*/u,'').trim()]))).size!==interactions.length)throw Error('AMBIGUOUS_RENEWAL_INTERACTION');
 return {...s,world,causalLinks:[...(s.causalLinks??[]),...links.map(l=>({...l,alias:ns(l.alias),at:old.lab.tick}))],meta:{...s.meta,scenes,actorNames,...(Object.keys(actorMotives).length?{actorMotives}:{}),interactions,scope:[s.meta.scope,seed.meta.scope].join('；')},renewals:s.renewals+1};
}
export function resolveAction(s:Snapshot,player:string,elapsed?:number,scene?:string){
 // Infer only an explicit first-clause instruction. No invented elapsed time
 // from dialogue, conditional plans, negation, or chat-turn count.
 const first=player.trim().split(/[，。！？；,!?;\n]/u)[0].trim();
 const direct=first.replace(/^我(?:想|要|會)?\s*/u,'').replace(/^而家\s*/u,'');
 const number=(v:string)=>{
  if(/^\d+$/.test(v))return Number(v);
  const digits:Record<string,number>={'一':1,'二':2,'兩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
  if(v==='十')return 10;
  if(v.includes('十')){const [l,r]=v.split('十');return (l?digits[l]:1)*10+(r?digits[r]:0);}
  return digits[v];
 };
 let dt=elapsed??0;
 if(elapsed===undefined){
  const m=direct.match(/^(?:時間推進|直接過|研究|工作|休息|修煉|等候|等待)\s*([0-9]{1,3}|[一二兩三四五六七八九十]{1,3})\s*(?:個)?(小時|鐘|天|日)(?:先|再)?$/u);
  if(m)dt=number(m[1])*(['天','日'].includes(m[2])?24:1);
 }
 let where=scene??s.world.scene;
 if(scene===undefined){
  const hits=s.meta.scenes.filter(x=>['去','前往','到','返回','返'].some(v=>direct===v+x.title));
  if(hits.length===1)where=hits[0].id;
 }
 if(!Number.isSafeInteger(dt)||dt<0||dt>1000||!s.meta.scenes.some(x=>x.id===where))throw Error('INVALID_TIME_OR_SCENE');
 return {elapsed:dt,scene:where};
}
export function startTurn(g:Game25,id:string,player:string,fixed:string,elapsed?:number,scene?:string):Game25{
 const s=current(g);
 if(g.pending||g.turns.length>=120||!safeId(id)||typeof player!=='string'||!player.trim()||player.length>6000||typeof fixed!=='string'||fixed.length>16000)throw Error('INVALID_TURN');
 const action=resolveAction(s,player,elapsed,scene);
 prepareWorldTurn(s.world,{turnId:id,...action});
 const interpreting=needsResolution({player,scene:action.scene,items:s.meta.interactions??[],history:s.interventions??[]});
 const reflecting=action.elapsed>0&&!!reflectionTarget(s,g.localLife===true);
 const expanding=action.elapsed>0&&canRenew(s);
 return {...g,fixed,pending:{kind:'turn',input:{id,player,fixed,...action},baseRevision:s.world.revision,status:interpreting?'interpreting':reflecting?'reflecting':expanding?'expanding':'narrating'},requests:g.requests+1};
}
function actionContext(g:Game25):ActionContext{
 const p=g.pending,s=current(g);
 if(p?.kind!=='turn')throw Error('NO_TURN');
 return {player:p.input.player,scene:p.input.scene,items:s.meta.interactions??[],history:s.interventions??[]};
}
export function interpretationMessages(g:Game25):Message[]{
 if(g.pending?.status!=='interpreting')throw Error('NO_INTERPRETATION');
 return resolutionMessages(actionContext(g));
}
export function finishInterpretation(g:Game25,raw:string,cost:Cost):Game25{
 const p=g.pending,s=current(g);
 if(p?.kind!=='turn'||p.status!=='interpreting'||p.baseRevision!==s.world.revision)throw Error('NO_INTERPRETATION');
 const resolution=parseResolution(raw,actionContext(g));
 const paid=charge(g,cost);
 return {...paid,pending:{...p,resolution,status:p.input.elapsed>0&&reflectionTarget(s,g.localLife===true)?'reflecting':p.input.elapsed>0&&canRenew(s)?'expanding':'narrating'},requests:paid.requests+1};
}
export function npcReflectionMessages(g:Game25):Message[]{
 if(g.pending?.status!=='reflecting')throw Error('NO_REFLECTION');
 return reflectionMessages(current(g),g.localLife===true);
}
export function finishReflection(g:Game25,raw:string,cost:Cost):Game25{
 const p=g.pending,s=current(g);
 if(p?.kind!=='turn'||p.status!=='reflecting'||p.baseRevision!==s.world.revision)throw Error('NO_REFLECTION');
 const paid=charge(g,cost),candidate=applyReflection(s,raw,g.localLife===true);
 // One reflection per positive-time turn. New cluster expansion is deferred;
 // a character may validly choose a quiet life.
 return {...paid,pending:{...p,status:'narrating',candidate},requests:paid.requests+1};
}
export function expansionMessages(g:Game25):Message[]{
 const p=g.pending,s=current(g);if(p?.kind!=='turn'||p.status!=='expanding')throw Error('NO_EXPANSION');
 const publicContext=visibleEvents(s.world).map(e=>e.description).slice(-12);
 const history=g.turns.slice(-4).map(t=>t.input.player+'\n'+t.prose).join('\n').slice(-7000);
 const original=seedRequest(s.meta.premise);
 return [{role:'system',content:original[0].content+'\n這次不是重建世界，而是在既有時間加入一個尚未發生、可由引擎運行的新局勢。只建立全新 NPC 與新事實；不得重複或改寫舊人物。沿用現有場景 ID 和名稱，亦可增加合理新場景。opening 只是候選描述，不會當成已發生。可回應已有公開事件，但不得預設玩家接受新主線。若有真正因果依賴，可選 links 陣列最多6項：{"alias":"舊事實的本地英文別名","eventId":"公開結果ID","key":"公開事實key"}。必須引用提供的 publicCauses；alias 在新 facts 宣告相同布林值，只作 requires、beliefs、when 使用，不能作 effects 或改寫舊世界。不要為串連而強行引用。'}, {role:'user',content:JSON.stringify({premise:s.meta.premise,scene:s.world.scene,scenes:s.meta.scenes,existingActorNames:Object.values(s.meta.actorNames),publicContext,publicCauses:publicCauses(s.world),history,currentAction:p.input.player,tick:s.world.loop.lab.tick})}];
}
export function finishExpansion(g:Game25,raw:string,cost:Cost):Game25{
 const p=g.pending,s=current(g);
 if(p?.kind!=='turn'||p.status!=='expanding'||p.baseRevision!==s.world.revision)throw Error('NO_EXPANSION');
 const paid=charge(g,cost);
 try{
  const seed=parseSeed(raw,s.meta.premise,'r25-'+p.input.id,true);
  const candidate=addSituation(s,seed);
  return {...paid,pending:{...p,status:'narrating',candidate},requests:paid.requests+1};
 }catch(e){
  // A schema/semantic probe failure never changes the world. Known charge is
  // recorded and normal narration can proceed without the candidate.
  return {...paid,pending:{...p,status:'narrating',expansionIssue:e instanceof Error?e.message:'INVALID_EXPANSION'},requests:paid.requests+1};
 }
}
/** Optional memory review after world proposals, before narration.
 * The earlier accepted history is the only extraction source. */
export function beginMemory(g:Game25):Game25{
 const p=g.pending;
 if(p?.kind!=='turn'||p.status!=='narrating')throw Error('NO_NARRATION');
 const s=p.candidate??current(g);
 if(!memoryBatch(s,g.turns).length)return g;
 return {...g,pending:{...p,status:'memorizing'},requests:g.requests+1};
}
export function memoryReviewMessages(g:Game25):Message[]{
 const p=g.pending;if(p?.kind!=='turn'||p.status!=='memorizing')throw Error('NO_MEMORY');
 return memoryMessages(p.candidate??current(g),g.turns) as Message[];
}
export function finishMemory(g:Game25,raw:string,cost:Cost):Game25{
 const p=g.pending;
 if(p?.kind!=='turn'||p.status!=='memorizing'||p.baseRevision!==current(g).world.revision)throw Error('NO_MEMORY');
 return {...charge(g,cost),pending:{...p,status:'narrating',candidate:ingestMemory(p.candidate??current(g),g.turns,raw)}};
}
export function proposed(g:Game25){
 const p=g.pending;if(p?.kind!=='turn')throw Error('NO_TURN');
 const base=p.candidate??current(g);
 // Semantic interpretation can select only a control present in the
 // original checkpoint. New expansion controls cannot retroactively match.
 const original=current(g);
 const resolved=p.resolution?.kind==='matched'&&p.resolution.quote===p.input.player&&original.meta.interactions?.some(x=>x.id===p.resolution?.interactionId&&x.scene===p.input.scene)?p.resolution.interactionId:undefined;
 const items=(base.meta.interactions??[]).filter(x=>(original.meta.interactions??[]).some(o=>o.id===x.id));
 const action=applyInteraction(base.world.loop,items,base.interventions??[],p.input.scene,p.input.player,p.input.id,resolved);
 const s:Snapshot=action.applied?{...base,world:{...base.world,loop:action.loop},interventions:[...action.history]}:base;
 return {s,p,action:action.applied,prep:prepareWorldTurn(s.world,{turnId:p.input.id,elapsed:p.input.elapsed,scene:p.input.scene})};
}
export function dynamicNarrationContext(g:Game25){
 const {s,p,prep,action}=proposed(g);
 const controls=localInteractions(s.meta.interactions??[],p.input.scene,s.interventions??[]);
 const previous=new Set(visibleEvents(s.world,p.input.scene).map(e=>e.id));
 const fresh=prep.visible.filter(e=>!previous.has(e.id));
 const old=prep.visible.filter(e=>previous.has(e.id)).slice(-8);
 const describe=(e:typeof prep.visible[number])=>{
  const prefix=prep.next.worldId+':event:',index=e.id.startsWith(prefix)?Number(e.id.slice(prefix.length)):-1;
  const outcome=prep.next.loop.lab.outcomes[index],name=outcome&&s.meta.actorNames[outcome.actorId];
  // The engine never executes player work. Completion descriptions may
  // omit the grammatical subject; attach the actual actor explicitly.
  return '['+e.id+' T'+e.at+'] '+(name?'執行者：'+name+'（NPC，非玩家）；':'')+e.description;
 };
 const ctx=[
 '【自主世界：本輪已確認的因果與時間】',
 '虛構時間 T'+s.world.loop.lab.tick+' → T'+prep.next.loop.lab.tick+'（一單位為一小時）。',
 '【已接受時間紀錄】T0 是接駁時最後一段已接受故事；早於接駁的故事沒有引擎時間戳。'+(s.world.receipts.length?s.world.receipts.slice(-14).map((r,i)=>'第'+(s.world.receipts.length-Math.min(14,s.world.receipts.length)+i+1)+'個接駁後回合=T'+r.at).join('；'):'尚未有接駁後回合。'),
 '相對日期須以當時的回合時間為基準。例如 T0 公告「明日」是接駁日的翌日，不可在 T48 重新解作明日；T0 說三日後，到 T72 已到期。若沒有新的確實改期事件，依原有日程。不得重複尚未發生的舊說法、將已完成工作重置為待辦，或讓原本已到期的條件永遠無法成真。',
 p.input.elapsed===0?'本輪不推進世界時間：留在上一段的時段、天色及當前活動。可寫細微動作、對話及技藝進展，但不可跳至傍晚、翌日、數小時後，亦不可讓 NPC 在此輪憑空完成耗時事件。':'本輪只可推進 '+p.input.elapsed+' 小時，不可再額外跨日或跳至更晚時段。',
 '本輪引擎觀察場景：'+(s.meta.scenes.find(x=>x.id===p.input.scene)?.title??p.input.scene)+'。此為資訊投影位置，不是命令玩家移動；實際位置以上文及玩家選擇為準。',
 '玩家只執行最新明確授權的行動；保留否定及條件。不可從旁白的建議、意願、其他人行動推定玩家已報名、抽籤、購買、簽約、接受邀請或變更身份財產。若玩家一直未報名，後文也不可稱早已報名。保留原有人稱、性別、能力。',
 '世界引擎只管理已宣告事項。以下結果是可經可信渠道接觸的客觀事件，不等於玩家已知；每項結果的執行者是明確標示的 NPC，不得改寫為玩家或其他人的功勞、行動、承諾或已接受的任務。非引擎管理的人物、日常、技藝、自然及其他機遇仍可自由創作。不要強迫玩家接觸引擎事件。',
 '創作時以當下具體場面和實際成果為先。無關主線的奇遇可以是純粹好運、技藝、文化、自然景觀、生活樂趣或新人物；不要將它們硬連到既有比試、反派、秘境或謎團。休息或專注工作不需要被打斷。可完成的事情直接完成，不用每次以懸念或任務收尾。',
 ...(action?['【本輪玩家實際操作結果】'+action.description+'（'+action.result+'）']:[]),
 ...(p.resolution&&p.resolution.kind!=='matched'?['【引擎判定】本輪自由文字沒有確認可執行的已登記操作。其他小說內容可照常演繹；不要宣稱已改變引擎管理狀態。']:[]),
 ...controls.map(x=>'【當地可接觸操作】'+x.hint+'；可明確輸入：'+x.action),
 ...(fresh.length?['【本輪新完成事件】',...fresh.slice(-20).map(describe)]:['本輪沒有新完成的可見引擎事件。']),
 ...(old.length?['【先前已完成的可查事件】（不是本輪新事件，不要重演）',...old.map(describe)]:[])
 ].join('\n');
 const rest=restScopePrompt(s,prep,p.input.player);
 return rest?ctx+'\n\n'+rest:ctx;
}
export function narrationMessages(g:Game25):Message[]{
 const {s,p}=proposed(g);
 const ctx=dynamicNarrationContext(g);
 const recall=memoryPacket(s,g.turns,p.input.player);
 return [{role:'system',content:[p.input.fixed,recall.packet,ctx].filter(Boolean).join('\n\n')},{role:'assistant',content:s.meta.opening},...recall.retained.flatMap(t=>[{role:'user' as const,content:t.input.player},{role:'assistant' as const,content:t.prose}]),{role:'user',content:p.input.player}];
}
export function finishNarration(g:Game25,prose:string,cost:Cost):Game25{
 const p=g.pending;if(p?.kind!=='turn'||p.status!=='narrating'||typeof prose!=='string'||!prose.trim()||prose.length>40000)throw Error('INVALID_NARRATION');
 return {...charge(g,cost),pending:{...p,status:'ready',prose}};
}
export function markUncertain(g:Game25,reason:string,cost?:Cost):Game25{
 const p=g.pending;
 if(!p||!['creating','interpreting','reflecting','expanding','memorizing','narrating'].includes(p.status))throw Error('NO_ACTIVE_REQUEST');
 const next=cost?charge(g,cost):{...g,unknownCharges:g.unknownCharges+1};
 return {...next,pending:{...p,status:'uncertain',reason}};
}
export function acceptPending(g:Game25,id:string):Game25{
 const p=g.pending;if(!p||p.status!=='ready'||(p.kind==='seed'?p.id:p.input.id)!==id)throw Error('INVALID_ACCEPT');
 if(p.kind==='seed'){
  if(g.current||!p.candidate)throw Error('STALE_WORLD');
  return {...g,current:p.candidate,pending:null};
 }
 const before=current(g);
 if(p.baseRevision!==before.world.revision||!p.prose)throw Error('STALE_WORLD');
 const {s,prep}=proposed(g);
 const world=commitWorldTurn(s.world,prep,'accepted:'+id);
 return {...g,current:{...s,world},turns:[...g.turns,{input:p.input,prose:p.prose,before,...(p.resolution?{resolution:p.resolution}:{})}],pending:null};
}
export function discardPending(g:Game25,id:string):Game25{
 const p=g.pending;
 if(!p||!['ready','uncertain'].includes(p.status)||(p.kind==='seed'?p.id:p.input.id)!==id)throw Error('INVALID_DISCARD');
 return {...g,pending:null};
}
export function undoDynamic(g:Game25,lastId:string):Game25{
 const last=g.turns.at(-1);
 if(g.pending||!last||last.input.id!==lastId)throw Error('INVALID_UNDO');
 return {...g,current:last.before,turns:g.turns.slice(0,-1)};
}
export function dynamicView(g:Game25){
 const s=g.current,p=g.pending;
 const pending=p?{kind:p.kind,id:p.kind==='seed'?p.id:p.input.id,status:p.status,reason:p.reason,...(p.kind==='seed'?{premise:p.premise,title:p.candidate?.meta.title,opening:p.candidate?.meta.opening}:{input:p.input,prose:p.prose,expansionIssue:p.expansionIssue,resolution:p.resolution,...(p.status==='ready'?{preview:proposed(g).prep.visible,intervention:proposed(g).action,request:narrationMessages(g)}:{})})}:null;
 const recall=s?memoryPacket(s,g.turns,''):null;
 return {memory:recall?{reviewed:recall.reviewed,partial:recall.partial,compressed:recall.compressed}:null,model:MODEL,title:s?.meta.title??'',opening:s?.meta.opening??'',scenes:s?.meta.scenes??[],scene:s?.world.scene??'',tick:s?.world.loop.lab.tick??0,renewals:s?.renewals??0,fixed:g.fixed,turns:g.turns.map(t=>({...t.input,prose:t.prose,...(t.resolution?{resolution:t.resolution}:{})})),events:s?visibleEvents(s.world):[],interventions:s?.interventions??[],controls:s?localInteractions(s.meta.interactions??[],s.world.scene,s.interventions??[]):[],pending,spentUSD:g.spentUSD,spentDiem:g.spentDiem,unknownCharges:g.unknownCharges,requests:g.requests};
}
