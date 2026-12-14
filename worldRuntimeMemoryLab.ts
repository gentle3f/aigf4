/** R30 uses the native World OS ledger/parser/projection on accepted story
 * sources only. No synthetic elapsed-time simulation is imported into V4. */
import {emptyLedger,appendWorldBatches,getValidBatches,parseRecoverableWorldExtraction,buildRecoverableWorldExtractionMessages,projectWorld,sourceFingerprint,type Ledger,type WorldBatch,type ProjectedObservation} from './worldLedger.js';
import type {WorldSource} from './worldOs.js';
import {buildRecallSignals,recentRecallContext,recallTokens} from './worldRecallSignals.js';
export type Memory={ledger:Ledger;attempts:Record<string,number>};
type StoryTurn={input:{id:string;player:string};prose:string};
type SourceContext={world:{worldId:string};meta:{opening:string};memory?:Memory};
const RECENT=12,MAX_ATTEMPTS=2;
export function storySources(s:SourceContext,turns:readonly StoryTurn[]):WorldSource[]{
 return [{id:'opening',role:'model',content:{text:s.meta.opening}},...turns.flatMap(t=>[{id:'u-'+t.input.id,role:'user' as const,content:{text:t.input.player}},{id:'m-'+t.input.id,role:'model' as const,content:{text:t.prose}}])];
}
const keyFor=(s:WorldSource)=>s.id+':'+sourceFingerprint(s);
export function memoryBatch(s:SourceContext,turns:readonly StoryTurn[]):WorldSource[]{
 if(turns.length<=RECENT)return [];
 const sources=storySources(s,turns),old=sources.slice(1,1+(turns.length-RECENT)*2);
 const done=new Set(getValidBatches(s.memory?.ledger,s.world.worldId,sources).filter(b=>!b.incomplete).map(b=>b.sourceId));
 const selected:WorldSource[]=[];let size=0;
 for(const row of old){
  if(done.has(row.id!)||(s.memory?.attempts[keyFor(row)]??0)>=MAX_ATTEMPTS)continue;
  const n=row.content.text!.length;
  // Very large messages stay verbatim; never pretend a truncated source was reviewed.
  if(n>9500)continue;
  if(selected.length>=8||size+n>9500)break;
  selected.push(row);size+=n;
 }
 return selected;
}
export function memoryMessages(s:SourceContext,turns:readonly StoryTurn[]){
 const batch=memoryBatch(s,turns);if(!batch.length)throw Error('NO_MEMORY_BATCH');
 // Prior state is a fallible derived projection, not hidden world engine data.
 const prior=memoryPacket(s,turns,'',4200).packet;
 const messages=buildRecoverableWorldExtractionMessages(batch,prior);
 messages[0]={role:'system',content:String(messages[0].content)+'\n只處理提供的已接受小說原文。玩家行動指令不是已完成事實，除非是明確設定更正；每條記錄保持與引文相符，不可補全未寫出的結果。區分人物承諾與實際完成；使用穩定人物名稱及具體事件鍵。不要複述整段劇情。'};
 return messages;
}
export function ingestMemory<T extends SourceContext>(s:T,turns:readonly StoryTurn[],raw:string):T{
 const batch=memoryBatch(s,turns);if(!batch.length)throw Error('NO_MEMORY_BATCH');
 const memory:Memory={ledger:s.memory?.ledger??emptyLedger(),attempts:{...(s.memory?.attempts??{})}};
 for(const row of batch)memory.attempts[keyFor(row)]=(memory.attempts[keyFor(row)]??0)+1;
 try{
  const parsed=parseRecoverableWorldExtraction(raw,batch,turns.length);
  const byId=new Map(batch.map(x=>[x.id,x]));
  const rows:WorldBatch[]=parsed.rows.map(b=>({...b,observations:b.observations.map(o=>{
   // Player attempts must not be promoted to canon merely by extraction.
   // Explicit corrections need a clear textual correction cue.
   if(byId.get(o.sourceId)?.role==='user'&&['established','change','resolved','correction'].includes(o.state)&&!(o.state==='correction'&&/更正|修正|其實|原本|唔係|不是|設定為|設定是|correct/i.test(o.quote)))return {...o,state:'plan' as const};
   return o;
  })}));
  memory.ledger=appendWorldBatches(memory.ledger,s.world.worldId,rows,storySources(s,turns));
 }catch{/* Raw history remains present. No false coverage. */}
 return {...s,memory};
}
export function memoryPacket(s:SourceContext,turns:readonly StoryTurn[],query:string,budget=8500){
 const sources=storySources(s,turns),valid=getValidBatches(s.memory?.ledger,s.world.worldId,sources);
 const complete=valid.filter(b=>!b.incomplete);
 // Incomplete observations are not used as current-state assertions.
 const ledger=appendWorldBatches(emptyLedger(),s.world.worldId,complete,sources);
 const projected=projectWorld(ledger,s.world.worldId,sources);
 const byId=new Map(complete.map(b=>[b.sourceId,b]));
 const recentStart=Math.max(0,turns.length-RECENT);
 const retained=turns.filter((t,i)=>i>=recentStart||!byId.has('u-'+t.input.id)||!(byId.get('m-'+t.input.id)?.observations.length));
 const retainedIds=new Set(retained.map(t=>t.input.id));
 const compressed=turns.filter(t=>!retainedIds.has(t.input.id));
 if(!complete.length)return {packet:'',retained:turns,compressed:0,reviewed:0,partial:valid.filter(b=>b.incomplete).length};
 const signals=buildRecallSignals(query,recentRecallContext(sources,query),projected.timeline.map(o=>[o.subject,o.key,o.value,o.quote].join(' ')));
 const score=(o:ProjectedObservation)=>signals.rank([o.subject,o.key,o.value,o.quote].join(' '))+(query.includes(o.subject)&&o.subject.length>1?80:0);
 const sort=(rows:ProjectedObservation[])=>[...rows].sort((a,b)=>score(b)-score(a)||b.position-a.position);
 const lines=['【World OS 原文依據記憶】','以下係已接受小說的衍生記錄，可能有提取錯誤；引文及後續原文優先，實際引擎狀態不可由記憶覆蓋。玩家意圖及人物聲稱不是完成結果。已完結事件只作歷史，不重啟；知識只屬於相關人物。','已完整審閱 '+complete.length+' 個訊息；壓縮 '+compressed.length+' 個舊回合，未審閱及近期回合保留全文。'];
 let used=lines.join('\n').length;
 const seen=new Set<string>();
 const add=(text:string,limit=budget)=>{if(used+text.length+1>Math.min(limit,budget))return false;lines.push(text);used+=text.length+1;return true;};
 const observation=(tag:string,o:ProjectedObservation,limit:number)=>{
  const id=JSON.stringify([o.sourceId,o.subject,o.kind,o.key,o.value,o.state]);
  if(seen.has(id))return;
  if(add(tag+' #'+o.sourceId+' '+o.subject+' / '+o.key+'：'+o.value+' ['+o.state+'] 原文「'+o.quote+'」',limit))seen.add(id);
 };
 const openLimit=used+Math.floor(budget*.18);
 for(const o of sort(projected.open))observation('未完',o,openLimit);
 const closedLimit=used+Math.floor(budget*.13);
 for(const o of sort(projected.closed))observation('已完結',o,closedLimit);
 const conflictLimit=used+Math.floor(budget*.10);
 for(const o of sort(projected.conflicts))observation('衝突／待核對',o,conflictLimit);
 const uncertainLimit=used+Math.floor(budget*.09);
 for(const o of sort(projected.currentUncertain))observation('未確認',o,uncertainLimit);
 const stableLimit=Math.floor(budget*.73);
 for(const o of sort(projected.current))observation('記錄',o,stableLimit);
 for(const o of sort(projected.timeline.filter(o=>o.kind==='event')).slice(0,10))observation('歷史事件',o,Math.floor(budget*.78));
 // Retrieve original historical snippets even if extraction omitted details.
 // Only compressed turns need recall; unreviewed turns are still raw messages.
 const oldIds=new Set(compressed.flatMap(t=>['u-'+t.input.id,'m-'+t.input.id]));
 const tokens=recallTokens(query);
 const candidates=sources.filter(x=>oldIds.has(x.id!)).flatMap(x=>{
  const text=x.content.text!;
  const parts=text.match(/[^。！？\n]+[。！？\n]?/gu)??[text];
  return parts.map((p,i)=>({p,id:x.id!,i,role:x.role,score:signals.rank(p),direct:[...recallTokens(p)].some(t=>tokens.has(t))}));
 }).filter(x=>x.direct&&x.score>0).sort((a,b)=>b.score-a.score||b.i-a.i);
 for(const c of candidates.slice(0,15))add('舊原文片段 #'+c.id+' ('+c.role+')：'+c.p.slice(0,700)+(c.p.length>700?'…':'')); 
 return {packet:lines.join('\n'),retained,compressed:compressed.length,reviewed:complete.length,partial:valid.filter(b=>b.incomplete).length};
}
