/** R58 local-life publication path. Public does not mean everyone knows.
 * A character can encounter a published result only after actual work at
 * that same scene at/after publication. We reuse the exact source report.
 * No new facts, capabilities, relationships, or player knowledge are made. */
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import {shareObservedReport} from './worldKernelLab.js';
import {advanceLoop} from './worldKernelLoopLab.js';
export function prepareLocalContacts(s:Snapshot,elapsed:number):Snapshot{
 if(elapsed<=0)return s;
 const w=s.world.loop,outcomes=w.lab.outcomes;
 let kernel=w.kernel,deliveries=0;
 const exposures=new Map(s.world.exposures.map(e=>[e.operatorId,e])),operators=new Map(w.operators.map(o=>[o.id,o]));
 for(const o of outcomes.slice(-64)){
  if(deliveries>=16)break;
  if(o.result!=='completed')continue;
  const e=exposures.get(o.primitiveId),op=operators.get(o.primitiveId);
  if(!e||e.visibility!=='public'||!op)continue;
  // Legacy compact R42 compiler emits one fact for the public task result.
  // All other operators must explicitly declare their published fact keys.
  const compact=op.id.match(/^work-(\d+)-(\d+)$/),compactKey=compact&&op.actorId==='npc-'+compact[1]?'npc-'+compact[1]+'-step-'+compact[2]:null;
  const keys=e.publicFacts??(compactKey&&op.effects.length===1&&op.effects[0].key===compactKey?[compactKey]:[]);
  for(const key of keys){
   const effect=op.effects.find(x=>x.key===key);
   if(!effect||w.lab.facts[key]!==effect.value)continue;
   const source=kernel.reports.filter(r=>r.origin===o.actorId&&r.key===key&&r.value===effect.value&&r.confidence==='firm'&&r.evidenceId.startsWith('loop-outcome:'+o.at+':'));
   if(source.length!==1)continue;
   const report=source[0];if(kernel.reports.some(r=>r.origin===report.origin&&r.key===key&&r.revision>report.revision))continue;
   for(const actor of kernel.actors){
    if(deliveries>=16)break;
    const id=actor.profile.id;
    if(id===o.actorId||actor.inbox.some(x=>x.reportId===report.id)||kernel.queue.some(x=>x.recipient===id&&x.reportId===report.id))continue;
    if(!outcomes.some(x=>x.actorId===id&&x.result==='completed'&&x.at>=o.at&&exposures.get(x.primitiveId)?.scene===e.scene))continue;
    kernel=shareObservedReport(kernel,report.id,id);deliveries++;
   }
  }
 }
 if(!deliveries)return s;
 return {...s,world:{...s.world,loop:advanceLoop({...w,kernel},0)}};
}
