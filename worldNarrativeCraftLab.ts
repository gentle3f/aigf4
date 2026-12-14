/** Experimental opt-in only. No storage, runtime wiring or hidden injection.
 * R19 exact tested brief, not a new untested rewrite. */
import type {Worldline2PromptParts} from './worldline2Prompt.js';
export const NARRATIVE_CRAFT_R19=[
 '精彩來自具體場面、人物性格、意外但合理的機會、獨立角色動機及值得期待的變化。能直接演出的事情不要只轉述。',
 '世界比主角目前的職業與主線更大。新機遇可以完全獨立：好運、景觀、生物、人物、技藝、享受、公開成就或冒險；不要把每個新人物與既有反派、同一謎團或職業硬連上。',
 '當場能給的回報就給。一次相遇可以完整、一次競爭可以有勝負、一次幸運可以沒有代價。只有真的值得期待且需要時間的事才留長線；不要用新的謎團替代每個答案。',
 '有敵對者時給他獨立目的、手段及可見行為。強弱按既有實力，弱敵可以直接失敗，並非人人都有靠山。非敵對角色也有自己的生活。',
 '不是每回合都需要新事件。玩家休息時寫出享受，工作時寫具體進展，成果成熟時給實際效果與他人反應。讓玩家可以不理會機遇而故事仍自然。'
].join('\n');

export const CRAFT_APPENDIX='【創作原理】\n'+NARRATIVE_CRAFT_R19;
export function withNarrativeCraft(parts:Worldline2PromptParts,enabled:boolean,paused=false):Worldline2PromptParts{
 if(!enabled||paused||!parts.fixed.trim()||parts.fixed.includes(CRAFT_APPENDIX))return parts;
 return {...parts,fixed:parts.fixed+'\n\n'+CRAFT_APPENDIX};
}
