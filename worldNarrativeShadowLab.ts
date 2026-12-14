/** Read-only Worldline2 A/B prompt preview. No request, Storage or live writes.
 * Opt-in only. Existing fixed/variable content is preserved byte-for-byte.
 * The caller is responsible for supplying grounded structured context. */
import {composeWorldline2Parts,type Worldline2PromptParts} from './worldline2Prompt.js';
import {selectNarrative,formatNarrativeSuggestions,type Context} from './worldNarrativeRetrievalLab.js';
export function buildNarrativeShadow(base:Worldline2PromptParts,context:Context,enabled=false,budget=1800){
 const original=composeWorldline2Parts(base);
 if(!enabled)return {original,experimental:original,appendix:'',selected:[],sent:false as const};
 const selection=selectNarrative(context);
 const appendix=selection.suggestions.length?formatNarrativeSuggestions(selection,budget):'';
 return {original,experimental:appendix?original+(original?'\n\n':'')+appendix:original,appendix,selected:selection.suggestions.map(s=>s.id),sent:false as const};
}
