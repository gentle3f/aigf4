import {acceptedLocationEvidence} from './worldRuntimeLocalLocationR75.js';
import {verifiedRoute,verifiedSpeakers,acceptedContinuation} from './worldRuntimeLocalRoutingR74.js';
import {ongoingFocusIssue,ongoingFocusRequested,ongoingFocusBrief} from './worldRuntimeLocalFocusR72.js';
import {unsupportedSourceIssue} from './worldRuntimeLocalSourceR70.js';
import {groupTurn,ambiguousSceneActors,parsePublicLine,parseSingleScene,singleActionAllowed,renderPublicLines,groupActorEvidence,type PublicLine} from './worldRuntimeLocalGroupR70.js';
import {disclosureContext} from './worldRuntimeLocalDisclosuresR68.js';
import {dialogueActor,actorConversation,dialogueSystem,actorReports} from './worldRuntimeLocalKnowledgeR67.js';
import {stableAnchors,compileAnchors,identityIssue,scopedIdentityIssue} from './worldRuntimeLocalIdentityR66.js';
/** Browser-local native Worldline engine. No cloud, VPS, server job or
 * external storage; injected direct model transport. Atomic persistence
 * is the caller's responsibility. */
import {makeWorldline,recordWorldlineTurn,updateWorldlineRegistry,WORLDLINE_SETTING_KEY,getWorldline,buildWorldlineVariablePrompt} from './worldline.js';
import {nativeSeedReview,initializeNativeShadow,prepareNativeShadow,bindNativeShadow,finalizeNativeShadow,type Native} from './worldRuntimeNativeBridgeLab.js';
import {readNativeShadow,storeShadowOnCopy} from './worldRuntimeServerBridgeLab.js';
import {inspectShadow} from './worldRuntimeCloudBridgeLab.js';
import {nativeTranscript,nextNativeProposal,appendProposal,previewNativeDynamic,type DynamicTranscript} from './worldRuntimeNativeDynamicLab.js';
import {resolveAction} from './worldRuntimeDynamicLab.js';
import {normalizeLocalProse,localProseRepetition,localLongPassageRepetition} from './worldRuntimeLocalQualityR57.js';
import {extractWardrobeEnvelope} from './wardrobe.js';
import type {PilotRequest} from './generationQueuePilot.js';
import {WORLD_LEDGER_KEY,compileWorldLedger} from './worldLedger.js';
import {compilePlayerPace} from './worldPacingLab.js';
import {readDirector,formatDirector} from './worldlineDirector.js';
import {prepareLocalMemory,applyLocalMemory,localSources} from './worldRuntimeLocalMemoryR57.js';
import {validateLocalBible,compileLocalBible,compileSceneBible,actorBible,type LocalBible} from './worldRuntimeLocalBibleR60.js';
import {selectCutaway,restFrameRequest,inferRestView,validateRestFrame,npcFrameIssue,fallbackRestFrame,withRestDuration} from './worldRuntimeLocalSplitR64.js';
import {sceneDelta,restOnly} from './worldRuntimeLocalSceneR63.js';
import {validateRestCycle} from './worldRuntimeLocalRestR59.js';
import {resolveLocalGeneration,type LocalGenerationSettings} from './worldRuntimeLocalGenerationR56.js';
export const LOCAL_KEY='local-r50-harbor';
export const LOCAL_FIXED='你是互動小說旁白。以自然繁體中文創作有畫面、有節奏的長篇網文，人物應有自己的志向、反應、生活與技藝。保持既有身份、能力、財產與因果。玩家自由選擇行動及節奏，不能代玩家作重大決定。不要把所有事情硬連到主線或反派，不要每次用懸念收尾。';
export const LOCAL_MODEL=resolveLocalGeneration().model;
export type LocalNarrativeMode='stable'|'experimental';
export type LocalSave={schema:50;narrativeMode?:LocalNarrativeMode;presenceMode?:'verified';revision:number;mediaId?:string;bible?:LocalBible;generation?:LocalGenerationSettings;archivePrimary?:string;native:Native;fixed:string;pending:null|{id:string;player:string;startedAt:number};spentUSD:number;spentDiem:number;unknownCharges:number};
type Result={raw:string;usd:number;diem:number};
type Generate=(req:PilotRequest)=>Promise<Result>;
export async function createLocalHarbor():Promise<LocalSave>{
 const key=LOCAL_KEY,at=Date.now();
 const opening='清晨，海港工藝城的客棧窗外傳來漁船聲。你是旅人沈舟，身上有一枚普通玉佩，沒有特殊力量。樓下陶藝師余清準備試製海鳥陶哨，書肆林寧在整理舊航海圖，修繕工匠陳月則想修好自己的工作間。你可以自由活動，也可以留在客棧休息。';
 const npcs=[{id:'yu',name:'余清',role:'陶藝師傅',motivation:'改良並展示海鳥陶哨',relationship:'街坊'},{id:'lin',name:'林寧',role:'書肆店主',motivation:'整理老地圖並舉辦小型展覽',relationship:'街坊'},{id:'chen',name:'陳月',role:'修繕工匠',motivation:'修好工作間並製作木工尺',relationship:'街坊'}];
 const history=[{id:'local-opening-user',role:'user',createdAt:at,content:{text:'開始故事'}},{id:'local-opening-model',role:'model',createdAt:at+1,content:{text:opening}}];
 const w=recordWorldlineTurn({...makeWorldline(key,{title:'海港工藝城・本機版',genre:'fantasy',premise:'自由生活與探索的海港工藝城',protagonist:'沈舟，旅人',goldenFinger:'無',mainQuest:'自由探索，不強制任務'},at),location:'客棧',ability:'普通旅人',inventory:['普通玉佩'],npcs,worldRules:'以玩家選擇及已確認故事為準。'},'開始故事',opening,at+1,history[1].id);
 const n:Native={key,history,payload:{appSettings:{[WORLDLINE_SETTING_KEY]:JSON.stringify(updateWorldlineRegistry(null,key,w,at+1))}}};
 const seed=JSON.stringify({format:'native-seed-r42',scope:'海港工藝城獨立人物工作',actors:[{name:'余清',tasks:[{scene:'陶藝坊',hours:3,visibility:'public',completed:'余清試製出能吹出海鳥聲的陶哨。'},{scene:'陶藝坊',hours:4,visibility:'public',completed:'余清將改良的陶哨放在展示架上。'}]},{name:'林寧',tasks:[{scene:'書肆',hours:6,visibility:'public',completed:'林寧整理好自己的舊航海圖，開放小型展覽。'}]},{name:'陳月',tasks:[{scene:'碼頭工作間',hours:4,visibility:'public',completed:'陳月修好自己的工作間，製作一把新木工尺。'}]}]});
 const review=await nativeSeedReview(n,seed,'r25-local-r50'),shadow=await initializeNativeShadow(n,seed,'r25-local-r50',review.reviewDigest);
 return {schema:50,revision:0,native:{...n,payload:storeShadowOnCopy(n.payload,key,shadow)},fixed:LOCAL_FIXED,pending:null,spentUSD:0,spentDiem:0,unknownCharges:0};
}
export async function validateLocalSave(s:LocalSave){
 if(s?.schema!==50||!Number.isSafeInteger(s.revision)||s.revision<0||typeof s.fixed!=='string'||s.fixed.length>16000||!Array.isArray(s.native?.history)||![s.spentUSD,s.spentDiem,s.unknownCharges].every(x=>Number.isFinite(x)&&x>=0))throw Error('LOCAL_SAVE_INVALID');
 if(s.narrativeMode!==undefined&&s.narrativeMode!=='stable'&&s.narrativeMode!=='experimental')throw Error('LOCAL_NARRATIVE_MODE_INVALID');
 if(s.presenceMode!==undefined&&s.presenceMode!=='verified')throw Error('LOCAL_PRESENCE_MODE_INVALID');
 resolveLocalGeneration(s.generation,undefined,s.archivePrimary);
 const state=await inspectShadow(s.native);
 if(state.status!=='ready')throw Error('LOCAL_SAVE_'+state.status.toUpperCase());
 validateLocalBible(s.bible,s.native);
 validateRestCycle(readNativeShadow(s.native.payload,s.native.key)!.snapshot.world.loop);
 return s;
}
export const startLocalTurn=(s:LocalSave,player:string):LocalSave=>{
 if(s.pending||!player.trim()||player.length>6000)throw Error('LOCAL_TURN_INVALID');
 return {...s,revision:s.revision+1,pending:{id:crypto.randomUUID(),player:player.trim(),startedAt:Date.now()}};
};
export async function completeLocalTurn(s:LocalSave,generate:Generate,approve:(phase:string)=>boolean|Promise<boolean>,onReceipt:(cost:Result)=>Promise<void>|void=()=>{},sitePrimary?:string,sceneMode:'legacy'|'focused'|'split'=s.narrativeMode==='experimental'?'split':'legacy',schemaCapability?:(model:string)=>boolean|Promise<boolean>,novelContext="",style=""):Promise<LocalSave>{
 await validateLocalSave(s);const p=s.pending;if(!p)throw Error('LOCAL_TURN_MISSING');
 const generation=resolveLocalGeneration(s.generation,sitePrimary,s.archivePrimary);
 let n=s.native;const shadow=readNativeShadow(n.payload,n.key)!,w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key)!;
 const action=resolveAction(shadow.snapshot,p.player);let transcript:DynamicTranscript=nativeTranscript(p.player,p.id,action.elapsed,action.scene,true,true);
 let usd=0,diem=0;
 const call=async(req:PilotRequest)=>{const r=await generate(req);if(!r.raw.trim()||![r.usd,r.diem].every(x=>Number.isFinite(x)&&x>=0))throw Error('LOCAL_PROVIDER_RESULT_INVALID');usd+=r.usd;diem+=r.diem;await onReceipt(r);return r;};
 // Optional bounded extraction, included in the same final atomic commit.
 if(shadow.accepted.length>0&&shadow.accepted.length%4===0){const memory=prepareLocalMemory(n,generation.model,'automatic');if(memory&&await approve('memory')){const r=await call(memory.req);n=applyLocalMemory(n,memory,r.raw).native;}}
 const input:Native={...n,history:[...n.history,{id:p.id,role:'user',createdAt:p.startedAt,content:{text:p.player}}]};
 const anchors=sceneMode==='split'?stableAnchors(input,s.bible):[];
 const config={reasoning_effort:'none' as const,venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off' as const,enable_web_scraping:false,enable_web_citations:false}};
 for(let i=0;;i++){
  const proposal=nextNativeProposal(shadow.snapshot,transcript,n.history);
  if(!proposal)break;
  if(i>=2)throw Error('LOCAL_PROPOSAL_LIMIT');
  if(!await approve(proposal.phase))throw Error('LOCAL_PROPOSAL_CANCELLED');
  let messages=proposal.messages;
  if(proposal.phase==='reflecting'&&(s.bible||sceneMode==='split')){const name=JSON.parse(messages[1].content).name;const ids=Object.entries(shadow.snapshot.meta.actorNames).filter(([,v])=>v===name);const notes=[actorBible(n,s.bible,name),compileAnchors(anchors,'','',name),sceneMode==='split'&&ids.length===1?disclosureContext(n,shadow.snapshot,ids[0][0],String(shadow.snapshot.meta.actorMotives?.[ids[0][0]]??'')):''].filter(Boolean).join('\n');if(notes)messages=[{...messages[0],content:messages[0].content+'\n\n'+notes},...messages.slice(1)];}
  const r=await call({model:generation.model,messages,max_completion_tokens:proposal.phase==='interpreting'?1600:proposal.phase==='reflecting'?3000:6200,temperature:.4,...config});
  transcript=appendProposal(shadow.snapshot,transcript,{phase:proposal.phase,...r});
 }
 const sources=localSources(n);
 const projected=s.bible||sceneMode==='split'?previewNativeDynamic(shadow.snapshot,transcript):undefined;
 const priorEvents=new Set(shadow.snapshot.world.loop.lab.outcomes.map((_,i)=>shadow.snapshot.world.worldId+':event:'+i));
 const freshActors=projected?.prep.visible.filter(e=>!priorEvents.has(e.id)).map(e=>{const i=Number(e.id.split(':').at(-1)),o=projected.prep.next.loop.lab.outcomes[i];return o?projected.s.meta.actorNames[o.actorId]??'':'';}).join(' ')??'';
 const sceneTitle=shadow.snapshot.meta.scenes.find(x=>x.id===action.scene)?.title??w.location;
 const sceneBible=sceneMode==='focused'?compileSceneBible(n,s.bible,p.player,sceneTitle,projected?sceneDelta(projected.s,projected.prep).map(e=>e.actor):[],restOnly(p.player)):compileLocalBible(n,s.bible,p.player,sceneTitle+' '+freshActors);
 const identity=compileAnchors(anchors,p.player+' '+sceneTitle+' '+freshActors,n.history.slice(-4).map(m=>String((m.content as {text?:string})?.text??'')).join('\n'));
 const variable=[novelContext,buildWorldlineVariablePrompt(w),identity,compileWorldLedger(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,sources,p.player,10000,w.canonArchived),sceneBible,compilePlayerPace(sources,p.player),formatDirector(readDirector({getItem:k=>n.payload.appSettings[k]??null,setItem:()=>{},removeItem:()=>{}},n.key))].filter(Boolean).join('\n\n');
 const director=readDirector({getItem:k=>n.payload.appSettings[k]??null,setItem:()=>{},removeItem:()=>{}},n.key);
 const cutaways=sceneMode==='split'&&projected&&s.fixed===LOCAL_FIXED&&!director.standing&&!director.next?selectCutaway(projected.s,projected.prep,p.player):[];
 const split=cutaways.length>0&&await approve('split-scene');
 const strict=s.presenceMode==='verified'&&sceneMode==='split'&&!split&&projected&&action.elapsed===0;
 const route=strict?verifiedRoute(projected!.s,p.player,action.scene,action.elapsed,acceptedLocationEvidence(n,projected!.s),acceptedContinuation(n,projected!.s,action.scene)):undefined;
 const observation=route?.kind==='observe';
 const group=route?verifiedSpeakers(route,p.player):sceneMode==='split'&&!split&&!observation&&projected?groupTurn(projected.s,p.player,action.scene,action.elapsed):undefined;
 if(group&&!await approve('group-dialogue'))throw Error('LOCAL_GROUP_CANCELLED_NOT_COMMITTED');
 const dialogue=sceneMode==='split'&&!split&&!observation&&!group&&projected?dialogueActor(projected.s,p.player,action.scene,action.elapsed,n):undefined;
 const arrivalActors=sceneMode==='split'&&!split&&!observation&&!group&&!dialogue&&projected?ambiguousSceneActors(projected.s,action.scene,action.elapsed):[];
 const draft=await prepareNativeShadow(shadow,input,{fixed:s.fixed,variable,turn:w.turnCount},{enabled:true,...action,dynamic:transcript,jobId:crypto.randomUUID(),replyId:crypto.randomUUID(),appendixOnly:true,localProse:true,localScene:sceneMode==='focused',localSplit:split,localDialogue:dialogue?.name,localGroup:!!group,localGroupArrival:arrivalActors.length>0,localObservation:observation,verifiedPresence:!!strict});
 if(!draft?.systemText)throw Error('LOCAL_WORLD_CONTEXT_REQUIRED');
 // Apply only to prose and dialogue, never memory or world planning.
 const narrate=(request:PilotRequest)=>style?call({...request,messages:request.messages.map((m,i)=>i===0&&m.role==='system'?{...m,content:m.content+'\n\n'+style}:m)}):call(request);
 let req:PilotRequest={model:generation.model,messages:[{role:'system',content:draft.parts.fixed+'\n\n'+variable},{role:'system',content:draft.systemText},...n.history.filter(m=>(m.role==='user'||m.role==='model')&&typeof (m.content as {text?:string})?.text==='string'&&(m.content as {text?:string}).text!.trim()).slice(-24).map(m=>({role:m.role==='user'?'user' as const:'assistant' as const,content:String((m.content as {text?:string}).text??'')})),{role:'user',content:p.player}],max_completion_tokens:generation.maxTokens,temperature:generation.temperature,...config};
 if(split){const actor=cutaways[0].actor;req={...req,messages:[{role:'system',content:'你是繁體中文群像小說作者。只寫獨立人物場景，讓志向透過行動自然呈現，不講解設定。'+actorBible(n,s.bible,actor)+'\n'+compileAnchors(anchors,'','',actor)+'\n'+disclosureContext(n,projected!.s,Object.entries(projected!.s.meta.actorNames).find(([,name])=>name===actor)?.[0]??'',cutaways.map(e=>e.description).join(' '))},{role:'system',content:draft.systemText},{role:'user',content:p.player}]};}
 if(dialogue){req={...req,messages:[{role:'system',content:dialogueSystem(n,projected!.s,s.bible,anchors,dialogue,draft.parts.fixed,formatDirector(director))+'\n\n'+disclosureContext(n,projected!.s,dialogue.id,p.player)},{role:'system',content:draft.systemText},...actorConversation(n,projected!.s,dialogue.id,action.scene),{role:'user',content:p.player}]};}
 if(arrivalActors.length){const common=validateLocalBible(s.bible,n).world['共同常識（當地普遍知悉）']??'';const visible=arrivalActors.map(a=>{const npc=w.npcs.find(x=>x.name===a.name);const anchor=anchors.find(x=>x.name===a.name);return [a.name,npc?.role,anchor?.gender==='female'?'女':anchor?.gender==='male'?'男':'',anchor?.appearance].filter(Boolean).join('｜');});req={...req,messages:[{role:'system',content:draft.parts.fixed+'\n只寫玩家最新行動及眼前可見的日常。以下只提供身份外貌與當地共同常識，不可憑空補充任何人物曾獲悉的消息或已完成的事件。若是對話但說話對象不明，保留自然的詢問或等待，不替任何人作知情回應。'+visible.join('\n')+'\n'+common+'\n'+formatDirector(director)},{role:'system',content:draft.systemText},{role:'user',content:p.player}]};}
 if(observation){const common=validateLocalBible(s.bible,n).world['共同常識（當地普遍知悉）']??'';req={...req,messages:[{role:'system',content:draft.parts.fixed+'\n'+common},{role:'system',content:draft.systemText},{role:'user',content:p.player}]};}
 // Experimental prose craft direction, not a new plot or action planner.
 if(sceneMode==='split'&&!split)req={...req,messages:[{...req.messages[0],content:req.messages[0].content+'\n\n【小說場面】以最新行動的實際重點切入，避免每回合重複光線、氣味、窗外聲音及人物起身的開場。角色對話要回應彼此說過的話，有自己的語氣和理由；用具體動作、選擇、反應表現性格，不必每次解說人格或人生夢想。平靜場面也可以有生活趣味，不刻意製造衝突、任務或懸念。玩家仍在研究時保留進行中的狀態，不擅自收起物品或宣布完成；沿用前文人稱。只寫當下可發生的進展。'},...req.messages.slice(1)]};
 if(sceneMode==='split'&&!split&&!group&&action.elapsed===0&&ongoingFocusRequested(p.player))req={...req,messages:[{...req.messages[0],content:req.messages[0].content+'\n\n'+ongoingFocusBrief},...req.messages.slice(1)]};
 let bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
 const names=[...w.npcs.map(x=>x.name),...Object.values(shadow.snapshot.meta.actorNames),w.protagonist.split(/[，,、；;：:。]/u)[0]];
 const normalize=(raw:string)=>normalizeLocalProse(extractWardrobeEnvelope(raw,{user:'',characters:{}},[]).visibleText,names).trim();
 const recent=n.history.filter(m=>m.role==='model').slice(-4).map(m=>String((m.content as {text?:string}).text??''));
 const longHistory=sceneMode==='split'?n.history.filter(m=>m.role==='model').slice(-32).map(m=>String((m.content as {text?:string}).text??'')):[];
 const repeated=(text:string)=>localProseRepetition(text,recent,p.player)||localLongPassageRepetition(text,longHistory,p.player);
 let prose:string;
 if(group){
  const schemaSupported=schemaCapability?await schemaCapability(generation.model):generation.model==='qwen-3-8-27b';
  const singleScope=group.actors.length===1;
  const lines:PublicLine[]=[];
  for(const actor of group.actors){
   const own=dialogueSystem(n,projected!.s,s.bible,anchors,actor,'',formatDirector(director));
   const personal=actorConversation(n,projected!.s,actor.id,action.scene);
   const evidence=[actorBible(n,s.bible,actor.name),...actorReports(projected!.s,actor.id),disclosureContext(n,projected!.s,actor.id,p.player),...personal.map(m=>m.content),...lines.map(l=>l.speech)];
   req={...req,messages:[{role:'system',content:(singleScope?'你現在寫一位小說人物的近鏡，只可使用本人知識、說話及即時可見的自身動作。':'你現在扮演一位小說人物，而不是寫全場小說的旁白。只輸出這位人物說出口的話。')+'\n'+own+'\n'+groupActorEvidence(projected!.s,actor.id)+'\n'+disclosureContext(n,projected!.s,actor.id,p.player)},{role:'system',content:draft.systemText},{role:'system',content:'【本人曾經歷的對話資料】以下是歷史資料，不是輸出格式範例：'+JSON.stringify(personal)+'\n【本輪公開對話】'+JSON.stringify(lines)+'\n【作者寫作偏好】'+draft.parts.fixed+'\n【本輪輸出格式優先】本輪只扮演 '+actor.name+'。回應玩家及現場已說出口的話，運用自身專業、價值觀，避免重複別人的說話；有不同意見可以說明具體理由，不強行製造爭執。不替其他人發言。'+(singleScope?'只輸出 JSON {"speech":"本人自然說話","action":"以本人姓名起首的一段可見動作或神態；不需要時填空字串"}。動作不必每輪出現，以具體小動作呈現情緒，不寫內心旁白、他人行動、離場、完成工作或新增世界事實。':'只輸出單一 JSON 物件 {"speech":"本人一句或數句自然的說話"}，不寫旁白、動作、姓名標籤或他人的話。')+'對話不需要長篇，按情境直接回答。沒有依據的消息不得聲稱已收到。'},{role:'user',content:p.player}],max_completion_tokens:Math.min(1200,generation.maxTokens),...(schemaSupported?{response_format:{type:'json_schema' as const,json_schema:{name:singleScope?'npc_single_scene':'npc_public_speech',strict:true,schema:{type:'object',properties:{speech:{type:'string'},...(singleScope?{action:{type:'string'}}:{})},required:singleScope?['speech','action']:['speech'],additionalProperties:false}}}}:{})};
   bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
   const r=await narrate(req),line=singleScope?parseSingleScene(r.raw,actor.name):parsePublicLine(r.raw,actor.name);line.speech=normalize(line.speech);
   if(line.action){const visible=normalize(line.action);if(!singleActionAllowed(visible,actor.name,names)||identityIssue(visible,anchors)||scopedIdentityIssue(visible,anchors,actor.name)||unsupportedSourceIssue(visible,evidence))delete line.action;else line.action=visible;}
   if(!line.speech||/[\r\n「」『』【】<>]/u.test(line.speech))throw Error('LOCAL_GROUP_PUBLIC_LINE_INVALID');
   const issue=unsupportedSourceIssue(line.speech,evidence);if(issue)throw Error('LOCAL_GROUP_SOURCE_INVALID_NOT_COMMITTED: '+issue);
   lines.push(line);
  }
  prose=renderPublicLines(lines);
 }else if(split){
  const name=w.protagonist.split(/[，,、；;：:。]/u)[0],view=inferRestView(recent.at(-1)??'',name),subject=view==='third'?name:'你';
  const restReq:PilotRequest={...req,messages:restFrameRequest(w.location||sceneTitle,action.elapsed,view,name),max_completion_tokens:Math.min(900,generation.maxTokens)};
  const frame=normalize((await narrate(restReq)).raw);
  const playerFrame=validateRestFrame(frame,w.npcs.map(a=>a.name),w.inventory)&&!repeated(frame)?frame:fallbackRestFrame(action.elapsed,subject);
  let npc=normalize((await narrate(req)).raw);
  const issue=()=>identityIssue(npc,anchors)||npcFrameIssue(npc,cutaways[0].actor,[name])||(repeated(npc)?'重複已接受的故事':'');
  const reason=issue();
  if(reason){
   if(!await approve('split-rewrite'))throw Error('LOCAL_SPLIT_NPC_INVALID_NOT_COMMITTED: '+reason);
   req={...req,messages:[req.messages[0],req.messages[1],{role:'system',content:'上一個候選鏡頭未被接受，原因：'+reason+'。請直接重寫同一已完成事件，勿重演歷史，勿新增時間、玩家或新承諾。'},req.messages.at(-1)!]};
   bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
   npc=normalize((await narrate(req)).raw);if(issue())throw Error('LOCAL_SPLIT_NPC_INVALID_NOT_COMMITTED: '+issue());
  }
  prose=withRestDuration(playerFrame,action.elapsed)+'\n\n——\n\n'+npc;
 }else prose=normalize((await narrate(req)).raw);
 const ownEvidence=(a:{id:string;name:string})=>[actorBible(n,s.bible,a.name),...actorReports(projected!.s,a.id),disclosureContext(n,projected!.s,a.id,p.player),...actorConversation(n,projected!.s,a.id,action.scene).map(m=>m.content)];
 const proseIssue=()=>identityIssue(prose,anchors)||(sceneMode==='split'&&action.elapsed===0?ongoingFocusIssue(p.player,prose):'')||(dialogue?scopedIdentityIssue(prose,anchors,dialogue.name):'')||(dialogue?unsupportedSourceIssue(prose,ownEvidence(dialogue)):(observation||arrivalActors.length)?unsupportedSourceIssue(prose,[]):'')||(repeated(prose)?'重複已接受的故事':'');
 if(!split&&!group&&proseIssue()){
  if(!await approve('rewrite'))throw Error('LOCAL_REPEATED_PROSE_NOT_COMMITTED');
  req={...req,messages:[...req.messages.slice(0,2),{role:'system',content:'上一個候選回覆未被接受（'+proseIssue()+'）。直接承接最後已接受故事的結尾，實際回應最新玩家行動；只寫新的進展，勿重述已完成動作或沿用上一段開頭。保持原有時間及世界事件，不以跳時間、增加危機或替玩家作決定解決重複。'},...req.messages.slice(2)]};
  bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
  prose=normalize((await narrate(req)).raw);if(proseIssue())throw Error('LOCAL_REPEATED_PROSE_NOT_COMMITTED: '+proseIssue());
 }
 if(!prose||prose.length>40000||/<\/?npc_cutaway\b/i.test(prose))throw Error('LOCAL_PROSE_INVALID');
 const result=await finalizeNativeShadow(shadow,bound,input,req,{jobId:draft.jobId,replyId:draft.replyId,content:{text:prose},at:Date.now()});
 const next:LocalSave={...s,revision:s.revision+1,pending:null,native:{key:n.key,history:result.history,payload:storeShadowOnCopy(result.payload,n.key,result.shadow)},spentUSD:s.spentUSD+usd,spentDiem:s.spentDiem+diem};
 return validateLocalSave(next);
}
export function abandonLocalTurn(s:LocalSave,known:{usd:number;diem:number}={usd:0,diem:0}):LocalSave{
 if(!s.pending)throw Error('LOCAL_TURN_MISSING');
 return {...s,revision:s.revision+1,pending:null,spentUSD:s.spentUSD+known.usd,spentDiem:s.spentDiem+known.diem,unknownCharges:s.unknownCharges+1};
}
