import {normalizeHongKongTraditional} from './traditionalChinese.js';
import {normalizeReplySurfaceForComparison,commonPrefixLength,repliesAreTooSimilar} from './chatReplyRules.js';
/** Preserve exact established proper names when the language converter
 * changes a surname or another character. Ambiguous aliases are not mapped. */
export function normalizeLocalProse(raw:string,names:readonly string[]){
 let text=normalizeHongKongTraditional(raw);
 const by=new Map<string,Set<string>>();
 for(const name of names){if(name.length<2||name.length>80)continue;const normalized=normalizeHongKongTraditional(name);const values=by.get(normalized)??new Set<string>();values.add(name);by.set(normalized,values);}
 const replacements=[...by].filter(([key,v])=>v.size===1&&key!==[...v][0]).sort(([a],[b])=>b.length-a.length);
 if(!replacements.length)return text;
 const map=new Map(replacements.map(([k,v])=>[k,[...v][0]]));
 const regex=new RegExp(replacements.map(([k])=>k.replace(/[.*+?^$()|[\]\\]/g,'\\$&')).join('|'),'gu');
 return text.replace(regex,m=>map.get(m)!);
}
const deliberateReplay=(player:string)=>/(?:重複(?:上|剛|之前)|原文再|逐字(?:重|複)|再說一次|再講一次|重寫上一段|重新演繹上一段|repeat (?:the|your|that)|verbatim)/iu.test(player);
export function localProseRepetition(reply:string,recent:readonly string[],player:string){
 if(deliberateReplay(player))return false;
 const v=normalizeReplySurfaceForComparison(reply);
 for(const old of recent){const w=normalizeReplySurfaceForComparison(old);if(repliesAreTooSimilar(reply,old))return true;
  // Only reject strong evidence of replay, not repeated names, quotes or motifs.
  if(Math.min(v.length,w.length)>=100&&commonPrefixLength(v,w)>=100)return true;
  const a=new Set<string>(),b=new Set<string>();
  for(let i=0;i+12<=v.length;i+=3)a.add(v.slice(i,i+12));
  // Offset independent matching avoids false negatives after inserted text.
  for(let i=0;i+12<=w.length;i++)if(a.has(w.slice(i,i+12)))b.add(w.slice(i,i+12));
  if(a.size>=40&&b.size/a.size>=.72)return true;
 }
 return false;
}
