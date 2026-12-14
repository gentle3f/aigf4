/** V4 narrative opportunity retrieval experiment. Read-only, no I/O,
 * no model calls, no world-state commit. Tags supplied by a future canon adapter.
 * Examples are inspiration, never canon or compulsory story outcomes. */
import {retrieveExample} from './worldNarrativeSeedsLab.js';
export type Intent='work'|'rest'|'explore'|'social'|'compete'|'investigate'|'business'|'advance'|'free';
export type Horizon='scene'|'arc'|'world';
export type Tone='wonder'|'payoff'|'tension'|'humor'|'warmth'|'mystery'|'ambition'|'leisure';
export type Actor={id:string;name:string;motives:readonly string[];present:boolean};
export type Thread={id:string;label:string;tags:readonly string[];status:'open'|'ready'|'resolved';visible:boolean};
export type Context={worldId:string;sceneId:string;intent:Intent;elapsed:number;worldTags:readonly string[];sceneTags:readonly string[];signals:readonly string[];actors:readonly Actor[];threads:readonly Thread[];recent:readonly string[];preferredTones?:readonly Tone[]};
type Card={id:string;family:string;horizon:Horizon;intents:readonly Intent[];world:readonly string[];scene:readonly string[];signals:readonly string[];motives:readonly string[];tone:Tone;hook:string;development:string;payoff:string;source:string};
type Suggestion={id:string;family:string;horizon:Horizon;tone:Tone;score:number;actor?:{id:string;name:string};thread?:{id:string;label:string};hook:string;development:string;payoff:string;example?:string;source:string;why:readonly string[]};
export type Selection={worldId:string;sceneId:string;intent:Intent;continueCurrent:string;suggestions:readonly Suggestion[]};
const C=(id:string,family:string,horizon:Horizon,intents:string,world:string,scene:string,signals:string,motives:string,tone:Tone,hook:string,development:string,payoff:string,source:string):Card=>{
 const split=(s:string)=>s?s.split(' '):[];
 return {id,family,horizon,intents:split(intents) as Intent[],world:split(world),scene:split(scene),signals:split(signals),motives:split(motives),tone,hook,development,payoff,source};
};
// Independent dimensions: required world affordance (any), current venue (any),
// all required observed signals, optional local actor motive. No stored names.
export const CARDS:readonly Card[]=[
 C('N01','treasure','scene','explore business free','trade','market auction collection','','','wonder','普通標價之中有一件值得鑑賞的奇物；價值可以來自工藝、罕有性或用途。','用本世界物件及現有能力創作；提供查驗或直接交易的機會。','收藏、財富、技藝、純粹好運。','R3D1/R5C031'),
 C('N02','treasure','arc','explore investigate','history','collection ruins market','related-artifacts','','mystery','不同藏品的可見特徵互相呼應，可能指向一套失傳用途。','以既有物件來源與地點分段探索；不要預定取得每件。','完整收藏、失傳技藝、歷史發現。','R4C002/R5A1'),
 C('N03','encounter','scene','explore social rest free','','public travel market leisure','','','wonder','一個真正的偶然機會：抽選、臨時空缺或有趣的來客。','按當地活動創造具體邀請；可純粹幸運，不必有陰謀。','新體驗、貴人、獎品或新興趣。','R3C002/R5E01'),
 C('N04','encounter','arc','explore social business free','','public travel market work','','recruit learn','ambition','一個原本無人重視、但有獨特長處的人才，恰好有自己的發展需求。','以可見能力或行為而非全知評級呈現；提供合作、教導或推薦的選項。','伙伴、人脈、共同事業。','R3C001'),
 C('N05','rival','scene','compete business free','competition','arena public market','status-gap','prestige','payoff','一名自信或勢利的對手依據舊印象低估角色。','根據已確立能力及規則呈現反差；可以輕鬆解決。','打臉、認可、地位反轉。','R3C020/R5V01'),
 C('N06','rival','arc','compete advance','competition','arena academy public','scheduled-contest','','ambition','已公布的比賽或大比形成一個值得期待的目標。','各參與者獨立準備；依實際時間及能力結算，不保證勝負。','名望、稀有獎品、資格、宿敵。','R4C001/R5A2'),
 C('N07','mentor','arc','investigate advance explore','institutions','academy home work','mentor-anomaly','restore-power','mystery','既有導師的公開目的與歷史細節出現可查驗的不符。','維持既有師徒感情；對方計劃需有實際資源與進度。','真相、抉擇、決裂或另一路線。','R4C003/R5A5'),
 C('N08','faction','world','advance investigate business','institutions','council public market','policy-dispute','','tension','已存在的政策或特許利益分歧逐漸進入公開決策。','各勢力按自己的權限與利益行動；玩家可旁觀或參與。','地位、制度變化、勢力重組。','R4C009/R5A3'),
 C('N09','faction','arc','advance business social','institutions','council work public','leadership-dispute','','tension','組織內部有人提出新領導或新方向。','展示支持者、利益衝突和反對理由；用現有程序及權力處理。','權力更替、合作、分裂。','R5V07/R5E10'),
 C('N10','research','scene','work explore advance','','work academy','research-progress','','payoff','已有工作出現具體的階段成果或值得驗證的細節。','描述實驗、製作、練習或修訂的實際過程；進度依玩家行動而定。','技能理解、作品質量、工作成就。','R4C022/R5A4'),
 C('N11','research','arc','work advance business','','work academy','verified-result','','ambition','已驗證成果引起同行或使用者興趣，開啟另一個研究或應用方向。','保留成果來源及署名；可以只繼續私人研究。','新技術、認可、合作或財富。','R2C016/R5E02'),
 C('N12','mystery','scene','investigate explore','','archive collection public','clue','','mystery','既有線索可與另一項可見記錄進行比對。','提出可驗證的假說、缺口或局部答案，不能即時捏造謎底。','推理進展、意外聯繫或普通真相。','R4C006/R3C015'),
 C('N13','mystery','arc','investigate advance','','archive work public','confirmed-clue-chain','','payoff','早期不同線索現在已有足夠關聯，可形成一個值得回收的答案。','只利用既定真相和已取得證據；未能證實的部分仍保留。','伏筆回收、身份真相、長線期待兌現。','R4C007/R4C032'),
 C('N14','leisure','scene','rest social free','','home leisure public travel','','','leisure','讓角色享受已有的住所、財富、風景、食物或私人時間。','以具體可感的環境與普通生活寫出質感；不必安排新任務。','休息、自由、生活品質。','R3C010/R5A6'),
 C('N15','relationship','scene','social rest free','','home leisure public','','connect','warmth','熟人或新朋友有自己的興趣與生活，提供一段自然互動。','用具體話題、習慣、近況或共同興趣，不預定感情結果。','親近、友情、幽默、普通回憶。','R3C003/R4C028'),
 C('N16','relationship','arc','social advance free','','home leisure public','shared-history','','warmth','昔日相識、承諾或共同經歷在新的情境得到回應。','對方也有獨立人生；允許親密、疏遠或保持原狀。','情感回報、重逢、長期關係。','R4C034/R5C011'),
 C('N17','travel','arc','explore rest free','','travel public','available-route','','wonder','一條可到達的新路線或地方，具有不同文化、景色及生活方式。','描繪本地人物、交通、物產與可選活動；可以完全沒有危機。','探索、收藏、旅行、生活體驗。','R4C013/R5E09'),
 C('N18','danger','scene','advance explore compete investigate free','','travel ruins public work','active-threat','','tension','已存在的威脅到達可觀察的階段。','依對手既有能力、位置、時間和資源發展；玩家自行應對。','真正危機、精彩勝負、轉折或撤離。','R4C004/R5E13'),
 C('N19','danger','arc','advance investigate explore','','public travel work','enemy-progress','','tension','一名已有目標的對手取得實質進展，開始改變局勢。','從可信跡象呈現進度；可失敗、被阻止或成功，不指定玩家敵對。','長線宿敵、計劃反轉、世界局勢變化。','R5C025/R5V05'),
 C('N20','business','scene','business free','','market work public','available-capital','','payoff','已有財富或專業能力帶來真實可用的消費、交易或服務機會。','描寫商品特色、選擇與使用價值；不要每次安排勢利店員。','享受財富、收藏、事業成果。','R3D2/R5E14'),
 C('N21','business','arc','business advance','trade','market work','verified-result','purchase','ambition','真實產品或專業成果遇上不同客戶及合作條件。','根據實際資金、能力與人脈構成選擇；可以維持小規模。','財富、口碑、合作、專業地位。','R3C012/R5C013'),
 C('N22','companion','scene','explore rest social free','special-biology','nature travel public','','','wonder','一種罕見生物有自己的習性與需求，提供相遇及相處機會。','根據本世界生態創造外形與特性；不自動收服。','伙伴、養成、觀察、純粹可愛。','R5C028/R5E11'),
 C('N23','special-place','arc','explore investigate rest','anomaly','ruins nature travel','location-clue','','wonder','已發現的地方呈現獨特自然規律或歷史。','先由可觀察的現象、物件與地方生活展開；可探索亦可離開。','寶物、景觀、失傳知識、新玩法。','R4C013/R5L03'),
 C('N24','humor','scene','rest social free','','home leisure public','','','humor','兩個人物的習慣、專長或理解不同，產生自然的反差。','用人物已建立的個性構成互動，不讓所有人變成吐槽工具。','輕鬆日常、有記憶點的配角。','R4C017/R5C006'),
 C('N25','recognition','scene','work compete business advance free','','public work academy','verified-result','','payoff','此前成果被合適的見證者看見。','用具體作品、能力或舊記錄支撐評價，避免空泛奉承。','實力爽、職業地位、人脈。','R3C016/R4C001'),
 C('N26','world-change','world','advance explore business free','','public travel market','world-change','','wonder','世界中已發生的變化帶來新商品、生活方式、地方景觀或人物去向。','只呈現有傳播渠道的消息或實際觀察；不是所有變化都指向主角。','世界深度、可選新主線、重訪舊地。','R4C030/R5C015'),
 C('N27','ordinary','scene','work rest social free','','home work leisure','','','warmth','完成當前小事，容許一段有細節的普通生活自然完結。','聚焦玩家正在做的事，不為事件配額增加干擾。','日常進展、生活感、安穩。','R2C027/R3C010'),
 C('N28','promise','arc','advance compete business investigate explore','','public work academy travel arena','promise-ready','','payoff','過去已有承諾、約定或長期目標，現在出現可以兌現的條件。','只依現有承諾及行動結果決定是否實現；也可延期或改變目標。','名場面、長期積累、情感或實力回報。','R4C001/R4C034'),
 C('N29','loss','scene','advance compete business investigate','','public work arena','actual-setback','','tension','已發生的失敗需要真實餘波，而非即時重置。','呈現對方反應及失去的具體資源；保留已有能力和選擇。','有重量的失敗、復起或另一路線。','R4C012/R5A2'),
 C('N30','mystery','arc','investigate explore','anomaly','ruins archive nature','rule-anomaly','','mystery','既定規律出現可以重複觀察的例外。','分開真實現象、人物假說及未知答案；依世界設定探索。','發現規律、新能力用途、解謎。','R3C015/R4C018')
];
const validIntents=new Set(['work','rest','explore','social','compete','investigate','business','advance','free']);
const safeText=(s:unknown,n:number)=>typeof s==='string'&&s.length>0&&s.length<=n;
const tags=(v:unknown)=>Array.isArray(v)&&v.length<=64&&v.every(x=>safeText(x,80));
function validate(c:Context){
 if(!c||!safeText(c.worldId,120)||!safeText(c.sceneId,120)||!validIntents.has(c.intent)||!Number.isSafeInteger(c.elapsed)||c.elapsed<0||
 ![c.worldTags,c.sceneTags,c.signals,c.recent].every(tags)||!Array.isArray(c.actors)||c.actors.length>64||c.actors.some(a=>!safeText(a.id,120)||!safeText(a.name,120)||!tags(a.motives)||typeof a.present!=='boolean')||
 !Array.isArray(c.threads)||c.threads.length>64||c.threads.some(t=>!safeText(t.id,120)||!safeText(t.label,240)||!tags(t.tags)||!['open','ready','resolved'].includes(t.status)||typeof t.visible!=='boolean')||
 (c.preferredTones!==undefined&&!tags(c.preferredTones)))throw Error('INVALID_NARRATIVE_CONTEXT');
}
const intersects=(a:readonly string[],b:readonly string[])=>a.some(t=>b.includes(t));
function rank(c:Context,card:Card):Suggestion|undefined{
 if(!card.intents.includes(c.intent)&&c.intent!=='free')return;
 if(card.world.length&&!intersects(card.world,c.worldTags))return;
 if(card.scene.length&&!intersects(card.scene,c.sceneTags))return;
 if(!card.signals.every(s=>c.signals.includes(s)))return;
 // Zero time permits visible reactions and already present opportunities, not a new off-screen progression.
 if(c.elapsed===0&&(card.id==='N19'||card.id==='N26'))return;
 const actor=card.motives.length?c.actors.filter(a=>a.present&&intersects(a.motives,card.motives)).sort((a,b)=>a.id.localeCompare(b.id))[0]:undefined;
 if(card.motives.length&&!actor)return;
 const thread=c.threads.filter(t=>t.visible&&t.status!=='resolved'&&(card.signals.length>0&&intersects(t.tags,card.signals)||t.tags.includes(card.family))).sort((a,b)=>Number(b.status==='ready')-Number(a.status==='ready')||a.id.localeCompare(b.id))[0];
 const recurrence=c.recent.filter(id=>id===card.id).length;
 const familyRecurrence=c.recent.filter(id=>CARDS.find(x=>x.id===id)?.family===card.family).length;
 let score=3+card.signals.length*3+(actor?2:0)+(thread?(thread.status==='ready'?6:3):0)+(c.preferredTones?.includes(card.tone)?3:0)-recurrence*7-familyRecurrence*2;
 if(c.intent==='work'&&card.id==='N10')score+=5;
 if(c.intent==='rest'&&card.id==='N14')score+=5;
 if(c.intent==='investigate'&&card.tone==='mystery')score+=3;
 // Evidence sufficient for payoff should outrank another generic clue cycle.
 if(card.id==='N13'&&c.signals.includes('confirmed-clue-chain'))score+=5;
 if(c.intent==='compete'&&card.family==='rival')score+=3;
 if(c.intent==='explore'&&card.tone==='wonder')score+=3;
 if(c.intent==='business'&&card.family==='business')score+=3;
 if(score<=0)return;
 return {id:card.id,family:card.family,horizon:card.horizon,tone:card.tone,score,...(actor?{actor:{id:actor.id,name:actor.name}}:{}),...(thread?{thread:{id:thread.id,label:thread.label}}:{}),hook:card.hook,development:card.development,payoff:card.payoff,example:retrieveExample(card.id,c.worldTags)?.example,source:card.source,why:[...card.signals,...(actor?['local actor motive']:[]),...(thread?['existing thread']:[])]};
}
export function selectNarrative(c:Context,limit=3):Selection{
 validate(c);
 if(!Number.isInteger(limit)||limit<0||limit>4)throw Error('INVALID_NARRATIVE_LIMIT');
 const ranked=CARDS.map(card=>rank(c,card)).filter((x):x is Suggestion=>!!x).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 const suggestions:Suggestion[]=[];
 for(const x of ranked){if(suggestions.length>=limit)break;if(suggestions.some(s=>s.family===x.family))continue;suggestions.push(x);}
 return {worldId:c.worldId,sceneId:c.sceneId,intent:c.intent,continueCurrent:c.intent==='work'?'繼續當前工作，具體寫出操作、觀察、進度；唔需要新事件。':c.intent==='rest'?'繼續休息、享受生活或原有場景；唔需要新事件。':'完成玩家當前行動；沒有適合事件亦可自然完結。',suggestions};
}
/** Optional narrator appendix, not a system instruction or world mutation.
 * Excludes source metadata, scores, undisclosed threads and off-screen actors. */
export function formatNarrativeSuggestions(s:Selection,budget=1800):string{
 if(!Number.isInteger(budget)||budget<0||budget>3000)throw Error('INVALID_NARRATIVE_BUDGET');
 const header='【劇情靈感（非既定事實；可全部不用）】\n'+s.continueCurrent+'\n如符合現有設定，選擇或重新創作合適方向；不預定玩家行動、結果或世界時間。\n';
 if(header.length>budget)return '';
 let out=header;
 for(const x of s.suggestions){
  const line=JSON.stringify({方向:x.hook,發展:x.development,可能回報:x.payoff,...(x.example?{可改寫的例子:x.example}:{}),...(x.actor?{在場人物:x.actor.name}:{}),...(x.thread?{既有線索:x.thread.label}:{})})+'\n';
  if(out.length+line.length<=budget)out+=line;
 }
 return out;
}
