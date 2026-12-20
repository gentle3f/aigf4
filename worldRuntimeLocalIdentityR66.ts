/** R66: source-linked stable character anchors. No inferred identity from
 * names, ambiguous pronouns, or unconfirmed assistant invention. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import {bibleRoster,validateLocalBible,type LocalBible} from './worldRuntimeLocalBibleR60.js';
import {getWorldline,WORLDLINE_SETTING_KEY} from './worldline.js';
import {projectWorld,WORLD_LEDGER_KEY} from './worldLedger.js';
import {localSources} from './worldRuntimeLocalMemoryR57.js';
const escape=(x:string)=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const gender=(x:string):'male'|'female'|undefined=>/^(?:男|男性|男子|男人|male|他)$/iu.test(x.trim())?'male':/^(?:女|女性|女子|女人|female|她)$/iu.test(x.trim())?'female':undefined;
export type Anchor={name:string;gender?:'male'|'female';source:string;appearance?:string;identity?:string};
export function stableAnchors(n:Native,bible:LocalBible|undefined):Anchor[]{
 const b=validateLocalBible(bible,n),w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key)!;
 const sources=localSources(n),ledger=projectWorld(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,sources,w.canonArchived);
 const roles=new Map(sources.map(s=>[s.id,s.role]));
 return bibleRoster(n).map(a=>{
  const notes=b.characters[a.id]??{},row:Anchor={name:a.name,source:'未確認'};
  const g=gender(notes['性別及稱謂']??'');if(g){row.gender=g;row.source='作者確認設定';}
  if(notes['外貌與身體特徵'])row.appearance=notes['外貌與身體特徵'];
  if(notes['固定身份及能力'])row.identity=notes['固定身份及能力'];
  // Only direct, unambiguous user statements; not questions or requests.
  const re=new RegExp('^(?:設定[：:]\\s*|更正[：:]\\s*)?'+escape(a.name)+'(?:的性別是|性別[：:]|是)(男性|女性|男子|女子|男人|女人|男|女)[。！!\\s]*$','u');
  for(const src of sources){if(src.role!=='user')continue;for(const line of (src.content.text??'').split(/\n|；/u)){const m=line.trim().match(re);if(m){row.gender=gender(m[1]);row.source='玩家原文 '+src.id;}}}
  const evidence=ledger.current.filter(o=>o.entityId===a.name.normalize('NFKC').toLowerCase()&&o.kind==='identity'&&roles.get(o.sourceId)==='user'&&o.state==='correction'&&/^(gender|sex|性別)$/iu.test(o.key)&&gender(o.value)&&re.test(o.quote.trim())).at(-1);
  if(evidence&&row.source==='未確認'){row.gender=gender(evidence.value);row.source='玩家更正 '+evidence.sourceId;}
  return row;
 });
}
export function compileAnchors(rows:Anchor[],query:string,recent:string,only?:string){
 const selected=rows.filter(a=>only?a.name===only:query.includes(a.name)||recent.includes(a.name)).slice(0,6);
 if(!selected.length)return '';
 return ['【人物連貫性】只使用已確認身份；性別未知時用姓名或省略主語。可自然創作未定義的日常及外貌細節，但不可無因改變既有身份、能力或身體狀況。不要把新猜測當作既有歷史。',...selected.map(a=>a.name+'｜性別：'+(a.gender==='male'?'男，使用他':a.gender==='female'?'女，使用她':'未確認')+(a.appearance?'；外貌與身體特徵：'+a.appearance:'')+(a.identity?'；身份及能力：'+a.identity:''))].join('\n');
}
/** Narrow syntactic check only: an explicitly named actor directly assigned
 * a contrary gender. No global pronoun replacement or inference. */
export function identityIssue(text:string,rows:Anchor[]){
 const outside=text.replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu,' ');
 for(const a of rows){if(!a.gender)continue;
  const wrong=a.gender==='male'?'她':'他',noun=a.gender==='male'?'女性|女子|女人':'男性|男子|男人';
  if(new RegExp(escape(a.name)+'(?:，|、|。|[：:]|\\s){0,3}(?:'+wrong+'(?:正|的|便|將|拿|坐|站|說|説|道|抬|低|伸|轉|走|看|望)|(?:是|原來是|身為)(?:一名|一個)?(?:'+noun+'))','u').test(outside))return a.name+' 的已確認性別出現直接矛盾';
 }
 return '';
}

/** Scoped one-speaker scene only. Catch persistent contradictory pronouns
 * outside dialogue when there is no other named character in the passage.
 * Do not replace pronouns, or guess the identity of an ambiguous person. */
export function scopedIdentityIssue(text:string,rows:Anchor[],name:string){
 const a=rows.find(x=>x.name===name);if(!a?.gender)return '';
 const outside=text.replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu,' ');
 if(!outside.includes(name)||rows.some(x=>x.name!==name&&outside.includes(x.name)))return '';
 const wrong=a.gender==='female'?'他':'她',right=a.gender==='female'?'她':'他';
 const count=(x:string)=>[...outside.matchAll(new RegExp('(?:^|[。！？；，\\n])\\s*'+x+'(?:沒有|沒|不|的|將|拿|坐|站|說|説|道|抬|低|伸|轉|走|看|望|靠|輕|放|把|又|仍|便|正|也)','gu'))].length;
 return count(wrong)>=2&&count(right)===0?name+' 的連續敘事代詞與已確認身份矛盾':'';
}
