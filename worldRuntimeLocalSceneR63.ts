/** R63: deterministic scene selection, no extra model request.
 * The completed-event delta is authoritative; old events are recall only. */
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import type {PreparedTurn} from './worldRuntimeBridgeLab.js';
import {visibleEvents} from './worldRuntimeBridgeLab.js';
import {exclusiveRest} from './worldRuntimeRestR43.js';
export function sceneDelta(s:Snapshot,prep:PreparedTurn){
 const prior=new Set(visibleEvents(s.world,prep.input.scene).map(e=>e.id));
 return prep.visible.filter(e=>!prior.has(e.id)).map(e=>{
  const index=Number(e.id.split(':').at(-1)),o=prep.next.loop.lab.outcomes[index];
  return {...e,actor:o?s.meta.actorNames[o.actorId]??'':'',place:s.meta.scenes.find(x=>x.id===e.scene)?.title??e.scene};
 });
}
export function restOnly(player:string){
 if(exclusiveRest(player))return true;
 // A narrow additional form: explicit time + staying to rest + optional
 // negative instructions. Never classify a mixed positive action as rest.
 const clauses=player.trim().split(/[，。！？；,!?;\n]+/u).map(x=>x.trim()).filter(Boolean);
 const time=/^(?:時間推進|直接過)\s*[0-9一二兩三四五六七八九十]+\s*(?:個)?(?:小時|鐘|天|日)$/u;
 const rest=/^(?:我)?(?:只|繼續|仍然)?(?:留在|待在|留喺)(?:[^，。！？；,!?;\n]{1,24}?)(?:休息|睡覺|瞓覺)$/u;
 const deny=/^(?:不|不要|唔好|別)(?:替我|代我|幫我)(?:付款|登記|報名|簽約|承諾)(?:或(?:付款|登記|報名|簽約|承諾))*$/u;
 const staying=(x:string)=>rest.test(x)&&!/(?:研究|工作|購買|聊天|練習|製作|調查|付款|登記|先去|然後|之後|後再|再去|不想|不要)/u.test(x);
 return clauses.some(staying)&&clauses.every(x=>time.test(x)||staying(x)||deny.test(x));
}
export function localSceneContext(s:Snapshot,prep:PreparedTurn,player:string,legacy:string){
 const fresh=sceneDelta(s,prep),rest=restOnly(player),scene=s.meta.scenes.find(x=>x.id===prep.input.scene)?.title??prep.input.scene;
 // Keep explicit resolved player operations, but not lengthy old-event lists.
 const operations=legacy.split('\n').filter(l=>l.startsWith('【本輪玩家實際操作結果】')||l.startsWith('【引擎判定】')||l.startsWith('【當地可接觸操作】'));
 const lines=['【本輪場景工作單】','虛構時間 T'+s.world.loop.lab.tick+' → T'+prep.next.loop.lab.tick+'；場景：'+scene+'。',
  prep.input.elapsed===0?'時間不變；只寫對話、細微操作和當下觀察，不完成需時的工作。':'只經過 '+prep.input.elapsed+' 小時，不額外跳時。',
  rest?'玩家只留在原地休息。可自然寫睡眠、休息與感官，不代玩家取物、研究、外出、付款、登記或作新選擇。':'直接回應最新玩家行動。研究時寫新觀察、實物示範、比較或具體限制；停下時立即轉向玩家指定的活動。不要替玩家作未授權的行動、答覆或承諾。',
  '沿用前文敘事人稱、已確認姓名、性別及能力。角色對話自然、有各自態度；不確定的技術或歷史可由角色承認不確定，勿把推測寫成定論。',
  '已接受時間紀錄：'+(s.world.receipts.slice(-8).map(r=>'T'+r.at).join('、')||'接駁基準 T0')+'。舊公告相對日期按當時時間計算，不重新倒數。',
  ...operations,
  ...(fresh.length?['【本輪新發生的客觀事件】（不是玩家親歷或已知；只描寫真正完成的結果）',...fresh.slice(0,12).map(e=>'- T'+e.at+'｜'+e.place+'｜'+(e.actor||'NPC')+'：'+e.description),rest?'除非玩家或導演明確要求只看玩家視角，本輪選一項新事件，以獨立地點鏡頭呈現具體成果或人物反應；不要只寫聲音及氣氛。':'優先完成玩家場景；新事件如不相關，可留作背景，不強迫玩家接觸。']:['本輪沒有新的可見引擎成果。不要為了熱鬧重演舊成果或製造危機。']),
  '已完成的舊事件只作背景，不重演。讀者可看到獨立鏡頭，但角色只知道其有可信渠道接觸的資訊。只輸出自然連貫小說正文，不輸出工作單或事件標籤。'];
 return lines.join('\n');
}
