import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {openNativeArchive} from './worldRuntimeLocalImportR51.js';
export type LocalMedia={kind:'photo'|'attachment';id:string;name:string;blob:Blob};
type Archive=Awaited<ReturnType<typeof openNativeArchive>>;
const MAX_ITEM=128*1024*1024,MAX_TOTAL=512*1024*1024;
const images:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif'};
const cleanId=(v:unknown):v is string=>typeof v==='string'&&!!v&&v.length<=256&&!/[\\/\u0000-\u001f]/.test(v);
export const mediaKey=(kind:LocalMedia['kind'],id:string)=>kind+':'+id;
export async function extractLocalMedia(archive:Archive,native:Native,onProgress:(done:number,total:number)=>void=()=>{}){
 const wanted=new Map<string,{kind:LocalMedia['kind'];id:string;name:string;mime:string}>();
 for(const m of native.history){
  const c=m.content as {imageAssetId?:string;attachments?:{assetId?:string;name?:string;mimeType?:string}[]};
  if(cleanId(c.imageAssetId))wanted.set(mediaKey('photo',c.imageAssetId),{kind:'photo',id:c.imageAssetId,name:c.imageAssetId,mime:''});
  if(Array.isArray(c.attachments))for(const a of c.attachments)if(cleanId(a?.assetId))wanted.set(mediaKey('attachment',a.assetId),{kind:'attachment',id:a.assetId,name:typeof a.name==='string'?a.name.slice(0,255):a.assetId,mime:typeof a.mimeType==='string'?a.mimeType:''});
 }
 const index=new Map<string,string[]>();
 for(const path of archive.entries.keys()){
  const parts=path.split('/');if(parts.length!==3)continue;
  const [folder,owner,file]=parts;if(!owner||!file||owner==='.'||owner==='..'||file==='.'||file==='..')continue;
  const id=file.replace(/\.[^.]+$/,'');const kind=folder==='photos'?'photo':folder==='attachments'?'attachment':null;if(!kind)continue;
  const key=mediaKey(kind,id);if(wanted.has(key)){const arr=index.get(key)??[];arr.push(path);index.set(key,arr);}
 }
 const media:LocalMedia[]=[],missing:string[]=[];let total=0,done=0;
 for(const [key,w] of wanted){
  const paths=index.get(key)??[],scoped=paths.filter(path=>{const owner=path.split('/')[1];return owner===native.key||owner===encodeURIComponent(native.key);});
  // FileManager deduplicates IDs globally; accept unique cross-folder path only
  // if the selected history actually references that exact asset ID.
  const path=scoped.length===1?scoped[0]:!scoped.length&&paths.length===1?paths[0]:undefined;
  if(!path){missing.push(key);onProgress(++done,wanted.size);continue;}
  const entry=archive.entries.get(path)!;
  if(entry.expanded>MAX_ITEM||total+entry.expanded>MAX_TOTAL)throw Error('所選世界附件超出本機匯入上限（單檔 128 MiB、合計 512 MiB）');
  const ext=path.split('.').at(-1)!.toLowerCase();
  // Only known raster images render inline; other files are opaque downloads.
  const mime=images[ext]??'application/octet-stream';
  const blob=await archive.readEntry(path,MAX_ITEM,mime);
  if(!blob.size){missing.push(key);onProgress(++done,wanted.size);continue;}
  total+=blob.size;media.push({kind:w.kind,id:w.id,name:w.kind==='photo'?path.split('/').at(-1)!:w.name,blob});
  onProgress(++done,wanted.size);
 }
 return {media,missing,total};
}
