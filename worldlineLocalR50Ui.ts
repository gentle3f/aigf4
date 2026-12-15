import {createLocalHarbor,validateLocalSave,startLocalTurn,completeLocalTurn,abandonLocalTurn,type LocalSave} from './worldRuntimeLocalR50.js';
import {openLocalR50Store} from './worldRuntimeLocalStoreR50.js';
import {readNativeShadow} from './worldRuntimeServerBridgeLab.js';
import type {PilotRequest} from './generationQueuePilot.js';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const status=(v:string)=>{$('status').textContent=v;};
let store:Awaited<ReturnType<typeof openLocalR50Store>>,save:LocalSave,busy=false;
const allowed=import.meta.env?.VITE_AIGF_WORLD_RUNTIME_CANDIDATE==='1'&&import.meta.env?.VITE_AIGF_ATOMIC_TARGET==='pilot';
function render(){
 const s=readNativeShadow(save.native.payload,save.native.key)!;
 $('state').textContent='已確認世界時間 T'+s.snapshot.world.loop.lab.tick+'h　｜　完成 '+s.accepted.length+' 回合';
 const story=$('story');story.replaceChildren();
 for(const m of save.native.history){const a=document.createElement('article');a.className=m.role==='user'?'user':'';const label=document.createElement('strong');label.textContent=m.role==='user'?'你':'旁白';a.append(label,document.createTextNode(String((m.content as {text?:string}).text??'')));story.append(a);}
 $('fixed') instanceof HTMLTextAreaElement&&(($<HTMLTextAreaElement>('fixed')).value=save.fixed);
 $<HTMLButtonElement>('send').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('discard').hidden=!save.pending||busy;
 $<HTMLButtonElement>('save-fixed').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('import').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('export').disabled=busy;
 $<HTMLTextAreaElement>('player').disabled=busy||!!save.pending;
}
async function sync(){const row=await store.read();if(!row)throw Error('LOCAL_SAVE_MISSING');save=await validateLocalSave(row.save);render();return row;}
async function init(){
 store=await openLocalR50Store();const old=await store.read();
 if(!old){try{await store.install(await createLocalHarbor(),null);}catch(e){if(!await store.read())throw e;}}
 await sync();$('auth').hidden=true;$('game').hidden=false;
 status(save.pending?'上次未完成回合仍保留，可能已收費。可手動放棄後再輸入，不會自動重送。':'本機故事已載入。');
}
const lock=async<T>(fn:()=>Promise<T>):Promise<T>=>{if(!navigator.locks)throw Error('瀏覽器不支援本機回合鎖');return navigator.locks.request('aigf-r50-local-game',{ifAvailable:true},async l=>{if(!l)throw Error('另一個分頁正在處理回合');return fn();});};
async function direct(req:PilotRequest){
 // Synchronous authenticated proxy only; no queue parameter, no VPS or cloud RPC.
 const r=await fetch('/api/venice-chat',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...req,stream:false}),signal:AbortSignal.timeout(240000)});
 if(!r.ok)throw Error('模型請求失敗 HTTP '+r.status);
 const j=await r.json(),choice=j.choices?.[0],raw=choice?.message?.content,cost=j.cost;
 if(j.model!==req.model||choice?.finish_reason!=='stop'||typeof raw!=='string'||!raw.trim()||!cost||![cost.usd,cost.diem].every(x=>Number.isFinite(x)&&x>=0))throw Error('模型回覆未完整或費用未確認，本輪不會提交');
 return {raw,usd:cost.usd as number,diem:cost.diem as number};
}
$<HTMLFormElement>('login').onsubmit=async e=>{e.preventDefault();try{const password=$<HTMLInputElement>('password');const r=await fetch('/api/unlock',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.value})});password.value='';if(!r.ok)throw Error('網站密碼不正確');await init();}catch(e){status(String(e));}};
$('send').onclick=async()=>{if(busy)return;const player=$<HTMLTextAreaElement>('player'),text=player.value.trim();if(!text)return;busy=true;render();try{
 await lock(async()=>{await sync();if(save.pending)throw Error('請先處理未完成回合');const base=save,pending=startLocalTurn(base,text);await store.install(pending,base.revision);save=pending;render();status('正在即時生成小說…');
 const next=await completeLocalTurn(pending,async req=>{status('正在向模型請求'+(req.max_completion_tokens===3200?'小說正文':'世界準備')+'…');return direct(req);},phase=>window.confirm('本輪有額外世界準備請求（'+phase+'），是否繼續？'),async cost=>{await store.receipt(pending.pending!.id,cost);});
 await store.install(next,pending.revision);save=next;player.value='';status('已保存本機故事及世界狀態。');});
 }catch(e){status(String(e)+'。未確認的回合不會自動重試。');}finally{busy=false;try{await sync();}catch(e){status(String(e));}}};
$('discard').onclick=async()=>{if(busy||!confirm('放棄未完成回合？模型可能已收費。已接受的故事不受影響。'))return;try{await lock(async()=>{const row=await sync();const next=abandonLocalTurn(row.save,row.known);await store.install(next,row.save.revision);await sync();status('已放棄未完成回合，未推進世界時間。');});}catch(e){status(String(e));}};
$('save-fixed').onclick=async()=>{const fixed=$<HTMLTextAreaElement>('fixed').value;try{await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');await store.install({...save,fixed,revision:save.revision+1},save.revision);await sync();status('已保存寫作設定。');});}catch(e){status(String(e));}};
$('export').onclick=async()=>{try{await sync();if(save.pending)throw Error('請先處理未完成回合再匯出');const u=URL.createObjectURL(new Blob([JSON.stringify(save,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='worldline-local-r50-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){status(String(e));}};
$('import').onclick=()=>$<HTMLInputElement>('file').click();
$<HTMLInputElement>('file').onchange=async()=>{const input=$<HTMLInputElement>('file'),file=input.files?.[0];input.value='';if(!file)return;try{if(file.size>10*1024*1024)throw Error('存檔過大');const candidate=await validateLocalSave(JSON.parse(await file.text()));if(candidate.pending)throw Error('不能匯入未完成回合');if(!confirm('以所選 R50 存檔取代本機 Beta 故事？不會影響原版。'))return;await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');await store.install({...candidate,revision:save.revision+1},save.revision);await sync();status('已匯入本機 Beta 存檔。');});}catch(e){status(String(e));}};
(async()=>{try{if(!allowed){status('此頁只在獨立 Beta 預覽環境啟用。');return;}const r=await fetch('/api/session',{credentials:'same-origin'});if(!r.ok)throw Error('網站登入檢查失敗');if((await r.json()).authenticated)await init();else $('auth').hidden=false;}catch(e){status(String(e));}})();
