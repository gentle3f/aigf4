/** R27 causal bridge between successive situations.
 * Link only to an existing completed PUBLIC outcome; never allow a newly
 * generated situation to rewrite old facts or access private outcomes. */
import type {WorldRuntime} from './worldRuntimeBridgeLab.js';
import type {CompiledSeed} from './worldRuntimeSeedLab.js';
export type PublicLink={alias:string;eventId:string;key:string};
export type PublicCause={eventId:string;at:number;description:string;key:string;value:boolean};
export function publicCauses(w:WorldRuntime):PublicCause[]{
 // Only historical events already designated public. A public completion's
 // Boolean effect may still cease to be true; the current actual condition
 // is checked separately during compilation/execution, never advertised.
 return w.loop.lab.outcomes.flatMap((o,i)=>{
  if(o.result!=='completed')return [];
  const e=w.exposures.find(x=>x.operatorId===o.primitiveId);
  const op=w.loop.operators.find(x=>x.id===o.primitiveId);
  if(!e||e.visibility!=='public'||!op)return [];
  return op.effects.filter(l=>e.publicFacts?.includes(l.key)).map(l=>({eventId:w.worldId+':event:'+i,at:o.at,description:e.completed,key:l.key,value:l.value}));
 }).slice(-24);
}
export function validatePublicLinks(w:WorldRuntime,seed:CompiledSeed){
 const links=seed.meta.links??[];
 const causes=publicCauses(w),seen=new Set<string>(),target=new Set<string>();
 const out:{alias:string;key:string;value:boolean;eventId:string}[]=[];
 for(const l of links){
  const c=causes.find(x=>x.eventId===l.eventId&&x.key===l.key);
  if(!c||seen.has(l.alias)||target.has(l.key)||!Object.hasOwn(seed.world.loop.lab.facts,l.alias)||seed.world.loop.lab.facts[l.alias]!==c.value||w.loop.lab.facts[c.key]!==c.value)throw Error('INVALID_OR_STALE_PUBLIC_CAUSE');
  if(seed.world.loop.operators.some(o=>o.effects.some(e=>e.key===l.alias))||(seed.meta.interactions??[]).some(i=>i.effects.some(e=>e.key===l.alias)))throw Error('PUBLIC_CAUSE_READ_ONLY');
  seen.add(l.alias);target.add(c.key);out.push({alias:l.alias,key:c.key,value:c.value,eventId:c.eventId});
 }
 return out;
}
