/** Import the actual FileManager v4 archive as a local-only fork.
 * Read only all_data.json; never run or load archived assets/scripts. */
import {WORLDLINE_SETTING_KEY,parseWorldlineRegistry,scopedWorldlineRegistry} from './worldline.js';
import {WORLD_LEDGER_KEY,scopedWorldLedger} from './worldLedger.js';
import {nativeSeedContext,nativeSeedReview,initializeNativeShadow,type Native} from './worldRuntimeNativeBridgeLab.js';
import {storeShadowOnCopy} from './worldRuntimeServerBridgeLab.js';
import {COMPACT_NATIVE_SEED_PROMPT_R42} from './worldRuntimeCompactSeedR42.js';
import {LOCAL_FIXED,validateLocalSave,type LocalSave} from './worldRuntimeLocalR50.js';
import {resolveLocalGeneration,readPrimary} from './worldRuntimeLocalGenerationR56.js';
import type {PilotRequest} from './generationQueuePilot.js';
// The archive itself has no fixed byte cap. Only the selected JSON is decoded.
export const MAX_LOCAL_JSON_BYTES=256*1024*1024;
const object=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const safe=(s:unknown):s is string=>typeof s==='string'&&!!s&&s.length<=180&&!['__proto__','constructor','prototype'].includes(s)&&!/[\u0000-\u001f]/.test(s);
const fail=(s:string):never=>{throw Error(s);};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
const crcUpdate=(c:number,bytes:Uint8Array)=>{for(const v of bytes)c=(c>>>8)^crcTable[(c^v)&255];return c>>>0;};
const U16=0xffff,U32=0xffffffff,PAGE=256*1024;
const num64=(d:DataView,p:number)=>{const n=d.getBigUint64(p,true);if(n>BigInt(Number.MAX_SAFE_INTEGER))fail('ZIP64 位置超出瀏覽器支援範圍');return Number(n);};
const fits=(at:number,len:number,end:number)=>Number.isSafeInteger(at)&&Number.isSafeInteger(len)&&at>=0&&len>=0&&at<=end&&len<=end-at;
type ZipEntry={offset:number;compressed:number;expanded:number;method:number;crc:number;flags:number};
/** Read the end record, central directory in small pages, and stream the
 * selected entry. Never materialize the complete ZIP or any media entry.
 * Standard ZIP and single-volume ZIP64 are accepted. */
export async function openNativeArchive(source:Blob|ArrayBuffer){
 const blob=source instanceof Blob?source:new Blob([source]);
 const total=blob.size;
 if(!Number.isSafeInteger(total)||total<22)fail('ZIP 大小不支援');
 const read=async(at:number,len:number)=>{if(!fits(at,len,total))fail('ZIP 資料越界');const bytes=new Uint8Array(await blob.slice(at,at+len).arrayBuffer());if(bytes.length!==len)fail('ZIP 讀取不完整');return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);};
 const tailAt=Math.max(0,total-65557),tail=await read(tailAt,total-tailAt);
 let e=-1;for(let i=tail.byteLength-22;i>=0;i--)if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){e=i;break;}
 if(e<0||tail.getUint16(e+4,true)||tail.getUint16(e+6,true))fail('不支援分卷或損壞 ZIP');
 const endAt=tailAt+e;
 let count=tail.getUint16(e+10,true),size=tail.getUint32(e+12,true),start=tail.getUint32(e+16,true),directoryEnd=endAt;
 const diskCount=tail.getUint16(e+8,true);
 if(count===U16||diskCount===U16||size===U32||start===U32||start+size!==endAt){
  const locator=await read(endAt-20,20);
  if(locator.getUint32(0,true)!==0x07064b50||locator.getUint32(4,true)!==0||locator.getUint32(16,true)!==1)fail('不支援分卷或損壞 ZIP64');
  const zAt=num64(locator,8),z=await read(zAt,56);
  if(z.getUint32(0,true)!==0x06064b50||num64(z,4)<44||!fits(zAt,12+num64(z,4),endAt-20)||zAt+12+num64(z,4)!==endAt-20||z.getUint32(16,true)||z.getUint32(20,true)||num64(z,24)!==num64(z,32))fail('ZIP64 目錄損壞');
  count=num64(z,32);size=num64(z,40);start=num64(z,48);directoryEnd=zAt;
 }else if(diskCount!==count)fail('不支援分卷 ZIP');
 if(!fits(start,size,directoryEnd)||start+size!==directoryEnd||count>Math.floor(size/46))fail('ZIP 目錄損壞');
 // Cache small directory pages. Media data is never read.
 let cached:DataView|undefined,cacheAt=-1;
 const directory=async(at:number,len:number)=>{
  if(!fits(at,len,directoryEnd)||at<start)fail('ZIP 目錄越界');
  if(!cached||at<cacheAt||at+len>cacheAt+cached.byteLength){cacheAt=at;cached=await read(at,Math.min(directoryEnd-at,Math.max(PAGE,len)));}
  return new DataView(cached.buffer,cached.byteOffset+at-cacheAt,len);
 };
 const nameOf=(d:DataView,at:number,len:number)=>new TextDecoder().decode(new Uint8Array(d.buffer,d.byteOffset+at,len));
 let pos=start;const entries=new Map<string,ZipEntry>();
 for(let i=0;i<count;i++){
  const h=await directory(pos,46);
  if(h.getUint32(0,true)!==0x02014b50)fail('ZIP 目錄損壞');
  const nameLen=h.getUint16(28,true),extraLen=h.getUint16(30,true),commentLen=h.getUint16(32,true),len=46+nameLen+extraLen+commentLen;
  if(!fits(pos,len,directoryEnd))fail('ZIP 目錄越界');
  const d=await directory(pos,46+nameLen+extraLen);
  const name=nameOf(d,46,nameLen);
  if(name==='all_data.json'||/^(photos|attachments)\//.test(name)&&!name.endsWith('/')){
   if(entries.has(name))fail('ZIP 檔案名稱不唯一');
   let expanded=d.getUint32(24,true),compressed=d.getUint32(20,true),offset=d.getUint32(42,true),disk=d.getUint16(34,true);
   if(expanded===U32||compressed===U32||offset===U32||disk===U16){
    let k=46+nameLen,found=false;
    while(k+4<=d.byteLength){const tag=d.getUint16(k,true),n=d.getUint16(k+2,true),end=k+4+n;k+=4;if(end>d.byteLength)fail('ZIP64 額外資料損壞');
     if(tag===1){const take=()=>{if(k+8>end)fail('ZIP64 額外資料不完整');const v=num64(d,k);k+=8;return v;};
      if(expanded===U32)expanded=take();if(compressed===U32)compressed=take();if(offset===U32)offset=take();if(disk===U16){if(k+4>end)fail('ZIP64 分卷資料不完整');disk=d.getUint32(k,true);}found=true;break;
     }k=end;
    }if(!found)fail('ZIP64 缺少檔案位置');
   }
   if(disk)fail('不支援分卷 ZIP');
   entries.set(name,{offset,compressed,expanded,method:d.getUint16(10,true),crc:d.getUint32(16,true),flags:d.getUint16(8,true)});
  }
  pos+=len;
 }
 if(pos!==directoryEnd||!entries.has('all_data.json'))fail('找不到 all_data.json');
 const readEntry=async(name:string,max:number,mime='application/octet-stream')=>{
 const x=entries.get(name);if(!x)throw Error('ZIP 找不到檔案');
 if(x.flags&1||![0,8].includes(x.method)||!fits(x.offset,30,start))fail('ZIP 檔案不支援');
 if(x.expanded>max||x.compressed>max+1024*1024)fail('ZIP 內檔案超出讀取上限');
 const local=await read(x.offset,30),nameLen=local.getUint16(26,true),extraLen=local.getUint16(28,true);
 if(local.getUint32(0,true)!==0x04034b50||local.getUint16(8,true)!==x.method||local.getUint16(6,true)&1)fail('ZIP 標頭不一致');
 const from=x.offset+30+nameLen+extraLen;
 if(!fits(from,x.compressed,start)||nameOf(await read(x.offset+30,nameLen),0,nameLen)!==name)fail('ZIP 檔案位置不一致');
 if(x.method===0&&x.compressed!==x.expanded)fail('ZIP 檔案大小不一致');
 const stream=blob.slice(from,from+x.compressed).stream(),reader=(x.method===0?stream:stream.pipeThrough(new DecompressionStream('deflate-raw'))).getReader();
 const parts:Uint8Array<ArrayBuffer>[]=[];let length=0,crc=0xffffffff;
 try{for(;;){const r=await reader.read();if(r.done)break;length+=r.value.length;if(length>x.expanded||length>max)fail('ZIP 解壓大小超限');crc=crcUpdate(crc,r.value);parts.push(Uint8Array.from(r.value));}}finally{await reader.cancel().catch(()=>{});}
 if(length!==x.expanded||((crc^0xffffffff)>>>0)!==x.crc)fail('ZIP 檔案完整性檢查失敗');
 return new Blob(parts,{type:mime});
 };
 const jsonBlob=await readEntry('all_data.json',MAX_LOCAL_JSON_BYTES);
 const raw=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await jsonBlob.arrayBuffer()));
 return {raw,entries,readEntry};
}
export async function readNativeArchive(source:Blob|ArrayBuffer){return (await openNativeArchive(source)).raw;}
export function listNativeImports(raw:unknown){
 if(!object(raw)||raw.backupFormatVersion!==4||!object(raw.chatHistories)||!object(raw.appSettings))fail('只支援 Worldline 第4版備份格式');
 const a=raw as Record<string,any>,registry=parseWorldlineRegistry(a.appSettings[WORLDLINE_SETTING_KEY]);
 return Object.entries(registry.records).flatMap(([key,r])=>safe(key)&&r.world&&Array.isArray(a.chatHistories[key])?[{key,title:r.world.title,count:a.chatHistories[key].length,paused:r.world.paused}]:[]);
}
export async function prepareNativeImport(raw:unknown,key:string,sitePrimary?:string){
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
 const archivePrimary=readPrimary(a.appSettings.aigf4ChatModelSettingsV1);
 const req:PilotRequest={model:resolveLocalGeneration(undefined,sitePrimary,archivePrimary).model,messages:[{role:'system',content:COMPACT_NATIVE_SEED_PROMPT_R42+'\nactors 必須恰好 '+roster.length+' 項，依次逐字使用 '+JSON.stringify(roster)+'。'},{role:'user',content:JSON.stringify({title:w.title,premise:w.premise,location:w.location,player:w.protagonist,ability:w.ability,inventory:w.inventory,npcs:ctx.knownNpcNames.filter(x=>roster.includes(x.name)),worldRules:w.worldRules,facts:w.facts,threads:w.threads,evidence:ctx.evidence.slice(-60),recent:ctx.recent.map(m=>({...m,content:{text:m.content.text?.slice(-3000)}}))})}],max_completion_tokens:3200,temperature:.4,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 return {native:n,fixed,req,archivePrimary,title:w.title,count:history.length,roster,media:history.filter((m:any)=>m.content.imageUrl||m.content.imageAssetId||m.content.attachments?.length||m.content.videoUrl).length};
}
export async function initializeLocalImport(prepared:Awaited<ReturnType<typeof prepareNativeImport>>,raw:string,cost:{usd:number;diem:number}){
 if(![cost.usd,cost.diem].every(x=>Number.isFinite(x)&&x>=0))fail('模型費用未確認');
 const n=prepared.native,worldId='r25-import-'+crypto.randomUUID(),review=await nativeSeedReview(n,raw,worldId);
 if(JSON.stringify(review.actors.map(x=>x.name))!==JSON.stringify(prepared.roster))fail('NPC 名單與原有世界不一致');
 const shadow=await initializeNativeShadow(n,raw,worldId,review.reviewDigest);
 const save:LocalSave={schema:50,revision:0,native:{...n,payload:storeShadowOnCopy(n.payload,n.key,shadow)},fixed:prepared.fixed,...(prepared.archivePrimary?{archivePrimary:prepared.archivePrimary}:{}),pending:null,spentUSD:cost.usd,spentDiem:cost.diem,unknownCharges:0};
 return {save:await validateLocalSave(save),actors:review.actors.map(x=>x.name)};
}
