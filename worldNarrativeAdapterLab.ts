/** R7: conservative, read-only adapter from native Worldline state.
 * Heuristics are advisory retrieval features, never a canon update.
 * Unknown elapsed time remains zero; timestamps are not story time.
 * NPC registry entries do not establish presence; narrator-only threads
 * are not copied into creative hints without player-facing evidence. */
import type {Worldline} from './worldline.js';
import {type Context,type Intent,type Tone} from './worldNarrativeRetrievalLab.js';
import {buildNarrativeShadow} from './worldNarrativeShadowLab.js';
import type {Worldline2PromptParts} from './worldline2Prompt.js';
type Evidence={tag:string;source:string;excerpt:string};
export type AdapterOptions={
 elapsed?:number;
 // Trusted scene/presence observations may be supplied by an eventual state extractor.
 presentNpcIds?:readonly string[];
 visibleThreadLabels?:readonly string[];
 recentUsed?:readonly string[];
 preferredTones?:readonly Tone[];
};
export type Adapted={context:Context;evidence:readonly Evidence[];uncertainties:readonly string[]};
const plain=(s:unknown)=>typeof s==='string'?s.trim():'';
const list=(v:unknown):string[]=>Array.isArray(v)?v.filter((s):s is string=>typeof s==='string').map(s=>s.trim()).filter(Boolean):[];
const clauses=(s:string)=>s.split(/[。！？；;!?\n，,]+/u).map(x=>x.trim()).filter(Boolean);
const neg=/不想|不要|唔想|唔好|不必|無須|無需|毋須|未有|尚未|未曾|沒有|并非|並非|不是|唔係|不存在|禁止|不能|無法|无法|不會|不准|不可|no\s|not\s|never\s|without\s|don't\s|do not\s/iu;
const hypothetical=/如果|假如|假設|假设|要是|倘若|可能|或許|也許|傳聞|传闻|聽說|听说|據說|据说|未知|未確認|未确认|尚待|待查|是否|會否|能否|maybe|perhaps|hypothetical|rumou?r|whether|\bif\b|\bmight\b|\bmay\b|\bwould\b/iu;
const undisclosed=/^(?:幕後|幕后|旁白私有|隱藏真相|隐藏真相|玩家未知|未公開|未公开|secret|hidden)\s*[:：]/iu;
const positive=(s:string,re:RegExp)=>undisclosed.test(s)?undefined:clauses(s).find(x=>re.test(x)&&!neg.test(x)&&!hypothetical.test(x)&&!undisclosed.test(x));
const norm=(s:string)=>s.normalize('NFKC').toLowerCase();
const textRules:readonly [string,RegExp][]=[
 ['magic',/靈力|灵力|法術|法术|魔法|法器|仙術|仙术|真氣|真气|魔力|spellcasting|\bmagic\b|\bmana\b/iu],
 ['advanced-tech',/星際|星际|太空船|星艦|星舰|量子裝置|量子装置|超光速|機甲|机甲|星港|starship|faster.than.light/iu],
 ['special-biology',/靈獸|灵兽|御獸|御兽|異獸|异兽|魔獸|魔兽|契約生物|契约生物|異種生物|异种生物|magical creatures|beast taming/iu],
 ['anomaly',/秘境|異常現象|异常现象|異空間|异空间|超自然|空間裂縫|空间裂缝|異界通道|异界通道|supernatural|anomalous/iu],
 ['trade',/商會|商会|坊市|交易|拍賣|拍卖|市場|市场|商業|商业|trade|market|auction/iu],
 ['competition',/大比|競賽|竞赛|比武|比賽|比赛|考核|tournament|competition/iu],
 ['institutions',/宗門|宗门|學院|学院|商會|商会|朝廷|議會|议会|公會|公会|公司|門派|门派|council|guild|academy|corporation/iu],
 ['history',/歷史|历史|古代|遺跡|遗迹|文物|舊時代|旧时代|古籍|historical|ancient|archive/iu],
];
const venueRules:readonly [string,RegExp][]=[
 ['market',/坊市|市集|商場|商场|市場|市场|商店|古玩店|錶行|表行|集市|market|shop|mall/iu],
 ['auction',/拍賣|拍卖|auction/iu],
 ['collection',/收藏館|收藏馆|博物館|博物馆|古玩|藏品|museum|collection/iu],
 ['arena',/擂台|擂臺|賽場|赛场|比武場|比武场|競技場|竞技场|球場|球场|arena|stadium/iu],
 ['academy',/學院|学院|學校|学校|宗門|宗门|藏經樓|藏经楼|academy|school/iu],
 ['council',/議事|议事|議會|议会|朝堂|董事會|董事会|會議室|会议室|council|boardroom/iu],
 ['archive',/圖書館|图书馆|檔案館|档案馆|藏書|藏书|藏經樓|藏经楼|library|archive/iu],
 ['ruins',/遺跡|遗迹|廢墟|废墟|秘境|古墓|ruins/iu],
 ['nature',/森林|山谷|山林|園林|园林|草原|海岸|山脈|山脉|動物園|动物园|forest|valley|coast/iu],
 ['travel',/旅館|旅馆|客棧|客栈|港口|航船|車站|车站|機場|机场|旅途|船上|airport|station|harbou?r|hotel/iu],
 ['work',/工坊|工作室|實驗室|实验室|煉器室|炼器室|辦公室|办公室|研究室|書房|书房|閉關室|闭关室|workshop|laboratory|office|lab\b/iu],
 ['home',/住所|家中|家裡|家里|宅邸|洞府|私人庭院|寢室|寝室|客廳|客厅|臥室|卧室|home|residence/iu],
 ['leisure',/咖啡|茶館|茶馆|茶舍|餐廳|餐厅|酒樓|酒楼|劇院|剧院|溫泉|温泉|度假|公園|公园|cafe|café|restaurant|theatre|park/iu],
 ['public',/坊市|市集|市場|市场|商場|商场|大街|街道|廣場|广场|公開|公开|宴會|宴会|拍賣|拍卖|劇院|剧院|公園|公园|public|plaza|market|street/iu],
];
const intentRules:readonly [Intent,RegExp][]=[
 ['rest',/休息|放假|度假|享受|瞓覺|睡覺|睡觉|放鬆|放松|hea\b|\brest\b|\brelax\b|\bvacation\b/iu],
 ['work',/閉關|闭关|煉器|炼器|煉丹|炼丹|修煉|修炼|修行|練習|练习|研究|實驗|实验|製作|制作|寫作|写作|工作|做嘢|work\b|research\b|practice\b|train\b|craft\b/iu],
 ['investigate',/調查|调查|查證|查证|追查|解謎|解谜|推理|搜證|搜证|查閱|查阅|investigate|verify|detective/iu],
 ['compete',/參賽|参赛|比武|切磋|參加大比|参加大比|比賽|比赛|挑戰|挑战|compete|tournament|spar\b/iu],
 ['business',/買|买|出售|賣|卖|交易|投資|投资|開店|开店|經營|经营|談生意|谈生意|buy\b|sell\b|trade\b|invest\b|business\b/iu],
 ['social',/聊天|傾偈|傾計|倾计|聚會|聚会|約會|约会|拜訪|拜访|見朋友|见朋友|飲咖啡|喝咖啡|飲茶|喝茶|食飯|吃飯|吃饭|chat\b|visit\b|meet\b|date\b/iu],
 ['explore',/探索|尋寶|寻宝|機緣|机缘|逛|遊覽|游览|旅行|探險|探险|四處看看|四处看看|explore|travel\b|look around/iu],
 ['advance',/推進劇情|推进剧情|下一章|繼續劇情|继续剧情|發展主線|发展主线|推進主線|推进主线|advance the story|next chapter/iu]
];
export function inferIntent(input:string):Intent{
 // Choose the first unnegated action in the latest player message; preserve
 // focus when a separate clause explicitly asks not to interrupt or skip.
 const parts=clauses(norm(input).replace(/(?:但係|但是|但我|只想|而係|而是|instead of|\bbut\b)/giu,m=>'；'+m));
 for(const p of parts){
  if(neg.test(p)||/^\s*(?:instead of|唔好打擾|不要打擾|不要打扰)/iu.test(p))continue;
  if(hypothetical.test(p))continue;
  for(const [intent,re] of intentRules)if(re.test(p))return intent;
 }
 return 'free';
}
const signalRules:readonly [string,RegExp][]=[
 ['research-progress',/實驗(?:有|取得|出現|完成)(?:新|初步)?(?:進展|結果)|实验(?:有|取得|出现|完成)(?:新|初步)?(?:进展|结果)|研究(?:取得|完成)(?:初步)?進展|煉器(?:已有|取得)進展|已完成(?:第一|初步|一輪|一轮)(?:次|階段|阶段|測試|测试)|research progress confirmed/iu],
 ['verified-result',/已(?:成功|完成)?驗證|已(?:成功|完成)?验证|通過複驗|通过复验|測試通過|测试通过|已成功(?:研發|研发|製成|制成|發明|发明)|verified result/iu],
 ['scheduled-contest',/大比(?:已)?定於|大比(?:已)?定于|比賽(?:已)?定於|比赛(?:已)?定于|已公布(?:賽程|赛程|大比日期)|賽事將於|赛事将于|tournament scheduled/iu],
 ['status-gap',/仍以為我|仍以为我|低估(?:了)?我|誤以為我|误以为我|仍以舊身份|仍以旧身份|underestimated me/iu],
 ['clue',/已找到(?:線索|线索|證據|证据)|已取得(?:線索|线索|證據|证据)|發現(?:線索|证据|證據)|发现(?:线索|证据)|clue found/iu],
 ['related-artifacts',/兩件(?:藏品|器物|文物)(?:具有|有)相同|两件(?:藏品|器物|文物)(?:具有|有)相同|器物上的記號相同|器物上的记号相同/iu],
 ['available-capital',/現金餘額|现金余额|資金充足|资金充足|已持有\s*\d+\s*(?:金幣|金币|靈石|灵石|元)|available funds/iu],
 ['shared-history',/曾共同|曾經一起|曾经一起|多年舊友|多年旧友|多年好友|shared history/iu],
 ['available-route',/航線已開通|航线已开通|道路已開放|道路已开放|已取得通行證|已取得通行证|已確認路線|已确认路线|route open/iu],
 ['location-clue',/已找到(?:遺跡|遗迹|秘境|舊址|旧址)入口|已取得(?:遺跡|遗迹|秘境)地圖|已取得(?:遗迹|秘境)地图/iu],
 ['policy-dispute',/已公開(?:政策爭議|政策争议|改制議案|改制议案)|各方就(?:政策|通行權|通行权)產生分歧|各方就(?:政策|通行权)产生分歧/iu],
 ['leadership-dispute',/已提出(?:改選|改选|罷免|罢免|領導權爭議|领导权争议)|會長選舉出現爭議|会长选举出现争议/iu],
 ['active-threat',/已(?:確認|确认)威脅|已(?:確認|确认)威胁|敵人正在(?:進攻|攻擊)|敌人正在(?:进攻|攻击)|危機已發生|危机已发生/iu],
 ['enemy-progress',/已收到(?:敵方|敌方|對手|对手)(?:行動|行动|進展|进展)(?:消息|報告|报告)|敵方已完成部署|敌方已完成部署/iu],
 ['promise-ready',/約定日期已到|约定日期已到|承諾條件已達成|承诺条件已达成|三年之約今日到期|三年之约今日到期/iu],
 ['confirmed-clue-chain',/已交叉驗證(?:全部|關鍵)線索|已交叉验证(?:全部|关键)线索|關鍵證據互相印證|关键证据互相印证/iu],
 ['mentor-anomaly',/導師(?:的)?說法與記錄矛盾|导师(?:的)?说法与记录矛盾|師父的說法與舊檔不符|师父的说法与旧档不符/iu],
 ['actual-setback',/已(?:正式)?落選|已(?:正式)?落选|比賽已輸|比赛已输|實驗失敗|实验失败|已確認(?:虧損|失败)|已确认(?:亏损|失败)/iu],
 ['world-change',/新道路已開通|新道路已开通|新商會已成立|新商会已成立|新設施已啟用|新设施已启用/iu],
 ['rule-anomaly',/已重複觀察到異常|已重复观察到异常|已驗證規則例外|已验证规则例外/iu],
];
const motiveRules:readonly [string,RegExp][]=[
 ['recruit',/招募|尋找人才|寻找人才|recruit/iu],
 ['learn',/學習|学习|求學|求学|拜師|拜师|learn/iu],
 ['prestige',/名望|名聲|名声|證明自己|证明自己|爭奪首席|争夺首席|prestige/iu],
 ['restore-power',/恢復(?:昔日)?權力|恢复(?:昔日)?权力|重掌|重奪權位|重夺权位/iu],
 ['connect',/交朋友|結交|结交|交流|敘舊|叙旧|connect/iu],
 ['purchase',/採購|采购|購買|购买|收購|收购|purchase/iu],
];
const stableId=(s:string)=>{let h=2166136261;for(const ch of s)h=Math.imul(h^ch.charCodeAt(0),16777619);return s.length<=120?s:s.slice(0,105)+'-'+(h>>>0).toString(16);};
export function adaptWorldline(w:Worldline,input:string,options:AdapterOptions={}):Adapted{
 if(!w||!plain(w.conversationKey)||typeof input!=='string'||input.length>100000)throw Error('INVALID_WORLDLINE_ADAPTER_INPUT');
 const elapsed=options.elapsed??0;if(!Number.isSafeInteger(elapsed)||elapsed<0)throw Error('INVALID_WORLDLINE_ELAPSED');
 const evidence:Evidence[]=[];const uncertainties:string[]=[];
 const match=(sources:readonly [string,string][],rules:readonly [string,RegExp][])=>{
  const out:string[]=[];
  for(const [tag,re] of rules){
   const found=sources.map(([source,value])=>({source,excerpt:positive(value,re)})).find(x=>x.excerpt);
   if(found){out.push(tag);evidence.push({tag,source:found.source,excerpt:found.excerpt!.slice(0,180)});}
  }
  return out;
 };
 // Do not infer magic from a genre name, a character's wish or an inventory
 // description alone. Explicit world rules are the affordance source.
 const worldTags=match([['worldRules',plain(w.worldRules)],['goldenFingerRule',plain(w.goldenFingerRule)]],textRules);
 const sceneTags=match([['location',plain(w.location)]],venueRules);
 const intent=inferIntent(input);
 // Keep historical outcomes out of active signals: an old success/threat
 // may no longer be current. Current canon fields are still lossy summaries.
 const sources:[string,string][]=[['questProgress',plain(w.questProgress)],...list(w.facts).map((f,i):[string,string]=>['facts:'+i,f]),...list(w.inventory).map((f,i):[string,string]=>['inventory:'+i,f])];
 const historical=/^(?:過去|过去|昔日|當年|当年|上次|先前|此前|曾經|曾经|previously|historically|last time)/iu;
 const currentRules=signalRules.filter(([tag])=>['active-threat','enemy-progress','scheduled-contest','promise-ready','policy-dispute','leadership-dispute','world-change','actual-setback'].includes(tag));
 const staticRules=signalRules.filter(([tag])=>!currentRules.some(([x])=>x===tag));
 const signals=[...match(sources,staticRules),...match(sources.map(([k,v]):[string,string]=>[k,undisclosed.test(v)?'':clauses(v).filter(x=>!historical.test(x)).join('。')]),currentRules)];
 const present=new Set(options.presentNpcIds??[]);
 // Explicit roster in current facts only, never infer presence from mere mention.
 if(options.presentNpcIds===undefined){
  const rosters=list(w.facts).filter(f=>/^(?:當前在場人物|当前在场人物|在場人物|在场人物)[:：]/u.test(f)&&!neg.test(f)&&!hypothetical.test(f)).flatMap(f=>f.slice(f.search(/[:：]/u)+1).split(/[、,，；;]/u).map(x=>x.trim()));
  for(const n of w.npcs??[])if(rosters.includes(n.name)){present.add(n.id);evidence.push({tag:'present:'+n.id,source:'facts:explicit-roster',excerpt:n.name});}
 }
 const actors=(Array.isArray(w.npcs)?w.npcs:[]).filter(n=>n&&plain(n.id)&&plain(n.name)).slice(0,64).map(n=>({id:stableId(n.id),name:n.name.slice(0,120),present:present.has(n.id),motives:present.has(n.id)?match([['npc:'+n.id,plain(n.motivation)]],motiveRules):[]}));
 const known=new Set(options.visibleThreadLabels??[]);
 if(options.visibleThreadLabels===undefined)for(const label of list(w.threads))if(/^(?:玩家已知|公開線索|公开线索)[:：]/u.test(label))known.add(label);
 const threads=list(w.threads).slice(0,64).map((label,i)=>{
  const visible=known.has(label);
  const statusText=label.replace(/^(?:玩家已知|公開線索|公开线索)[:：]\s*/u,'');
  const resolved=/^(?:已完成|已解決|已解决|已結束|已结束|resolved)[:：\s]/iu.test(statusText);
  const ready=/^(?:可回收|已確認可兌現|已确认可兑现|ready)[:：\s]/iu.test(statusText);
  const status=resolved?'resolved' as const:ready?'ready' as const:'open' as const;
  const threadTags=visible?match([['thread:'+i,label]],signalRules):[];
  return {id:'thread-'+i,label:visible?label.slice(0,240):'未確認可見線索',tags:threadTags,status,visible};
 });
 if(options.elapsed===undefined)uncertainties.push('未提供已確認經過嘅故事時間；以零處理，唔用訊息時間戳推進世界。');
 if(options.presentNpcIds===undefined&&!present.size)uncertainties.push('人物名冊不代表在場；未有在場證據，暫不綁定人物。');
 if(options.visibleThreadLabels===undefined&&!known.size)uncertainties.push('現有伏筆未標記玩家可見範圍；暫不向創作附錄輸出伏筆內容。');
 if(intent==='free')uncertainties.push('未能明確分類玩家意圖；保留自由行動。');
 return {context:{worldId:stableId(w.conversationKey),sceneId:stableId(plain(w.location)||'unknown'),intent,elapsed,worldTags,sceneTags,signals,actors,threads,recent:(options.recentUsed??[]).slice(-64),preferredTones:options.preferredTones},evidence,uncertainties};
}
export function previewWorldlineNarrative(w:Worldline,input:string,base:Worldline2PromptParts,enabled=false,options:AdapterOptions={}){
 if(!enabled)return {preview:buildNarrativeShadow(base,undefined as unknown as Context,false),adapted:undefined};
 const adapted=adaptWorldline(w,input,options);
 return {adapted,preview:buildNarrativeShadow(base,adapted.context,true)};
}
