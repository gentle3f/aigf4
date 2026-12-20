/** R72 protect ongoing player work without imposing a fixed prose style.
 * Only direct ongoing research/work requests and a terminal put-away
 * action; ambiguous movements and explicit stopping are allowed. */
export function ongoingFocusRequested(player:string){
 const q=player.replace(/「[^」]*」|『[^』]*』/gu,' ');
 if(!/(?:繼續|接着|接著|再|逐項|逐步|慢慢)[^。！？\n]{0,24}(?:研究|觀察|實驗|檢查|分析|測試|推導|比較|工作|製作)|(?:研究|觀察|實驗|檢查|分析|測試|推導|比較|工作|製作)[^。！？\n]{0,24}(?:慢慢來|逐項|逐步|繼續|先不作結論)/u.test(q))return false;
 if(/(?:停止|結束|暫停|不再|放棄|完成後|做完|放下|放回|收起|離開|休息|轉場|交給)/u.test(q))return false;
 return true;
}
export function ongoingFocusIssue(player:string,reply:string){
 if(!ongoingFocusRequested(player))return '';
 const parts=reply.trim().split(/\n\s*\n/u),last=parts.slice(-2).join('\n').replace(/「[^」]*」|『[^』]*』/gu,' ');
 // An environmental verb ("光線繼續照着") does not mean the player
 // continued working. Check the clause following the final placement.
 const placements=[...last.matchAll(/(?:你|妳|我)(?:把|將)[^。！？\n]{1,55}(?:放回|收回|收起|收好|擱回|擱下|放下)[^。！？\n]{0,40}/gu)];
 const m=placements.at(-1);
 if(!m)return '';
 const clause=m[0],after=last.slice((m.index??0)+clause.length);
 if(/(?:以便|方便|為了|好讓|準備|暫時|先放|換個角度|再次|重新|下一步)(?:[^。！？\n]{0,24})/u.test(clause))return '';
 if(/(?:你|妳|我)(?:又|仍|再|正|便|接着|接著|繼續)?[^。！？\n]{0,12}(?:研究|觀察|比較|檢查|分析|測試|仔細看|細看|拿起|取起|記錄|量度|測量)/u.test(after))return '';
 return '玩家仍在研究，候選段落卻擅自收起或放回研究物件';
}
export const ongoingFocusBrief='【目前進行中的工作】玩家要求繼續而非結束。直接延續眼前觀察、比較、推理或尚未完成的具體步驟。可以沒有新發現，不必製造結果。若物件仍在研究，結尾保持觀察或工作進行中；不要用收起物件、放回原處、宣告研究完結或環境氣氛收尾來代玩家決定停止。暫時移動或放置物件以便繼續觀察則可以。';
