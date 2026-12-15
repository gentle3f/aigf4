/** R64 experimental split narration. No state writes or hidden retries. */
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import type {PreparedTurn} from './worldRuntimeBridgeLab.js';
import {sceneDelta,restOnly} from './worldRuntimeLocalSceneR63.js';
export type Cutaway=ReturnType<typeof sceneDelta>[number];
export function selectCutaway(s:Snapshot,prep:PreparedTurn,player:string):Cutaway[]{
 if(!restOnly(player)||prep.input.elapsed<=0)return [];
 const rows=sceneDelta(s,prep).filter(x=>x.actor&&x.result==='completed'&&x.at>s.world.loop.lab.tick);
 const last=rows.at(-1);return last?rows.filter(x=>x.actor===last.actor&&x.scene===last.scene).slice(-3):[];
}
export function splitNpcContext(s:Snapshot,prep:PreparedTurn,player:string){
 const rows=selectCutaway(s,prep,player);if(!rows.length)throw Error('LOCAL_SPLIT_NO_EVENT');
 return ['【獨立人物場景】只寫以下已完成事件的獨立鏡頭；主角不在場、不知道、不參與。不要描寫主角、其他地點或未完成任務。',
 '時間區間 T'+s.world.loop.lab.tick+' → T'+prep.next.loop.lab.tick+'；事件地點：'+rows[0].place+'；執行者：'+rows[0].actor+'。',
 ...rows.map(e=>'T'+e.at+'：'+e.description),
 '至少明確寫出最後一項成果已經完成，以具體動作、實物、角色選擇或自然對話展現；不要停在準備、聲音或氣氛。前文的舊成果不得重演。使用第三人稱，人物性別不確定時使用姓名或省略主語。避免例行的光線、氣味開場；由人物當下的選擇、具體成果或有內容的對話切入。不要為了增加戲劇性虛構爭執。不要另寫數字時間、時辰、晨昏轉換或未經確認的工序耗時；時間由引擎記錄。不把未完成的半成品當完成品，不新增成交、價格或他人承諾。只寫小說正文，不輸出事件標籤、標題或解說。'].join('\n');
}
export function restFrameRequest(location:string,elapsed:number,view:'second'|'third',name:string){
 return [{role:'system' as const,content:'你是繁體中文小說作者。此處只描寫玩家已明確要求的原地休息，以自然、有細節的短段落承接。只用所給位置及時間長度，不推斷晨昏、天氣、曾經相遇、持有的物品、夢中預兆或其他人物；不得代玩家工作、修煉、取物、說話、付款、外出、作新選擇。可以描寫睡眠、呼吸、舒適度和普通感官，不虛構重要狀態。休息無須寫成長篇：避免反覆用意識沉入靜謐、疲憊消散、風聲與窗簾堆砌篇幅。'+(view==='second'?'用第二人稱「你」。':'用第三人稱 '+name+'。')+' 約100至250字，純正文，不寫其他鏡頭。不寫任何數字時間或時辰、晨昏變化；程式會標示確切休息時間。'}, {role:'user' as const,content:JSON.stringify({location,elapsedHours:elapsed,action:'原地休息'})}];
}
export function inferRestView(last:string,name:string):'second'|'third'{
 const outside=last.split('\n\n——\n\n')[0].replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu,'');
 if(name.length>=2&&outside.includes(name)&&!/(?:你|妳)/u.test(outside))return 'third';
 return 'second';
}
const forbidden=/<[^>]+>|【[^】]+】/u;
const outsideQuotes=(s:string)=>s.replace(/「[^」]*」|『[^』]*』|“[^”]*”/gu,'');
export const hasUnboundClockClaim=(text:string)=>/(?:[0-9０-９零〇一二兩两三四五六七八九十百千幾半數]+\s*(?:個|多|餘)?\s*(?:小時|時辰|鐘頭|分鐘|天|日|夜|刻鐘|個鐘)|翌日|次日|翌晨|第二天|隔天|天亮|天黑|天色(?:已|漸|轉)?(?:暗|亮)|晨光|暮色|夜幕|昨夜|昨日)/u.test(text);
export function validateRestFrame(text:string,npcNames:readonly string[],inventory:readonly string[]){
 if(text.length<40||text.length>1000||hasUnboundClockClaim(text)||forbidden.test(text)||/[「」『』“”]/u.test(text)||[...npcNames,...inventory].some(x=>x.length>=2&&text.includes(x)))return false;
 // Deliberately conservative lexical screen; not a semantic proof.
 return !/(?:修煉|修行|丹田|運功|冥想|研究|筆記|付款|報名|簽約|購買|邀請|想起|回想|昨日|昨夜|翌日|第二天|離開|走出|取出|拿出|掏出|會面|交談|遞給|贈送|約定)/u.test(text);
}
export function npcFrameIssue(text:string,actor:string,playerLabels:readonly string[]){
 if(text.length<80||text.length>5000)return '篇幅不符合場景';
 if(!text.includes(actor))return '缺少實際執行者姓名';
 if(hasUnboundClockClaim(text))return '出現未經引擎確認的時間長度或晨昏';
 if(forbidden.test(text))return '含有非小說標記';
 if(/(?:玩家|主角)/u.test(text)||playerLabels.some(x=>x.length>=2&&text.includes(x))||/(?:你|妳|您)/u.test(outsideQuotes(text)))return '引入玩家或玩家視角';
 if(/[「」『』“”]/u.test(outsideQuotes(text)))return '對話引號未配對';
 return '';
}
export function validateNpcFrame(text:string,actor:string,playerLabels:readonly string[]){return !npcFrameIssue(text,actor,playerLabels);}
export function fallbackRestFrame(_elapsed:number,subject:string){return subject+'留在原地休息，沒有安排其他行動。';}
export const withRestDuration=(text:string,elapsed:number)=>text+'\n\n休息的 '+elapsed+' 小時已過。';
