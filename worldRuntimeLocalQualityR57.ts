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

/** Detect substantially reused narrative passages over a bounded history.
 * High 8-character shingle overlap within paragraphs; ordinary dialogue
 * quotation and short repeated motifs are excluded. Not semantic scoring. */
export function localLongPassageRepetition(reply:string,history:readonly string[],player:string){
 if(deliberateReplay(player))return false;
 const clean=(s:string)=>normalizeReplySurfaceForComparison(s.replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu,' '));
 const paragraphs=reply.slice(0,40000).split(/\n\s*\n/).map(clean).filter(p=>p.length>=50);
 const grams=(s:string)=>{const out=new Set<string>();for(let i=0;i+8<=s.length;i++)out.add(s.slice(i,i+8));return out;};
 const blocks=paragraphs.map(p=>({length:p.length,grams:grams(p)})),total=clean(reply).length;
 return history.slice(-32).some(old=>{
  const previous=grams(clean(old.slice(0,40000)));let hits=0,coverage=0;
  for(const b of blocks){let count=0;for(const g of b.grams)if(previous.has(g))count++;
   if(count>=35&&count/b.grams.size>=.60){hits+=count;coverage+=b.length;}
  }
  return hits>=75&&coverage>=total*.25;
 });
}
