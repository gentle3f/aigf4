/**
 * Phase 3A. Infer a pacing preference from the player's
 * own statements. Never count dialogue turns as elapsed fictional time.
 * Unknown intent is not consent to skip. No model calls or persistent writes.
 */
export type PacingMode='natural'|'focus'|'advance';
export type PaceIntent={mode:PacingMode;sourceIndex:number;reason:string;explicit:boolean};
type Row={role:string;content:{text?:string}};
const normalized=(text:string)=>text.normalize('NFKC').trim().toLowerCase();
const plain=(text:string)=>normalized(text).replace(/「[^」]*」|『[^』]*』|“[^”]*”|"[^"]*"/gu,' ');
const focusLock=/(?:唔好|不要|別|不必|不用|先不|暫不|不想|未想|咪|先唔好|無需|毋須).{0,12}(?:跳過|快轉|時間跳躍|推進時間|推進主線|打斷|催促|結束研究|轉場)|(?:慢慢來|慢慢嚟|逐步|一步一步|一步步|逐項|逐個|詳細過程|深入研究|繼續深入|繼續研究|繼續實驗|繼續工作|繼續推導|先研究|專心研究|專心工作|想做耐啲|研究耐啲|再做一陣|停留在|停留喺)|\b(?:no time skip|don't skip|do not skip|not yet|take my time|step by step|keep working|continue working|keep researching|continue researching|stay in this scene|slow down|work on this longer)\b/iu;
const negAdvance=/(?:唔好|不要|別|不必|不用|先不|暫不|不想|咪|先唔好|無需|毋須).{0,16}(?:跳過|快轉|推進|轉場|等到|跳到|結束|閉關)|\b(?:don't|do not|not yet|no)\b.{0,20}\b(?:skip|advance|fast.forward|finish|jump)\b/iu;
const skip=/(?:直接|可以|請|就|而家|現在|然後)?\s*(?:跳過|快轉|跳到|時間推進到|將時間推進至|略過等待|等到|等待至|等工程完成|等研究完成|等製作完成|等到完工)|(?:我|現在|而家|接下來|然後)?\s*(?:閉關|休息|等待|修煉|休養|睡).{0,3}(?:[零〇一二兩两三四五六七八九十百千\d]+)\s*(?:個?月|年|日|天|個?小時|週|星期)(?:後|再|才|先|[。！\s]|$)|\b(?:skip ahead|time skip|fast.forward|jump ahead|wait until|skip to|advance time|wait for (?:\d+|one|two|three|a) (?:hours?|days?|weeks?|months?|years?)|seclude myself for)\b/iu;
const maybe=/(?:如果|假如|假設|是否|會唔會|會否|能否|可以嗎|要唔要|要不要|點解|為什麼|為何|還要多久|需要多久|多久|幾耐|需要幾|需時|預計|計劃|打算|考慮|可能|或者|不如|[？?])|\b(?:if|what if|how long|how much time|would|could|should|maybe|might|plan to|thinking of)\b/iu;
const exitFocus=/(?:研究結束|完成研究|停止研究|唔研究住|先唔做|暫停研究|放低研究|離開實驗室|離開工房|轉去|轉做|繼續主線|回到主線|轉場|恢復正常節奏|我做完了|我做完啦|我返去|我返回)|\b(?:resume (?:the )?(?:main story|normal pace)|stop researching|leave the lab|move on to|i am done|i'm done|finish working)\b/iu;
const work=/(?:^|[，。；、\s])(?:我|我們|我哋|咱們)?\s*(?:想|要|想要|打算|繼續|先|開始|準備|試試|嘗試|詳細){0,3}\s*(?:研究|實驗|推導|計算|設計|研發|製造|製作|測試|分析|解構|討論理論|讀書|練習|演算|改良|調校|觀察|檢查|工作)|\b(?:i|we|let's|continue|start|keep)\s+(?:want to\s+|to\s+)?(?:research|experiment|derive|calculate|design|build|test|analy[sz]e|work|study|practice|investigate|examine)\b/iu;
const continuing=/^(?:繼續(?:吧|啦|呀|下去|做|試|講|解釋)?|然後呢|下一步|好|ok|okay|continue|go on|next|try again)[。！!.\s]*$/iu;
export function classifyPlayerPace(text:string,previous:PaceIntent={mode:'natural',sourceIndex:-1,reason:'default',explicit:false},sourceIndex=0):PaceIntent{
 const q=plain(text);
 const make=(mode:PacingMode,reason:string,explicit:boolean):PaceIntent=>({mode,sourceIndex,reason,explicit});
 if(!q)return previous;
 // Detailed work can span a duration without authorizing a montage.
 // Explicit "after I finish, skip" is only a future plan, not immediate consent.
 if(focusLock.test(q)||negAdvance.test(q))return make('focus','player requests detailed scene / rejects time skip',true);
 if(skip.test(q)&&!maybe.test(q)&&!/(?:完成後|做完再|研究完再|等我.{0,20}再|after i finish|once i finish)/iu.test(q))return make('advance','player explicitly requests a time transition',true);
 if(exitFocus.test(q)&&!maybe.test(q))return make('natural','player changes activity or ends focus',true);
 if(work.test(q)&&!/(?:唔|不|別|不要|停止|放棄).{0,5}(?:研究|實驗|工作)|\b(?:don't|stop|not)\s+(?:working|researching|studying)\b/iu.test(q))return make('focus','player is exploring an activity in detail',false);
 // Advance is a one-request permission; never carry it into later turns.
 if(previous.mode==='advance')return make('natural','one-time time transition permission expired',false);
 // Continue and ordinary follow-up dialogue do not terminate a focus session.
 if(previous.mode==='focus')return previous;
 if(continuing.test(q))return previous;
 return make('natural','no clear pacing preference',false);
}
export function derivePlayerPace(history:readonly Row[],latestUser?:string):PaceIntent{
 let result:PaceIntent={mode:'natural',sourceIndex:-1,reason:'default',explicit:false};
 for(let i=0;i<history.length;i++){
  const row=history[i];if(row.role==='user'&&row.content?.text)result=classifyPlayerPace(row.content.text,result,i);
  else if(row.role==='model'&&result.mode==='advance')result={mode:'natural',sourceIndex:i,reason:'time transition request consumed',explicit:false};
 }
 const tail=history.at(-1);
 if(latestUser!==undefined&&!(tail?.role==='user'&&tail.content.text===latestUser))result=classifyPlayerPace(latestUser,result,history.length);
 return result;
}
export type ScenePressure='background'|'discretionary-contact'|'immediate-unavoidable';
export function decidePresentation(pace:PaceIntent,pressure:ScenePressure,confirmedImmediateCause=false){
 if(pressure==='background')return 'offstage' as const;
 if(pressure==='immediate-unavoidable'&&confirmedImmediateCause)return 'in-scene' as const;
 return pace.mode==='focus'?'defer-contact' as const:'optional-contact' as const;
}

/** Advice for the existing narrator, not a second director or a clock write.
 * The latest player action and explicit director overrides take precedence.
 */
export function compilePlayerPace(history:readonly Row[],latestUser?:string):string{
 const pace=derivePlayerPace(history,latestUser?.trim()?latestUser:undefined);
 if(pace.mode==='natural')return '';
 if(pace.mode==='advance')return 'PLAYER PACING — The current player request appears to permit a time transition. Follow its exact scope only (including time domain). Do not infer additional elapsed time, automatic research success, or other player actions. If the wording is ambiguous, keep the current scene.';
 return 'PLAYER PACING — The player appears to be exploring the current activity in detail. Preserve their chosen focus for as many turns as useful; do not compress work, manufacture a deadline, force a new day/scene, or interrupt with discretionary events merely to advance the plot. Narrate concrete progress at their chosen granularity. Existing unavoidable consequences still apply; other actors may act offstage in elapsed story time, not per chat turn. Follow explicit new actions, requested time skips, and director choices immediately; this is a pacing preference, not a restriction on the player.';
}
