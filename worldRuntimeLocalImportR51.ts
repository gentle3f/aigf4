/** Import the actual FileManager v4 archive as a local-only fork.
 * Read only all_data.json; never run or load archived assets/scripts. */
import {WORLDLINE_SETTING_KEY,parseWorldlineRegistry,scopedWorldlineRegistry} from './worldline.js';
import {WORLD_LEDGER_KEY,scopedWorldLedger} from './worldLedger.js';
import {nativeSeedContext,nativeSeedReview,initializeNativeShadow,type Native} from './worldRuntimeNativeBridgeLab.js';
import {storeShadowOnCopy} from './worldRuntimeServerBridgeLab.js';
import {COMPACT_NATIVE_SEED_PROMPT_R42} from './worldRuntimeCompactSeedR42.js';
import {LOCAL_FIXED,LOCAL_MODEL,validateLocalSave,type LocalSave} from './worldRuntimeLocalR50.js';
import type {PilotRequest} from './generationQueuePilot.js';
const MAX=32*1024*1024;
const object=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const safe=(s:unknown):s is string=>typeof s==='string'&&!!s&&s.length<=180&&!['__proto__','constructor','prototype'].includes(s)&&!/[\u0000-\u001f]/.test(s);
const fail=(s:string):never=>{throw Error(s);};
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const v of bytes){c^=v;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
export async function readNativeArchive(buffer:ArrayBuffer){
 const u=new Uint8Array(buffer),d=new DataView(buffer);
 if(u.length<22||u.length>64*1024*1024)fail('ZIP 大小不支援');
 const s16=(p:number)=>d.getUint16(p,true),s32=(p:number)=>d.getUint32(p,true);
 let e=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(s32(i)===0x06054b50&&i+22+s16(i+20)===u.length){e=i;break;}
 if(e<0||s16(e+4)||s16(e+6)||s16(e+8)!==s16(e+10))fail('不支援分卷或損壞 ZIP');
 const count=s16(e+10),size=s32(e+12),start=s32(e+16);
 if(count>20000||start+size!==e)fail('ZIP 目錄不支援');
 let pos=start,entry:{offset:number;compressed:number;expanded:number;method:number;crc:number;flags:number}|undefined;
 for(let i=0;i<count;i++){
  if(pos+46>e||s32(pos)!==0x02014b50)fail('ZIP 目錄損壞');
  const end=pos+46+s16(pos+28)+s16(pos+30)+s16(pos+32);if(end>e)fail('ZIP 目錄越界');
  const name=new TextDecoder().decode(u.subarray(pos+46,pos+46+s16(pos+28)));
  if(name==='all_data.json'){
   if(entry||s16(pos+34))fail('ZIP 對話檔不唯一');
   entry={offset:s32(pos+42),compressed:s32(pos+20),expanded:s32(pos+24),method:s16(pos+10),crc:s32(pos+16),flags:s16(pos+8)};
  }pos=end;
 }
 if(pos!==e||!entry)fail('找不到 all_data.json');
 const x=entry!;if(x.flags&1||![0,8].includes(x.method)||x.expanded>MAX||x.compressed>MAX||x.offset+30>start||s32(x.offset)!==0x04034b50)fail('ZIP 對話檔不支援');
 if(s16(x.offset+8)!==x.method||s16(x.offset+6)&1)fail('ZIP 標頭不一致');
 const from=x.offset+30+s16(x.offset+26)+s16(x.offset+28),end=from+x.compressed;
 if(end>start||from>start)fail('ZIP 對話檔越界');
 const bytes=u.slice(from,end);let data:Uint8Array;
 if(x.method===0)data=bytes;
 else{
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks:Uint8Array[]=[];let total=0;
  try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>x.expanded||total>MAX)fail('ZIP 解壓大小超限');chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
  data=new Uint8Array(total);let at=0;for(const c of chunks){data.set(c,at);at+=c.length;}
 }
 if(data.length!==x.expanded||crc32(data)!==x.crc)fail('ZIP 對話檔完整性檢查失敗');
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
export function listNativeImports(raw:unknown){
 if(!object(raw)||raw.backupFormatVersion!==4||!object(raw.chatHistories)||!object(raw.appSettings))fail('只支援 Worldline 第4版備份格式');
 const a=raw as Record<string,any>,registry=parseWorldlineRegistry(a.appSettings[WORLDLINE_SETTING_KEY]);
 return Object.entries(registry.records).flatMap(([key,r])=>safe(key)&&r.world&&Array.isArray(a.chatHistories[key])?[{key,title:r.world.title,count:a.chatHistories[key].length,paused:r.world.paused}]:[]);
}
export async function prepareNativeImport(raw:unknown,key:string){
 if(!listNativeImports(raw).some(x=>x.key===key))fail('找不到選定世界');
 const a=raw as Record<string,any>,history=structuredClone(a.chatHistories[key]),settings:Record<string,string>={};
 if(history.length<2||history.length>20000||history.some((m:any)=>!object(m)||!safe(m.id)||!['user','model','system','god-mode'].includes(m.role)||!Number.isSafeInteger(m.createdAt)||m.createdAt<1||!object(m.content))||new Set(history.map((m:any)=>m.id)).size!==history.length)fail('舊存檔訊息身份或順序未能確認；原檔不變');
 if(history.at(-1)?.role!=='model'||typeof history.at(-1)?.content?.text!=='string'||!history.at(-1).content.text.trim())fail('請使用最後一輪已完成的存檔');
 const reg=scopedWorldlineRegistry(a.appSettings[WORLDLINE_SETTING_KEY],key),w=reg.records[key].world!;
 if(w.paused)fail('此世界已暫停，請從原版啟用後重新匯出');
 settings[WORLDLINE_SETTING_KEY]=JSON.stringify(reg);
 settings[WORLD_LEDGER_KEY]=JSON.stringify(scopedWorldLedger(a.appSettings[WORLD_LEDGER_KEY],key));
 const promptKey='aigfWorldline2FullPrompt:'+key,directorKey='aigfWorldlineDirectorV1:'+key;
 let fixed=LOCAL_FIXED;
 // Preserve explicit fixed/standing settings if included in archive, never
 // carry a stale one-turn variable override into the new baseline.
 if(typeof a.appSettings[promptKey]==='string'){try{const v=JSON.parse(a.appSettings[promptKey]);if(typeof v.fixedPrompt==='string'&&v.fixedPrompt.length<=16000)fixed=v.fixedPrompt;}catch{}}
 if(typeof a.appSettings[directorKey]==='string'&&a.appSettings[directorKey].length<20000)settings[directorKey]=a.appSettings[directorKey];
 const n:Native={key,payload:{appSettings:settings},history};
 const ctx=await nativeSeedContext(n),names=ctx.knownNpcNames.map(x=>x.name),roster=names.filter(x=>x&&names.filter(y=>y===x).length===1).slice(0,8);
 if(roster.length<3)fail('此存檔未有三位已確認的 NPC，暫不自動建立世界引擎');
 const req:PilotRequest={model:LOCAL_MODEL,messages:[{role:'system',content:COMPACT_NATIVE_SEED_PROMPT_R42+'\nactors 必須恰好 '+roster.length+' 項，依次逐字使用 '+JSON.stringify(roster)+'。'},{role:'user',content:JSON.stringify({title:w.title,premise:w.premise,location:w.location,player:w.protagonist,ability:w.ability,inventory:w.inventory,npcs:ctx.knownNpcNames.filter(x=>roster.includes(x.name)),worldRules:w.worldRules,facts:w.facts,threads:w.threads,evidence:ctx.evidence.slice(-60),recent:ctx.recent.map(m=>({...m,content:{text:m.content.text?.slice(-3000)}}))})}],max_completion_tokens:3200,temperature:.4,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 return {native:n,fixed,req,title:w.title,count:history.length,roster,media:history.filter((m:any)=>m.content.imageUrl||m.content.imageAssetId||m.content.attachments?.length||m.content.videoUrl).length};
}
export async function initializeLocalImport(prepared:Awaited<ReturnType<typeof prepareNativeImport>>,raw:string,cost:{usd:number;diem:number}){
 if(![cost.usd,cost.diem].every(x=>Number.isFinite(x)&&x>=0))fail('模型費用未確認');
 const n=prepared.native,worldId='r25-import-'+crypto.randomUUID(),review=await nativeSeedReview(n,raw,worldId);
 if(JSON.stringify(review.actors.map(x=>x.name))!==JSON.stringify(prepared.roster))fail('NPC 名單與原有世界不一致');
 const shadow=await initializeNativeShadow(n,raw,worldId,review.reviewDigest);
 const save:LocalSave={schema:50,revision:0,native:{...n,payload:storeShadowOnCopy(n.payload,n.key,shadow)},fixed:prepared.fixed,pending:null,spentUSD:cost.usd,spentDiem:cost.diem,unknownCharges:0};
 return {save:await validateLocalSave(save),actors:review.actors.map(x=>x.name)};
}
