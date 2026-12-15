/** Browser-local native Worldline engine. No cloud, VPS, server job or
 * external storage; injected direct model transport. Atomic persistence
 * is the caller's responsibility. */
import {makeWorldline,recordWorldlineTurn,updateWorldlineRegistry,WORLDLINE_SETTING_KEY,getWorldline,buildWorldlineVariablePrompt} from './worldline.js';
import {nativeSeedReview,initializeNativeShadow,prepareNativeShadow,bindNativeShadow,finalizeNativeShadow,type Native} from './worldRuntimeNativeBridgeLab.js';
import {readNativeShadow,storeShadowOnCopy} from './worldRuntimeServerBridgeLab.js';
import {inspectShadow} from './worldRuntimeCloudBridgeLab.js';
import {nativeTranscript,nextNativeProposal,appendProposal,previewNativeDynamic,type DynamicTranscript} from './worldRuntimeNativeDynamicLab.js';
import {resolveAction} from './worldRuntimeDynamicLab.js';
import {normalizeLocalProse,localProseRepetition} from './worldRuntimeLocalQualityR57.js';
import {extractWardrobeEnvelope} from './wardrobe.js';
import type {PilotRequest} from './generationQueuePilot.js';
import {WORLD_LEDGER_KEY,compileWorldLedger} from './worldLedger.js';
import {compilePlayerPace} from './worldPacingLab.js';
import {readDirector,formatDirector} from './worldlineDirector.js';
import {prepareLocalMemory,applyLocalMemory,localSources} from './worldRuntimeLocalMemoryR57.js';
import {validateLocalBible,compileLocalBible,actorBible,type LocalBible} from './worldRuntimeLocalBibleR60.js';
import {validateRestCycle} from './worldRuntimeLocalRestR59.js';
import {resolveLocalGeneration,type LocalGenerationSettings} from './worldRuntimeLocalGenerationR56.js';
export const LOCAL_KEY='local-r50-harbor';
export const LOCAL_FIXED='你是互動小說旁白。以自然繁體中文創作有畫面、有節奏的長篇網文，人物應有自己的志向、反應、生活與技藝。保持既有身份、能力、財產與因果。玩家自由選擇行動及節奏，不能代玩家作重大決定。不要把所有事情硬連到主線或反派，不要每次用懸念收尾。';
export const LOCAL_MODEL=resolveLocalGeneration().model;
export type LocalSave={schema:50;revision:number;mediaId?:string;bible?:LocalBible;generation?:LocalGenerationSettings;archivePrimary?:string;native:Native;fixed:string;pending:null|{id:string;player:string;startedAt:number};spentUSD:number;spentDiem:number;unknownCharges:number};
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
export async function completeLocalTurn(s:LocalSave,generate:Generate,approve:(phase:string)=>boolean|Promise<boolean>,onReceipt:(cost:Result)=>Promise<void>|void=()=>{},sitePrimary?:string):Promise<LocalSave>{
 await validateLocalSave(s);const p=s.pending;if(!p)throw Error('LOCAL_TURN_MISSING');
 const generation=resolveLocalGeneration(s.generation,sitePrimary,s.archivePrimary);
 let n=s.native;const shadow=readNativeShadow(n.payload,n.key)!,w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key)!;
 const action=resolveAction(shadow.snapshot,p.player);let transcript:DynamicTranscript=nativeTranscript(p.player,p.id,action.elapsed,action.scene,true,true);
 let usd=0,diem=0;
 const call=async(req:PilotRequest)=>{const r=await generate(req);if(!r.raw.trim()||![r.usd,r.diem].every(x=>Number.isFinite(x)&&x>=0))throw Error('LOCAL_PROVIDER_RESULT_INVALID');usd+=r.usd;diem+=r.diem;await onReceipt(r);return r;};
 // Optional bounded extraction, included in the same final atomic commit.
 if(shadow.accepted.length>0&&shadow.accepted.length%4===0){const memory=prepareLocalMemory(n,generation.model,'automatic');if(memory&&await approve('memory')){const r=await call(memory.req);n=applyLocalMemory(n,memory,r.raw).native;}}
 const input:Native={...n,history:[...n.history,{id:p.id,role:'user',createdAt:p.startedAt,content:{text:p.player}}]};
 const config={reasoning_effort:'none' as const,venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off' as const,enable_web_scraping:false,enable_web_citations:false}};
 for(let i=0;;i++){
  const proposal=nextNativeProposal(shadow.snapshot,transcript,n.history);
  if(!proposal)break;
  if(i>=2)throw Error('LOCAL_PROPOSAL_LIMIT');
  if(!await approve(proposal.phase))throw Error('LOCAL_PROPOSAL_CANCELLED');
  let messages=proposal.messages;
  if(proposal.phase==='reflecting'&&s.bible){const name=JSON.parse(messages[1].content).name;const notes=actorBible(n,s.bible,name);if(notes)messages=[{...messages[0],content:messages[0].content+'\n\n'+notes},...messages.slice(1)];}
  const r=await call({model:generation.model,messages,max_completion_tokens:proposal.phase==='interpreting'?1600:proposal.phase==='reflecting'?3000:6200,temperature:.4,...config});
  transcript=appendProposal(shadow.snapshot,transcript,{phase:proposal.phase,...r});
 }
 const sources=localSources(n);
 const projected=s.bible?previewNativeDynamic(shadow.snapshot,transcript):undefined;
 const priorEvents=new Set(shadow.snapshot.world.loop.lab.outcomes.map((_,i)=>shadow.snapshot.world.worldId+':event:'+i));
 const freshActors=projected?.prep.visible.filter(e=>!priorEvents.has(e.id)).map(e=>{const i=Number(e.id.split(':').at(-1)),o=projected.prep.next.loop.lab.outcomes[i];return o?projected.s.meta.actorNames[o.actorId]??'':'';}).join(' ')??'';
 const variable=[buildWorldlineVariablePrompt(w),compileWorldLedger(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,sources,p.player,10000,w.canonArchived),compileLocalBible(n,s.bible,p.player,(shadow.snapshot.meta.scenes.find(x=>x.id===action.scene)?.title??w.location)+' '+freshActors),compilePlayerPace(sources,p.player),formatDirector(readDirector({getItem:k=>n.payload.appSettings[k]??null,setItem:()=>{},removeItem:()=>{}},n.key))].filter(Boolean).join('\n\n');
 const draft=await prepareNativeShadow(shadow,input,{fixed:s.fixed,variable,turn:w.turnCount},{enabled:true,...action,dynamic:transcript,jobId:crypto.randomUUID(),replyId:crypto.randomUUID(),appendixOnly:true,localProse:true});
 if(!draft?.systemText)throw Error('LOCAL_WORLD_CONTEXT_REQUIRED');
 let req:PilotRequest={model:generation.model,messages:[{role:'system',content:draft.parts.fixed+'\n\n'+variable},{role:'system',content:draft.systemText},...n.history.filter(m=>(m.role==='user'||m.role==='model')&&typeof (m.content as {text?:string})?.text==='string'&&(m.content as {text?:string}).text!.trim()).slice(-24).map(m=>({role:m.role==='user'?'user' as const:'assistant' as const,content:String((m.content as {text?:string}).text??'')})),{role:'user',content:p.player}],max_completion_tokens:generation.maxTokens,temperature:generation.temperature,...config};
 let bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
 const names=[...w.npcs.map(x=>x.name),...Object.values(shadow.snapshot.meta.actorNames),w.protagonist.split(/[，,、；;：:。]/u)[0]];
 const normalize=(raw:string)=>normalizeLocalProse(extractWardrobeEnvelope(raw,{user:'',characters:{}},[]).visibleText,names).trim();
 const recent=n.history.filter(m=>m.role==='model').slice(-4).map(m=>String((m.content as {text?:string}).text??''));
 let prose=normalize((await call(req)).raw);
 if(localProseRepetition(prose,recent,p.player)){
  if(!await approve('rewrite'))throw Error('LOCAL_REPEATED_PROSE_NOT_COMMITTED');
  req={...req,messages:[...req.messages.slice(0,2),{role:'system',content:'上一個候選回覆重複了既有段落，未被接受。直接承接最後已接受故事的結尾，實際回應最新玩家行動；只寫新的進展，勿重述已完成動作或沿用上一段開頭。保持原有時間及世界事件，不以跳時間、增加危機或替玩家作決定解決重複。'},...req.messages.slice(2)]};
  bound=await bindNativeShadow(draft,req);if(!bound)throw Error('LOCAL_WORLD_BINDING_FAILED');
  prose=normalize((await call(req)).raw);if(localProseRepetition(prose,recent,p.player))throw Error('LOCAL_REPEATED_PROSE_NOT_COMMITTED');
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
