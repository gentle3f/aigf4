import type {Snapshot} from './worldRuntimeDynamicLab.js';
export type Presence='confirmed'|'possible'|'absent'|'unknown';
// Evidence must be supplied by a validated encounter/location receipt.
// This pure projection does not authenticate or create such receipts.
export type LocationEvidence={actorId:string;scene:string;at:number;kind:'present'|'departed'};
export function presence(s:Snapshot,id:string,scene:string,evidence:readonly LocationEvidence[]=[]):Presence{
 if(!Object.hasOwn(s.meta.actorNames,id)||!s.meta.scenes.some(x=>x.id===scene))return 'unknown';
 const tick=s.world.loop.lab.tick;
 const rows=evidence.filter(e=>e.actorId===id&&e.at===tick&&s.meta.scenes.some(x=>x.id===e.scene));
 const last=rows.at(-1);
 if(last?.kind==='present')return last.scene===scene?'confirmed':'absent';
 if(last?.kind==='departed'&&last.scene===scene)return 'absent';
 // Exposure is a discovery site, never proof of physical location.
 return s.world.exposures.some(e=>e.scene===scene&&s.world.loop.operators.some(o=>o.id===e.operatorId&&o.actorId===id))?'possible':'unknown';
}
