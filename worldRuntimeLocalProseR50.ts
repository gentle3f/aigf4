/** Local-only prose projection: distinguish the reader's view from the
 * character's knowledge, and continue the latest action rather than replay. */
export function localNovelContext(context:string){
 const marker='【本輪玩家／世界分離模式：R43】',i=context.indexOf(marker);
 const base=(i<0?context:context.slice(0,i)).trim();
 const guidance=[
 '【敘事視角】玩家的行動、讀者看到的場景、玩家實際掌握的資訊是三件不同的事。正文明確分隔不同地點的鏡頭；讀者可知道公開或當地可接觸的事件，但玩家只在可信消息渠道建立後才知道。切換鏡頭不代表玩家移動。',
 '【本輪增量】從上一段的結尾接續，以最新玩家行動為首要依據。研究或工作就寫該工作的具體新觀察、步驟、結果或限制；停止工作就轉向指定的下一個行動。不可重新演出已完成的動作、重複上一段開場、把環境描寫當成工作進展。時間不變亦可有細微進展。',
 '【世界鏡頭】若本輪有新完成的可見引擎事件，可選一至數個有內容的事件，寫成真正發生於其地點的獨立場景，呈現 NPC 的技藝、成果和自然反應，不必安排玩家碰見他們。舊事件只可作歷史背景；沒有新事件不必硬插鏡頭。不要因展示世界而中斷玩家的工作。',
 '只輸出連貫小說正文，篇幅按場面所需；不逐項複述引擎清單，不輸出程式標籤。'
 ];
 if(i>=0)guidance.unshift('玩家本輪只休息：自然描寫已授權的休息經過，不增加付款、住宿承諾、工作、對話或行程；有合適新完成的 NPC 事件時，優先以獨立鏡頭呈現至少一個實際成果。');
 return base+'\n\n'+guidance.join('\n');
}
