/** R29: existing NPC proposes previously nonexistent objectives/operators.
 * One actor's private viewpoint, append-only milestones, actual resources.
 * No model proposal is itself a completed story event. */
import {localBeliefs,reviseActorGoals} from './worldKernelLab.js';
import {composeStrategy,type Literal,type Objective} from './worldStrategyLab.js';
import type {Operator,LoopWorld} from './worldKernelLoopLab.js';
import type {Exposure,WorldRuntime} from './worldRuntimeBridgeLab.js';
import type {SeedMeta} from './worldRuntimeSeedLab.js';
export type Reflection={actorId:string;at:number;through:number;reportId:string;status:'adopted'|'none'|'invalid';reason?:string;ambition?:string;goalKeys?:string[];previousGoals?:readonly Objective[];plannedOperators?:string[]};
type Source={world:WorldRuntime;meta:SeedMeta;reflections?:Reflection[]};
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const matches=(o:Readonly<Record<string,boolean>>,l:Literal)=>own(o,l.key)&&o[l.key]===l.value;
const fail=(s:string):never=>{throw Error('INVALID_NPC_PROPOSAL:'+s)};
const obj=(v:unknown,keys:string[])=>{
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!==[...keys].sort().join(','))fail('fields');
 return v as Record<string,any>;
};
const label=(v:unknown,max:number)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f\u007f]/u.test(v))fail('text');return v as string;};
const ident=(v:unknown)=>{if(typeof v!=='string'||!/^[a-z][a-z0-9-]{0,31}$/.test(v)||/^(player|protagonist)(-|$)/.test(v)||['constructor','prototype'].includes(v))fail('id');return v as string;};
const integer=(v:unknown,min:number,max:number)=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)fail('number');return v as number;};
const list=(v:unknown,min:number,max:number)=>{if(!Array.isArray(v)||v.length<min||v.length>max)fail('array');return v as any[];};
export function reflectionTarget(s:Source,localLife=false){
 const w=s.world.loop,history=s.reflections??[];
 if(w.lab.tick===0||history.length>=(localLife&&w.restCycle?96:24)||w.operators.length>210||Object.keys(w.lab.facts).length>450)return null;
 const candidates=w.kernel.actors.flatMap(a=>{
  const id=a.profile.id,old=history.filter(h=>h.actorId===id);
  if(!s.meta.actorMotives?.[id]||old.length>=(localLife&&w.restCycle?12:4)||!a.profile.capabilities.includes('work')||!(a.profile.stock.effort>=1)||w.lab.running.some(r=>r.actorId===id)||w.wake.includes(id)||w.kernel.queue.some(q=>q.recipient===id))return [];
  // Respect already-authored future life-stage decisions.
  if(w.transitions?.some(t=>t.actorId===id&&!(w.goalChanges??[]).some(c=>c.id===t.id)&&a.profile.goals.some(g=>g.key===t.from.key&&g.value===t.from.value)))return [];
  const beliefs=localBeliefs(w.kernel,id),rules=w.operators.filter(o=>o.actorId===id&&!((w.blocked[JSON.stringify(id)]??[]).includes(o.id)));
  const plan=composeStrategy({...a.profile,beliefs},rules);
  if(plan.plan||plan.truncated)return [];
  // Do not abandon an unfinished goal merely because its actor needs rest.
  const reserve=localLife?w.restCycle?.actors[id]:undefined;
  if(reserve&&a.profile.stock.effort<reserve.capacity&&a.profile.goals.some(g=>!matches(beliefs,g))){const rested=composeStrategy({...a.profile,beliefs,stock:{...a.profile.stock,effort:reserve.capacity}},rules);if(rested.plan||rested.truncated)return [];}
  const mark=Math.max(0,...old.map(h=>h.through),...(w.goalChanges??[]).filter(c=>c.actorId===id).map(c=>c.receivedThrough));
  const reports=a.inbox.map((i,index)=>({i,index,r:w.kernel.reports.find(r=>r.id===i.reportId)!})).filter(x=>x.r);
  const latest=reports.filter(x=>x.index>=mark&&x.r.confidence==='firm'&&matches(beliefs,x.r)&&!reports.some(y=>y.r.origin===x.r.origin&&y.r.key===x.r.key&&y.r.revision>x.r.revision));
  const last=old.at(-1);
  // A quiet decision is not a permanent retirement. Only a completed goal,
  // real elapsed time, and still-valid personal evidence permit reconsideration.
  const revisit=localLife&&last&&last.status!=='adopted'&&w.lab.tick-last.at>=48&&a.profile.goals.every(g=>matches(beliefs,g));
  const priorEvidence=revisit?reports.filter(x=>x.r.id===last.reportId&&x.r.confidence==='firm'&&matches(beliefs,x.r)&&!reports.some(y=>y.r.origin===x.r.origin&&y.r.key===x.r.key&&y.r.revision>x.r.revision)).at(-1)?.r:undefined;
  const evidence=latest.at(-1)?.r??priorEvidence;
  const scenes=[...new Set(w.operators.filter(o=>o.actorId===id).map(o=>s.world.exposures.find(e=>e.operatorId===o.id)?.scene).filter((x):x is string=>!!x))];
  if(!evidence||!scenes.length)return [];
  return [{actorId:id,through:a.inbox.length,evidence,beliefs,scenes,count:old.length,profile:a.profile}];
 });
 return candidates.sort((a,b)=>a.count-b.count||a.actorId.localeCompare(b.actorId))[0]??null;
}
export function reflectionMessages(s:Source,localLife=false){
 const t=reflectionTarget(s,localLife);if(!t)throw Error('NO_NPC_REFLECTION');
 const ownOutcomes=s.world.loop.lab.outcomes.filter(o=>o.actorId===t.actorId).slice(-10).map(o=>({at:o.at,result:o.result,description:o.result==='completed'?s.world.exposures.find(e=>e.operatorId===o.primitiveId)?.completed:o.reason??'未完成'}));
 const sourceOutcome=s.world.loop.lab.outcomes.filter(o=>o.result==='completed'&&o.actorId===t.evidence.origin&&t.evidence.evidenceId.startsWith('loop-outcome:'+o.at+':')&&s.world.loop.operators.some(op=>op.id===o.primitiveId&&op.effects.some(e=>e.key===t.evidence.key&&e.value===t.evidence.value)));
 const sourceExposure=sourceOutcome.length===1?s.world.exposures.find(e=>e.operatorId===sourceOutcome[0].primitiveId):undefined;
 const evidenceDescription=sourceExposure&&(t.evidence.origin===t.actorId||sourceExposure.visibility==='public')?sourceExposure.completed:undefined;
 if(localLife)return [{role:'system' as const,content:'你只負責這位虛構 NPC 自己的下一步人生選擇。根據既有動機、親身經歷與可用資源，提出一個具體而不同於已完成事項的志向，或真正合理的休息。不是旁白，不必製造危機或牽涉玩家。可以延伸技藝、日常生計、興趣、教學或與其他人物的合理接觸；只能承諾自己可執行的部分，別人的答允不算已發生。優先考慮可做的小步驟，不需要宏大任務。只輸出 JSON：{"kind":"none","reportId":"原樣複製"} 或 {"kind":"life-plan","reportId":"原樣複製","ambition":"新的具體志向","tasks":[{"scene":"已有場景id","hours":2,"effort":1,"visibility":"scene","completed":"自己完成的具體成果"}]}。tasks 1至3項，按順序執行，總 effort 不得超過 remainingEffort；hours 1至100整數，effort 正整數，visibility 為 public、scene 或 private。public 只用於確實公開的成果。不得把已完成成果重新當作待辦；所有計劃仍未發生。若真的沒有值得做的事可選 none。'}, {role:'user' as const,content:JSON.stringify({name:s.meta.actorNames[t.actorId],motivation:s.meta.actorMotives![t.actorId],tick:s.world.loop.lab.tick,reportId:t.evidence.id,evidence:{key:t.evidence.key,value:t.evidence.value,description:evidenceDescription},remainingEffort:t.profile.stock.effort,scenes:s.meta.scenes.filter(x=>t.scenes.includes(x.id)),previousAmbitions:(s.reflections??[]).filter(r=>r.actorId===t.actorId&&r.status==='adopted').map(r=>r.ambition),ownOutcomes})}];
 return [{role:'system' as const,content:'你是這個虛構NPC的獨立決策器，不是旁白。依據人物一貫動機、親身經歷及自己已知的資訊，決定下一個有意義的目標，或選擇暫時不做新事。不可假設玩家或其他人物接受、不可增強原有能力、不可創造免費資源或瞬間完成計劃。只輸出嚴格 JSON。休息/無合理新目標：{"kind":"none","reportId":"提供的reportId"}。新計劃：{"kind":"plan","reportId":"提供的reportId","ambition":"具體新志向","milestones":["new-work","new-display"],"goal":"new-display","operators":[{"id":"make","requires":[{"key":"已有已知事實key","value":true}],"effects":["new-work"],"effort":1,"duration":3,"risk":5,"scene":"已有場景id","visibility":"scene","completed":"人物完成的可驗證自身工作"},{"id":"show","requires":[{"key":"new-work","value":true}],"effects":["new-display"],"effort":1,"duration":2,"risk":5,"scene":"已有場景id","visibility":"public","completed":"可證實的公開成果"}]}。milestones 1至4個全新小寫英文id，初始均為false，effects只可將新里程碑設true；不得改寫舊事實。operators 1至5個，每個消耗現有人力、正數時間，risk 0至80。至少一項行為以收到的新消息之事實為條件，場景限提供的原有活動地點，所有工作須能由此NPC原有工作能力完成。public 只描述真正公開的自身成果，private 不公開，scene只在當地。不要一味升級衝突，不要強行聯繫主角。計劃尚未發生。'}, {role:'user' as const,content:JSON.stringify({name:s.meta.actorNames[t.actorId],motivation:s.meta.actorMotives![t.actorId],tick:s.world.loop.lab.tick,reportId:t.evidence.id,evidence:{key:t.evidence.key,value:t.evidence.value,source:t.evidence.evidenceId},beliefs:t.beliefs,remainingEffort:t.profile.stock.effort,goals:t.profile.goals,scenes:s.meta.scenes.filter(x=>t.scenes.includes(x.id)),previousAmbitions:(s.reflections??[]).filter(r=>r.actorId===t.actorId&&r.status==='adopted').map(r=>r.ambition),ownOutcomes})}];
}
export function applyReflection<T extends Source>(s:T,raw:string,localLife=false):T{
 const t=reflectionTarget(s,localLife);if(!t)throw Error('NO_NPC_REFLECTION');
 const w=s.world.loop,history=s.reflections??[];
 const receipt:Reflection={actorId:t.actorId,at:w.lab.tick,through:t.through,reportId:t.evidence.id,status:'none'};
 const record=(r:Reflection)=>({...s,reflections:[...history,r]});
 try{
  if(typeof raw!=='string'||raw.length>24000)fail('size');
  const text=raw.trim(),fence=text.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
  let v=JSON.parse(fence?fence[1]:text);
  if(localLife&&v?.kind!=='none'&&v?.kind!=='life-plan')fail('local life format');
  const compactPlan=localLife&&v?.kind==='life-plan';
  if(compactPlan){
   obj(v,['kind','reportId','ambition','tasks']);if(v.reportId!==t.evidence.id)fail('source');
   const tasks=list(v.tasks,1,3),prefix='life-'+(history.length+1)+'-',milestones=tasks.map((_,i)=>prefix+(i+1));
   const old=new Set(w.operators.filter(o=>o.actorId===t.actorId).map(o=>s.world.exposures.find(e=>e.operatorId===o.id)?.completed));
   let effort=0;
   const operators=tasks.map((raw,i)=>{
    const task=obj(raw,['scene','hours','effort','visibility','completed']),completed=label(task.completed,200);
    if(old.has(completed))fail('repeated completed work');old.add(completed);
    effort+=integer(task.effort,1,t.profile.stock.effort);
    return {id:'life-'+(i+1),requires:[i?{key:milestones[i-1],value:true}:{key:t.evidence.key,value:t.evidence.value}],effects:[milestones[i]],effort:task.effort,duration:integer(task.hours,1,100),risk:0,scene:task.scene,visibility:task.visibility,completed};
   });
   if(effort>t.profile.stock.effort)fail('effort budget');
   v={kind:'plan',reportId:v.reportId,ambition:v.ambition,milestones,goal:milestones.at(-1),operators};
  }
  if(v?.kind==='none'){obj(v,['kind','reportId']);if(v.reportId!==t.evidence.id)fail('source');return record(receipt);}
  obj(v,['kind','reportId','ambition','milestones','goal','operators']);
  if(v.kind!=='plan'||v.reportId!==t.evidence.id)fail('source');
  const ambition=label(v.ambition,200),milestones=list(v.milestones,1,4).map(ident),goal=ident(v.goal);
  if(new Set(milestones).size!==milestones.length||!milestones.includes(goal)||milestones.some(k=>own(w.lab.facts,k)))fail('milestones');
  const prefix='r29-'+(history.length+1)+'-';
  const ns=(k:string)=>prefix+k;
  if(milestones.some(k=>own(w.lab.facts,ns(k))))fail('collision');
  const factKey=(k:string)=>milestones.includes(k)?ns(k):k;
  const newFacts=Object.fromEntries(milestones.map(k=>[ns(k),false]));
  const exposure:Exposure[]=[];
  const ops:Operator[]=list(v.operators,1,5).map(x=>{
   const p=obj(x,['id','requires','effects','effort','duration','risk','scene','visibility','completed']);
   const id=ns(ident(p.id));
   if(w.operators.some(o=>o.id===id)||!t.scenes.includes(p.scene)||!['public','scene','private'].includes(p.visibility))fail('operator');
   const requires:Literal[]=list(p.requires,1,6).map(y=>{
    const l=obj(y,['key','value']);
    if(typeof l.key!=='string'||typeof l.value!=='boolean'||(!milestones.includes(l.key)&&!matches(t.beliefs,l as Literal)))fail('unknown prerequisite');
    return {key:factKey(l.key),value:l.value};
   });
   const es=list(p.effects,1,4).map(ident);
   if(es.some(k=>!milestones.includes(k))||new Set(es).size!==es.length||new Set(requires.map(l=>l.key)).size!==requires.length)fail('effects');
   const effort=integer(p.effort,1,t.profile.stock.effort),duration=integer(p.duration,1,100),risk=integer(p.risk,0,80)/100;
   exposure.push({operatorId:id,scene:p.scene,visibility:p.visibility,completed:label(p.completed,200),...(compactPlan&&p.visibility==='public'?{publicFacts:es.map(ns)}:{})});
   return {id,actorId:t.actorId,capability:'work',method:'work',requires,effects:es.map(k=>({key:ns(k),value:true})),cost:{effort},gain:{},duration,risk};
  });
  if(new Set(ops.map(o=>o.id)).size!==ops.length||!ops.some(o=>o.requires.some(l=>l.key===t.evidence.key&&l.value===t.evidence.value)))fail('evidence prerequisite');
  const goals:Objective[]=[{key:ns(goal),value:true,priority:5}];
  const profile={...t.profile,beliefs:{...t.profile.beliefs,...newFacts}};
  const revised={...profile,beliefs:{...t.beliefs,...newFacts},goals};
  const plan=composeStrategy(revised,ops).plan;
  if(!plan||!matches(plan.beliefs,goals[0])||!plan.steps.some(o=>o.requires.some(l=>l.key===t.evidence.key&&l.value===t.evidence.value)))fail('no viable evidence-linked plan');
  const operators=[...w.operators,...ops];
  const catalog=Object.fromEntries(w.kernel.actors.map(a=>[a.profile.id,operators.filter(o=>o.actorId===a.profile.id)]));
  const kernel=reviseActorGoals({...w.kernel,actors:w.kernel.actors.map(a=>a.profile.id===t.actorId?{...a,profile}:a)},t.actorId,goals,t.evidence.evidenceId,catalog);
  const blocked={...w.blocked},waiting={...w.waiting};delete blocked[JSON.stringify(t.actorId)];delete waiting[JSON.stringify(t.actorId)];
  const loop:LoopWorld={...w,kernel,operators,lab:{...w.lab,facts:{...w.lab.facts,...newFacts},actors:w.lab.actors.map(a=>a.id===t.actorId?{...a,beliefs:revised.beliefs,goals}:a)},blocked,waiting,wake:[...new Set([...w.wake,t.actorId])].sort()};
  return {...record({...receipt,status:'adopted',ambition,goalKeys:goals.map(g=>g.key),previousGoals:t.profile.goals,plannedOperators:plan.steps.map(o=>o.id)}),world:{...s.world,loop,exposures:[...s.world.exposures,...exposure]}};
 }catch(e){return record({...receipt,status:'invalid',reason:e instanceof Error?e.message.slice(0,180):'INVALID_PROPOSAL'});}
}
