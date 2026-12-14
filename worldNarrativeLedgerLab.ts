/** R8: read-only, source-linked experimental retrieval. The existing
 * panel is retained for the baseline prompt but not treated as current facts
 * when a source journal exists. Projection is still fallible. */
import {projectWorld,compileWorldLedger,type ProjectedObservation} from './worldLedger.js';
import type {WorldSource} from './worldOs.js';
import {buildWorldlinePrompt,type Worldline} from './worldline.js';
import {adaptWorldline,type AdapterOptions} from './worldNarrativeAdapterLab.js';
import {selectNarrative,formatNarrativeSuggestions} from './worldNarrativeRetrievalLab.js';
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
const allowedKeys=new Set(['location','current-location','venue','research-progress','verified-result','scheduled-contest','status-gap','clue','related-artifacts','available-capital','shared-history','available-route','location-clue','policy-dispute','leadership-dispute','active-threat','enemy-progress','promise-ready','confirmed-clue-chain','mentor-anomaly','actual-setback','world-change','rule-anomaly']);
type Options=AdapterOptions&{playerSubject:string;publicSubjects?:readonly string[]};
export function ledgerNarrativePreview(world:Worldline,history:readonly WorldSource[],ledger:unknown,input:string,options:Options,enabled=false){
 const baseline=[buildWorldlinePrompt(world),compileWorldLedger(ledger,world.conversationKey,history,input,10000,world.canonArchived??[])].filter(Boolean).join('\n\n');
 if(!enabled||world.paused)return {baseline,experimental:baseline,appendix:'',selected:[] as string[],provenance:[] as {tag:string;sourceId:string}[],coverage:'disabled'};
 const p=projectWorld(ledger,world.conversationKey,history,world.canonArchived??[]);
 const player=norm(options.playerSubject);
 const permitted=new Set([player,...(options.publicSubjects??[]).map(norm)]);
 // A public subject is supplied by an explicitly trusted caller, not inferred
 // from a narrative mention. Never promote knowledge, plans or claims.
 const live=p.current.filter(o=>o.state!=='resolved'&&permitted.has(norm(o.entityId))&&!p.conflicts.some(c=>c.entityId===o.entityId&&c.kind===o.kind&&norm(c.key)===norm(o.key)));
 const location=live.filter(o=>o.kind==='location'&&norm(o.entityId)===player&&['location','current-location','venue'].includes(norm(o.key))).sort((a,b)=>b.position-a.position)[0];
 const rules=live.filter(o=>o.kind==='rule');
 const facts=live.filter(o=>['research','inventory','goal','thread','faction'].includes(o.kind)&&allowedKeys.has(norm(o.key))&&o.kind!=='thread');
 // The panel may contain stale state. Prefer absence to resurrecting a closed
 // threat. Location and rule fallback only before there is any source history.
 const hasHistory=history.some(m=>m.role==='model'||m.role==='user');
 const scratch:Worldline={...world,location:location?.value??(hasHistory?'':world.location),worldRules:rules.length?rules.map(x=>x.value).join('。'):hasHistory?'':world.worldRules,goldenFingerRule:hasHistory?'':world.goldenFingerRule,questProgress:'',facts:facts.map(o=>o.value),inventory:[],threads:[],npcs:[]};
 const adapted=adaptWorldline(scratch,input,options);
 const selection=selectNarrative(adapted.context);
 const appendix=selection.suggestions.length?formatNarrativeSuggestions(selection):'';
 const provenance: {tag:string;sourceId:string}[]=[];
 const link=(o:ProjectedObservation|undefined,tag:string)=>{if(o)provenance.push({tag,sourceId:o.sourceId});};
 for(const e of adapted.evidence){
  if(e.source==='location')link(location,e.tag);
  if(e.source==='worldRules')for(const o of rules.filter(x=>x.value.includes(e.excerpt)))link(o,e.tag);
  const m=/^facts:(\d+)$/.exec(e.source);if(m)link(facts[Number(m[1])],e.tag);
 }
 return {baseline,experimental:appendix?baseline+'\n\n'+appendix:baseline,appendix,selected:selection.suggestions.map(s=>s.id),provenance,coverage:hasHistory?(p.processed||p.partial?'source-projected':'missing-source-observations'):'opening-panel-only'};
}
