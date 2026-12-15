/** Portable local checkpoint: original accepted engine + binary media.
 * Stored ZIP entries avoid base64, network or recompressing media. */
import {validateLocalSave,type LocalSave} from './worldRuntimeLocalR50.js';
import {MAX_LOCAL_JSON_BYTES,type openNativeArchive} from './worldRuntimeLocalImportR51.js';
import {mediaKey,type LocalMedia} from './worldRuntimeLocalMediaR55.js';
const FORMAT='aigf-worldline-local-portable-v1',MAX_ITEM=128*1024*1024,MAX_TOTAL=512*1024*1024;
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;});
async function crc(blob:Blob){let c=0xffffffff;const r=blob.stream().getReader();try{for(;;){const x=await r.read();if(x.done)break;for(const v of x.value)c=(c>>>8)^table[(c^v)&255];}}finally{await r.cancel().catch(()=>{});}return (c^0xffffffff)>>>0;}
const safeMime=(m:unknown)=>typeof m==='string'&&/^image\/(png|jpeg|gif|webp|avif)$/.test(m)?m:'application/octet-stream';
const pathFor=(i:number)=>'attachments/local-portable/'+i+'.bin';
function mediaMeta(m:unknown,i:number){const v=m as Record<string,unknown>;if(!v||!['photo','attachment'].includes(String(v.kind))||typeof v.id!=='string'||!v.id||v.id.length>256||/[\\/\u0000-\u001f]/.test(v.id)||typeof v.name!=='string'||v.name.length>256||v.path!==pathFor(i)||!Number.isSafeInteger(v.size)||Number(v.size)<=0||Number(v.size)>MAX_ITEM)throw Error('LOCAL_PORTABLE_MEDIA_INVALID');return {kind:v.kind as LocalMedia['kind'],id:v.id,name:v.name,path:v.path as string,size:Number(v.size),mime:safeMime(v.mime)};}
function checkMedia(rows:ReturnType<typeof mediaMeta>[]){if(rows.length>40000||new Set(rows.map(x=>mediaKey(x.kind,x.id))).size!==rows.length||rows.reduce((s,x)=>s+x.size,0)>MAX_TOTAL)throw Error('LOCAL_PORTABLE_MEDIA_LIMIT');}
export const isPortableLocalArchive=(raw:unknown):boolean=>!!raw&&typeof raw==='object'&&(raw as {format?:unknown}).format===FORMAT;
export async function createLocalPortableZip(save:LocalSave,media:LocalMedia[],progress:(done:number,total:number)=>void=()=>{}){
 await validateLocalSave(save);if(save.pending)throw Error('LOCAL_PENDING_EXPORT');
 const {mediaId,...portable}=save;if(mediaId&&!media.length)throw Error('LOCAL_MEDIA_MISSING');
 const rows=media.map((m,i)=>mediaMeta({kind:m.kind,id:m.id,name:m.name,path:pathFor(i),size:m.blob.size,mime:m.blob.type},i));checkMedia(rows);
 const json=new Blob([JSON.stringify({format:FORMAT,save:portable,media:rows})]);if(json.size>MAX_LOCAL_JSON_BYTES)throw Error('本機 JSON 超過 256 MiB');
 const files=[{name:'all_data.json',blob:json},...media.map((m,i)=>({name:rows[i].path,blob:m.blob}))];
 const parts:BlobPart[]=[],central:BlobPart[]=[];let offset=0,cdSize=0;
 for(let i=0;i<files.length;i++){const f=files[i],n=new TextEncoder().encode(f.name),sum=await crc(f.blob),size=f.blob.size;
  if(offset+30+n.length+size>=0xffffffff)throw Error('LOCAL_PORTABLE_ZIP_LIMIT');
  const local=new Uint8Array(30),l=new DataView(local.buffer);l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,sum,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,n.length,true);
  const cd=new Uint8Array(46),d=new DataView(cd.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,sum,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);
  parts.push(local,n,f.blob);central.push(cd,n);offset+=local.length+n.length+size;cdSize+=cd.length+n.length;progress(i+1,files.length);
 }
 const e=new Uint8Array(22),d=new DataView(e.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,cdSize,true);d.setUint32(16,offset,true);
 return new Blob([...parts,...central,e],{type:'application/zip'});
}
export async function restoreLocalPortableZip(archive:Awaited<ReturnType<typeof openNativeArchive>>,progress:(done:number,total:number)=>void=()=>{}){
 const raw=archive.raw;if(!isPortableLocalArchive(raw)||!Array.isArray(raw.media)||!raw.save||raw.media.length>40000)throw Error('LOCAL_PORTABLE_INVALID');
 const save=await validateLocalSave(raw.save);if(save.pending)throw Error('LOCAL_PENDING_IMPORT');delete save.mediaId;
 const rows=raw.media.map(mediaMeta);checkMedia(rows);
 const media:LocalMedia[]=[];
 for(const row of rows){if(archive.entries.get(row.path)?.expanded!==row.size)throw Error('LOCAL_PORTABLE_MEDIA_SIZE');const blob=await archive.readEntry(row.path,MAX_ITEM,row.mime);if(blob.size!==row.size)throw Error('LOCAL_PORTABLE_MEDIA_SIZE');media.push({kind:row.kind,id:row.id,name:row.name,blob});progress(media.length,rows.length);}
 return {save,media};
}
