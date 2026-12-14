/** R16 isolated alias-aware prose/record separation. Reuses native source recovery.
 * Evidence validation is attribution, NOT automatic semantic verification.
 * No API calls or mutation of live state. */
import {buildRecoverableWorldExtractionMessages,parseRecoverableWorldExtraction,appendWorldBatches,getValidBatches,projectWorld,compileWorldLedger,type ProjectedObservation,type Ledger,type Observation,type WorldBatch} from './worldLedger.js';
import type {WorldSource} from './worldOs.js';
import {buildWorldlinePrompt,type Worldline} from './worldline.js';
import {adaptWorldline,inferIntent,type AdapterOptions} from './worldNarrativeAdapterLab.js';
import {selectNarrative,formatNarrativeSuggestions,type Context} from './worldNarrativeRetrievalLab.js';
const allowed:Record<string,string[]>={
 research:['research-progress','verified-result','related-artifacts','clue','confirmed-clue-chain','location-clue','rule-anomaly','actual-setback','mentor-anomaly'],
 inventory:['available-capital'],
 goal:['scheduled-contest','promise-ready','available-route','shared-history'],
 faction:['policy-dispute','leadership-dispute','active-threat','enemy-progress','world-change','status-gap']
};
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
const active=new Set(['active-threat','enemy-progress','status-gap','policy-dispute','leadership-dispute','scheduled-contest','promise-ready','world-change','actual-setback']);
export function extractionRequest(sources:readonly WorldSource[],prior:string,protagonist:string){
 const messages=buildRecoverableWorldExtractionMessages(sources,prior);
 messages[0]={role:'system',content:String(messages[0].content)+[
 '\nThis is a separate extraction request. Do not write any novel prose.',
 'The established protagonist is '+JSON.stringify(protagonist)+'. Use the exact subject 玩家 for this protagonist, including third-person narration and known name references. For narrative retrieval use subject 玩家 for actual protagonist location and directly observed research/inventory; 世界 for established public world rules; 公示 for genuinely public events. Do not relabel secret information as public. Location key location; value is a concise normalized venue name supported by the quoted actual arrival or current presence, not a destination merely intended.',
 'Optional normalized retrieval keys by kind: '+JSON.stringify(allowed)+'. Use only when semantically supported. Quote original continuous text; the normalized value need not be a literal substring. Other durable named NPC facts may use native keys. Rumors, hypotheses, character promises and plans must remain uncertain.',
 'For optional retrieval tags: available-capital means spendable money only (not clues, knowledge, materials or possessions); related-artifacts means observable match of multiple objects; confirmed-clue-chain means explicit answer to a defined question, not a single promising clue or an incomplete investigation. Do not tag a routine meeting as scheduled-contest. Use distinct native keys for distinct objectives or discoveries; do not merge unrelated threads. A quoted character claim is still a claim. Do not label hypotheses or future appointments established merely because the statement occurs in the prose.',
 'Keep each source review concise: at most six important observations; prioritize current player location changes, actual transactions, completed or advanced existing goals, and verified research. Preserve the exact quote, including punctuation. Never cut JSON to add more observations.',
 'If no durable changes, explicitly include source in reviewedSourceIds and emit no row. Prefer fewer well-supported rows; do not repeat every prior fact or invent a location transition.'
 ].join('\n')};
 return messages;
}
export function applyExtraction(ledger:Ledger,worldId:string,history:readonly WorldSource[],sources:readonly WorldSource[],raw:string,at:number){
 const p=parseRecoverableWorldExtraction(raw,sources,at);
 return {ledger:appendWorldBatches(ledger,worldId,p.rows,history),issues:p.issues,batches:p.rows};
}
// Focus overrides describe positive player requests, never executed events.
// Conservative lexical handling of common compound Cantonese/Chinese orders.
export function inferSeparatedIntent(input:string):Context['intent']{
 const s=input.normalize('NFKC');
 if(/(?:停一停|暫停|暂停|先停|停止|放低|放下|唔做|不做)(?:.{0,8})(?:工作|研究|煉器|炼器)/u.test(s)&&/(?:休息|放鬆|放松|飲茶|喝茶|享受)/u.test(s))return 'rest';
 if(/(?:想|打算|而家|現在|现在|先)?(?:去|前往|到訪|到访).{1,28}(?:看看|睇下|逛逛|遊覽|游览|探索|了解)/u.test(s)&&!/(?:唔想去|不要去|不想去|唔好去)/u.test(s))return 'explore';
 if(/(?:如果|若|假如).{0,40}(?:做|進行|进行).{0,12}(?:測試|测试|實驗|实验|驗證|验证)/u.test(s)&&!/(?:唔好做|不要做|不做)/u.test(s))return 'work';
 if(/^(?:我想)?(?:同|與|与|和).{1,16}(?:交流|聊天|傾偈|傾計|倾计)/u.test(s))return 'social';
 if(/^(?:讓|让)世界自然發展|^(?:讓|让)世界自然发展/u.test(s))return 'advance';
 if(/^(?:我想)?(?:了解|觀察|观察).{0,24}(?:行動|行动|消息|背景|局勢|局势)/u.test(s))return 'investigate';
 if(/^(?:我想)?(?:詳細睇下|详细看|仔細看|仔细看).{0,50}(?:問清楚|问清楚|查驗|查验|來源|来源)/u.test(s)&&/(?:未決定買|未决定买|不買|不买|唔買)/u.test(s))return 'investigate';
 return inferIntent(s);
}
type Options=AdapterOptions&{playerSubject:string;playerAliases:readonly string[];publicSubjects:readonly string[];enabled:boolean};
export function separatedNarrative(world:Worldline,history:readonly WorldSource[],ledger:Ledger,input:string,options:Options){
 const baseline=[buildWorldlinePrompt(world),compileWorldLedger(ledger,world.conversationKey,history,input,10000,world.canonArchived??[])].filter(Boolean).join('\n\n');
 const p=projectWorld(ledger,world.conversationKey,history,world.canonArchived??[]);
 const batches=new Map(getValidBatches(ledger,world.conversationKey,history).map(b=>[b.sourceId,b]));
 const players=new Set([options.playerSubject,...options.playerAliases].map(norm)),publics=new Set(options.publicSubjects.map(norm));
 const isPlayer=(o:ProjectedObservation)=>players.has(norm(o.entityId))||players.has(norm(o.subject));
 const visible=(o:ProjectedObservation)=>isPlayer(o)||publics.has(norm(o.entityId));
 // The alias list is trusted fixture/caller input, not inferred from an NPC
 // name or a mention. Keep original ledger and source provenance unchanged.
 const merged=new Map<string,ProjectedObservation>();
 for(const o of p.current.filter(visible).sort((a,b)=>a.position-b.position)){
  const k=[isPlayer(o)?'@player':norm(o.entityId),o.kind,norm(o.key)].join('|');
  const old=merged.get(k);
  if(old?.state==='resolved'&&o.state!=='resolved'&&!/(?:重新啟動|重新開啟|重新展開|再度爆發|重新開戰|正式重啟)/u.test(o.quote))continue;
  merged.set(k,o);
 }
 const current=[...merged.values()].filter(o=>o.state!=='resolved'&&!p.conflicts.some(c=>(isPlayer(o)&&isPlayer(c)||c.entityId===o.entityId)&&c.kind===o.kind&&norm(c.key)===norm(o.key)));
 // Unknown intervening source cannot silently be treated as no change.
 const modelPositions=history.map((s,i)=>({s,i})).filter(x=>x.s.role==='model');
 const lastGap=modelPositions.filter(({s})=>!s.id||!batches.has(s.id)||batches.get(s.id)?.incomplete).at(-1)?.i??-1;
 const loc=current.filter(o=>o.kind==='location'&&isPlayer(o)&&norm(o.key)==='location'&&o.position>lastGap&&!!batches.get(o.sourceId)&&!batches.get(o.sourceId)?.incomplete).sort((a,b)=>b.position-a.position)[0];
 const rules=current.filter(o=>o.kind==='rule'&&publics.has(norm(o.entityId))&&norm(o.key)==='rules');
 // Keep foundational rules despite uncertain scene, but never promote
 // unreviewed/partial factual changes to current retrieval signals.
 const facts=current.filter(o=>allowed[o.kind]?.includes(norm(o.key))&&!!batches.get(o.sourceId)&&!batches.get(o.sourceId)?.incomplete&&o.position>lastGap&&(!active.has(norm(o.key))||!!loc&&o.position>=loc.position));
 const scratch={...world,location:loc?.value??'',worldRules:rules.map(o=>o.value).join('。'),goldenFingerRule:'',questProgress:'',facts:[],inventory:[],threads:[],npcs:[]};
 const adapted=adaptWorldline(scratch,input,options);
 const lastAssetChange=p.timeline.filter(o=>isPlayer(o)&&['established','change','correction'].includes(o.state)&&((o.kind==='inventory'&&o.state==='change'&&norm(o.key)!=='available-capital')||(['inventory','event'].includes(o.kind)&&/(?:付(?:了|清|出)|數出|数出|支付|購得|购得|花了|買下|买下|買了|买了).{0,30}(?:靈石|灵石|金幣|金币|元|銀|银|錢|钱)|(?:靈石|灵石|金幣|金币|元).{0,20}(?:購得|购得|買下|买下)/u.test(o.value+' '+o.quote)))).at(-1)?.position??-1;
 const rejected:{key:string;sourceId:string;reason:string}[]=[];
 const usableFacts=facts.flatMap(o=>{
  const k=norm(o.key),t=o.value+' '+o.quote;
  if(k==='available-capital'&&(!/(?:現金|现金|資金|资金|餘額|余额|預算|预算|存款|靈石|灵石|金幣|金币)/u.test(t)||o.position<lastAssetChange)){
   rejected.push({key:k,sourceId:o.sourceId,reason:'not verified spendable funds or stale after spending'});return [];
  }
  if(k==='confirmed-clue-chain'&&!/(?:真相已|答案已|原因已|證實.{0,24}(?:原因|答案)|证实.{0,24}(?:原因|答案)|已查明|已釐清|已厘清|結案|结案)/u.test(t)){
   // A single finding or a partially resolved link is not a whole mystery answer.
   rejected.push({key:k,sourceId:o.sourceId,reason:'incomplete finding, not confirmed answer'});
   return [{...o,key:'clue'}];
  }
  if(k==='actual-setback'&&!/(?:已失敗|已失败|落敗|落败|落選|落选|告負|告负|試驗失敗|试验失败|測試失敗|测试失败|虧損|亏损|已損毀|已损毁|未能通過測試|未能通过测试)/u.test(t)){
   rejected.push({key:k,sourceId:o.sourceId,reason:'technical limitation is not a realized loss'});return [];
  }
  if(k==='scheduled-contest'&&!/(?:比賽|比赛|競賽|竞赛|大比|比試|比试|擂台|賽事|赛事)/u.test(t)){
   rejected.push({key:k,sourceId:o.sourceId,reason:'appointment is not contest'});return [];
  }
  return [o];
 });
 const context:Context={...adapted.context,intent:inferSeparatedIntent(input),signals:loc?[...new Set(usableFacts.map(o=>norm(o.key)))]:[]};
 const s=selectNarrative(context);
 // A location gap removes event suggestions, not the player's stated focus.
 // Generic continuation has no claimed scene, time, new facts or event.
 const selection=loc&&options.enabled&&!world.paused?s.suggestions:[];
 const generic=options.enabled&&!world.paused&&!selection.length&&['work','rest'].includes(context.intent);
 const appendix=selection.length?formatNarrativeSuggestions({...s,suggestions:selection}):generic?formatNarrativeSuggestions({...s,suggestions:[]}):'';
 return {baseline,experimental:appendix?baseline+'\n\n'+appendix:baseline,appendix,selected:selection.map(x=>x.id),intent:context.intent,location:loc?.value??null,locationSource:loc?.sourceId??null,lastGap,coverage:loc?'grounded-scene':generic?'focus-only':'unknown-scene',signals:context.signals,provenance:(loc?usableFacts:[]).map(o=>({key:o.key,sourceId:o.sourceId,subject:o.subject})),rejected,context};
}
