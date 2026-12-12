/** Source-linked continuity signals; no model call, no fabricated observations.
 * The player's explicit out-of-story corrections survive even if extraction
 * returns an empty batch. Original history is never rewritten.
 */
import type {WorldSource} from './worldOs.js';
export type PlayerCorrection={sourceId:string;position:number;text:string;};
const correctionCue=/(?:^\s*(?:更正|修正|糾正|校訂|正史|設定更正)\s*[:：]|(?:你|旁白|時間線|時間軸|設定|記憶)(?:又|好像|好似|已經|搞|弄|記|講|寫|說|説|係|是){0,5}(?:錯|亂|忘記|唔記得)|(?:怎麼|為什麼|點解|做咩)又.{1,40}(?:已經|明明|過了|過咗|完成|兩次|三次)|(?:明明|之前|前[一二三四五六七八九十兩幾\d]+[天日輪回]|早就).{0,30}(?:才|先|已經|已完成|不是|唔係)|(?:從來|一向|一直).{0,15}(?:沒有|冇|未曾|不會|唔會).{1,50}|(?:不是|唔係).{1,32}(?:而是|係|才是))/u;
export function playerCorrections(history:readonly WorldSource[]):PlayerCorrection[]{
 const out:PlayerCorrection[]=[];
 for(let i=0;i<history.length;i++){
  const s=history[i];const raw=s.content?.text?.trim()||'';
  if(s.role!=='user'||!s.id||raw.length>600||raw.length<5||raw.startsWith('【世界線開局】')||!correctionCue.test(raw))continue;
  out.push({sourceId:s.id,position:i,text:raw});
 }
 return out;
}
export function correctionContext(history:readonly WorldSource[],query:string,budget=1800):string{
 const rows=playerCorrections(history);if(!rows.length)return '';
 const q=(query+' '+history.slice(-8).map(x=>x.content.text||'').join(' ')).normalize('NFKC').toLowerCase();
 const rank=(s:PlayerCorrection)=>{
  const chars=s.text.normalize('NFKC').toLowerCase().match(/[\p{Script=Han}]{2,}/gu)||[];
  let score=0;for(const phrase of chars)for(let i=0;i+2<=phrase.length;i++)if(q.includes(phrase.slice(i,i+2)))score++;
  return Math.min(score,45);
 };
 const chosen=[...new Map([...rows.slice(-5),...rows.slice().sort((a,b)=>rank(b)-rank(a)||b.position-a.position).slice(0,5)].map(x=>[x.sourceId,x])).values()].sort((a,b)=>b.position-a.position);
 const lines=['PLAYER CORRECTION EVIDENCE — retained verbatim from this branch. These are possible explicit corrections, not new narration. Apply factual corrections over contradicted old summaries; a question alone is not proof. Newer explicit corrections or genuinely established later events may supersede them.'];
 let used=lines[0].length;
 for(const s of chosen){const line='- #'+(s.position+1)+' 玩家：'+s.text;if(used+line.length+1>budget)continue;lines.push(line);used+=line.length+1;}
 return lines.length>1?lines.join('\n'):'';
}
