/** R70 conservative provenance screen. Detect explicit invented past
 * acquisition of a concrete report, not speculation or ordinary lore.
 * The heuristic is intentionally narrow; not a semantic proof. */
const normalize=(s:string)=>s.normalize('NFKC').replace(/説/g,'說').replace(/閲/g,'閱').replace(/[\p{P}\p{S}\s]/gu,'');
const priorSource=/(?:前[一二兩三四五六七八九十幾數\d]+[天日]|昨天|昨日|昨晚|早前|先前|之前|早些時候|上[個一二三幾]?(?:星期|禮拜|月)|不久前|最近|剛才|剛剛)[^。！？\n「」]{0,65}(?:聽說|聽聞|聽到|通知說|通知我|收到(?:消息|通知|報告)|接到(?:消息|通知|報告)|看過(?:公告|報告)|得知|有人告訴)/u;
export function unsupportedSourceIssue(text:string,evidence:readonly string[]){
 const clean=text.replace(/説/g,'說').replace(/閲/g,'閱');
 for(const m of clean.matchAll(new RegExp(priorSource.source,'gu'))){
  // Negated acquisition and hypothetical reports are not claims to know.
  if(/(?:沒有|並未|未曾|不曾|尚未|沒|未有|不確定是否|假如|如果|若|要是|是否)[^。！？\n]{0,20}(?:聽說|聽聞|聽到|收到|接到|看過|得知|通知)/u.test(m[0]))continue;
  const phrase=normalize(m[0]);
  if(phrase.length<5)continue;
  // Directly attested source phrasing can pass; merely knowing a topic
  // does not establish that a particular past conversation took place.
  const tail=clean.slice((m.index??0)+m[0].length).split(/[。！？；\n」]/u)[0],payload=normalize(tail);
  if(!evidence.some(e=>{const v=normalize(e);return v.includes(phrase)&&(payload.length<4||v.includes(payload));}))return '人物聲稱曾接收未有依據的消息';
 }
 return '';
}
