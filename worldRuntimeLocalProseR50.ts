/** Local narration contract. No mandatory markup or fixed player frame.
 * Facts and time remain from the engine; prose is model-authored. */
export function localNovelContext(context:string){
 const marker='【本輪玩家／世界分離模式：R43】';
 const i=context.indexOf(marker);
 if(i<0)return context+'\n\n請寫連貫的小說正文，以具體場面、人物反應、對話與自然細節呈現結果。不要逐項複述引擎清單，不要輸出程式標籤。篇幅隨場面需要，自然充實，不刻意拖延。';
 return context.slice(0,i).trim()+'\n\n【敘事安排】本輪玩家只休息。請以小說正文描寫休息的自然經過，不替玩家作任何新決定，不增加付款、住宿承諾、工作、對話或行程。若本輪有新完成的可見 NPC 事件，從中選擇有內容的事件，以自然的獨立場景展開，寫出人物自己的行動、反應、技藝與對話；不把玩家帶入，也不令玩家自動知道。可交錯場景或順敘，不限固定開頭、標籤或格式。讓讀者看到實際成果而非報告摘要。有豐富內容時可寫數百字以上，無事件時自然描寫安靜休息，不憑空增加任務。只輸出小說正文。';
}
