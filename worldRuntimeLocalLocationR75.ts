/** R74.5: position evidence is a bounded, explicit observation in an
 * accepted fictional reply, never a guessed work site or user assertion.
 * Conservative grammar; unrecognised natural prose remains unknown. */
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {AcceptedLocations,LocationObservation} from './worldRuntimeBridgeLab.js';
import {presence,type LocationEvidence} from './worldRuntimeLocalPresenceR74.js';
export function observationQuote(name:string,title:string,kind:'present'|'departed'){
 return '你看見'+name+(kind==='present'?'在':'離開')+title+'。';
}
function publicParagraphs(prose:string){
 // Do not promote dialogue, a quote, or a split cutaway into a sighting.
 const blocks=prose.split(/\n\s*[—─]{2,}\s*\n/u)[0].split(/\n\s*\n/u);
 let depth=0;const out:string[]=[];
 for(const raw of blocks){
  const t=raw.trim();if(depth===0&&!/[「」『』“”"<>]/u.test(t))out.push(t);
  for(const c of t){if('「『“'.includes(c))depth++;else if('」』”'.includes(c))depth=Math.max(0,depth-1);else if(c==='"')depth=depth?0:1;}
 }
 return out;
}
function validName(s:string){return !!s.trim()&&s.length<=100&&!/[\r\n。！？「」『』“”"<>]/u.test(s);}
export function acceptedLocationEvidence(n:Native,s:Snapshot):LocationEvidence[]{
 const byId=new Map(n.history.map(m=>[m.id,m])),out:LocationEvidence[]=[];
 for(const r of s.world.receipts){
  if(!r.observationOnly||r.locations?.version!==1||!Array.isArray(r.locations.observations)||r.at!==s.world.loop.lab.tick)continue;
  const u=byId.get(r.turnId),a=byId.get(r.acceptedId);
  if(u?.role!=='user'||a?.role!=='model')continue;
  const prose=(a.content as {text?:string}|undefined)?.text;
  if(typeof prose!=='string')continue;
  const paragraphs=publicParagraphs(prose);
  for(const o of r.locations.observations){
   if(o.quote===observationQuote(o.actorName,o.sceneTitle,o.kind)&&paragraphs.includes(o.quote))out.push({actorId:o.actorId,scene:r.scene,at:r.at,kind:o.kind});
  }
 }
 return out;
}
export function collectAcceptedLocations(n:Native,s:Snapshot,scene:string,prose:string):AcceptedLocations|undefined{
 const title=s.meta.scenes.find(x=>x.id===scene)?.title;if(!title||!validName(title))return;
 const prior=acceptedLocationEvidence(n,s);
 const rows:LocationObservation[]=[];
 const paragraphs=publicParagraphs(prose);
 for(const paragraph of paragraphs){
  const matches=Object.entries(s.meta.actorNames).flatMap(([id,name])=>validName(name)?(['present','departed'] as const).filter(kind=>paragraph===observationQuote(name,title,kind)).map(kind=>({actorId:id,actorName:name,sceneTitle:title,kind,quote:paragraph})):[]);
  if(matches.length!==1)continue;
  const row=matches[0];
  // No contradictory same-tick teleport or reappearance after departure.
  // Later fictional time can allow a new observation; no inferred travel.
  if(presence(s,row.actorId,scene,prior)==='absent')throw Error('LOCAL_LOCATION_CONTRADICTS_CURRENT_PRESENCE');
  if(rows.some(o=>o.actorId===row.actorId))throw Error('LOCAL_LOCATION_DUPLICATE_OBSERVATION');
  rows.push(row);
  if(rows.length>8)throw Error('LOCAL_LOCATION_OBSERVATION_LIMIT');
 }
 return rows.length?{version:1,observations:rows}:undefined;
}
