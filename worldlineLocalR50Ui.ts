import {editor40,apply40,raw40,prompt40} from './worldlineStyle40.js';
let style40:ReturnType<typeof editor40>|undefined;
import {slot38,go38,bind38,mount38,withBook38,context38,protect38,checkReply38,import38} from './worldlineNovel38.js';
let undo38:LocalSave|undefined,after38=-1;
import {createLocalHarbor,validateLocalSave,startLocalTurn,completeLocalTurn,abandonLocalTurn,type LocalSave,type LocalNarrativeMode} from './worldRuntimeLocalR50.js';
import {openLocalR50Store} from './worldRuntimeLocalStoreR50.js';
import {readNativeShadow} from './worldRuntimeServerBridgeLab.js';
import type {PilotRequest} from './generationQueuePilot.js';
import {openNativeArchive,listNativeImports,prepareNativeImport,initializeLocalImport,MAX_LOCAL_JSON_BYTES} from './worldRuntimeLocalImportR51.js';
import {getWorldline,WORLDLINE_SETTING_KEY} from './worldline.js';
import {WORLD_FIELDS,CHARACTER_FIELDS,bibleRoster,bibleEvidence,validateLocalBible,updateLocalBible,prepareBibleDraft,parseBibleDraft,parseBibleFields,type BibleFields} from './worldRuntimeLocalBibleR60.js';
import {ensembleRoster,prepareEnsemble,parseEnsembleDraft,approveEnsemble,replaceRelations} from './worldRuntimeLocalEnsembleR61.js';
import {localMemoryStatus} from './worldRuntimeLocalMemoryR57.js';
import {getSitePrimary,resolveLocalGeneration,defaultLocalGeneration,LOCAL_DEFAULT_MODEL,type LocalGenerationSettings} from './worldRuntimeLocalGenerationR56.js';
import {listVeniceTextModels} from './venice.js';
import {CHAT_MODEL_SETTINGS_STORAGE_KEY} from './chatModelSettings.js';
import {createLocalPortableZip,isPortableLocalArchive,restoreLocalPortableZip} from './worldRuntimeLocalPortableR55.js';
import {extractLocalMedia,mediaKey,type LocalMedia} from './worldRuntimeLocalMediaR55.js';
import {readDirector,saveDirector,type DirectorPreferences} from './worldlineDirector.js';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const status=(v:string)=>{$('status').textContent=v;$('director-status').textContent=v;$('bible-status').textContent=v;$('ensemble-status').textContent=v;};
let store:Awaited<ReturnType<typeof openLocalR50Store>>,save:LocalSave,busy=false,archive:unknown,showAll=false;
let archiveReader:Awaited<ReturnType<typeof openNativeArchive>>|undefined,loadedMediaId:string|undefined;
let mediaLinks=new Map<string,{asset:LocalMedia;url:string}>();
function clearMedia(){for(const v of mediaLinks.values())URL.revokeObjectURL(v.url);mediaLinks.clear();}
async function loadMedia(id:string|undefined){if(id===loadedMediaId)return;const media=await store.readMedia(id);clearMedia();for(const asset of media)mediaLinks.set(mediaKey(asset.kind,asset.id),{asset,url:URL.createObjectURL(asset.blob)});loadedMediaId=id;renderedHistory=undefined;}
function appendMedia(a:HTMLElement,raw:unknown){const c=raw as {imageAssetId?:string;imageUrl?:string;videoUrl?:string;attachments?:{assetId:string;name?:string}[]};const add=(kind:LocalMedia['kind'],id:string,name:string)=>{const v=mediaLinks.get(mediaKey(kind,id));if(!v){const label=document.createElement('small');label.className='missing-media';label.textContent='未有本機檔案：'+name;a.append(label);return;}if(v.asset.blob.type.startsWith('image/')){const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt=name;img.src=v.url;img.className='story-image';a.append(img);}const link=document.createElement('a');link.href=v.url;link.download=v.asset.name.replace(/[\\/\u0000-\u001f]/g,'_');link.className='story-attachment';link.textContent='下載 '+name;a.append(link);};if(c.imageAssetId)add('photo',c.imageAssetId,'故事圖片');else if(c.imageUrl){const label=document.createElement('small');label.className='missing-media';label.textContent='舊圖片網址未有本機檔案';a.append(label);}if(Array.isArray(c.attachments))for(const item of c.attachments)if(item&&typeof item.assetId==='string')add('attachment',item.assetId,typeof item.name==='string'?item.name:'附件');if(c.videoUrl){const label=document.createElement('small');label.className='missing-media';label.textContent='影片網址未有本機檔案';a.append(label);}}
let renderedHistory:LocalSave['native']['history']|undefined,renderedPending='',renderedAll=false,renderedKey='',fixedBaseline:string|undefined,fixedKey='';
const noteScopes=['standing','next'] as const;
type NoteScope=typeof noteScopes[number];
let directorBaseline:DirectorPreferences|undefined;
const noteInput=(scope:NoteScope)=>$<HTMLTextAreaElement>('director-'+scope);
const directorStore=(settings:Record<string,string>)=>({getItem:(k:string)=>settings[k]??null,setItem:(k:string,v:string)=>{settings[k]=v;},removeItem:(k:string)=>{delete settings[k];}});
const notes=()=>readDirector(directorStore(save.native.payload.appSettings),save.native.key);
const noteDirty=(scope:NoteScope)=>directorBaseline!==undefined&&noteInput(scope).value!==(directorBaseline[scope]?.text??'');
const renderNotes=()=>{const current=notes();for(const scope of noteScopes){if(!directorBaseline||!noteDirty(scope)){noteInput(scope).value=current[scope]?.text??'';if(directorBaseline)directorBaseline[scope]=current[scope];}noteInput(scope).disabled=busy||!!save.pending;$<HTMLButtonElement>('save-'+scope).disabled=busy||!!save.pending;$<HTMLButtonElement>('clear-'+scope).disabled=busy||!!save.pending;$('dirty-'+scope).textContent=noteDirty(scope)?'有未儲存修改':current[scope]?'已生效':'未設定';}if(!directorBaseline)directorBaseline=current;};
const draftDirty=()=>fixedBaseline!==undefined&&$<HTMLTextAreaElement>('fixed').value!==fixedBaseline;
const scrollLatest=()=>{const story=$('story');story.scrollTop=story.scrollHeight;};
const allowed=import.meta.env?.VITE_AIGF_WORLD_RUNTIME_CANDIDATE==='1'&&import.meta.env?.VITE_AIGF_ATOMIC_TARGET==='pilot';
let generationKey='',generationBaseline='';
type NarrativeChoice=LocalNarrativeMode|'verified';
let narrativeKey='',narrativeBaseline:NarrativeChoice|undefined;
const narrativeInput=()=>$<HTMLSelectElement>('narrative-mode');
const narrativeChoice=(s:LocalSave):NarrativeChoice=>s.narrativeMode==='experimental'&&s.presenceMode==='verified'?'verified':s.narrativeMode??'stable';
function renderNarrative(){const mode=narrativeChoice(save);if(narrativeKey!==save.native.key||!narrativeBaseline||narrativeInput().value===narrativeBaseline){narrativeInput().value=mode;narrativeKey=save.native.key;narrativeBaseline=mode;}narrativeInput().disabled=busy||!!save.pending;$<HTMLButtonElement>('narrative-save').disabled=busy||!!save.pending;$('narrative-active').textContent='小說引擎：'+(mode==='verified'?'嚴格 NPC 認知模式 R74（實驗）':mode==='experimental'?'實驗模式 R70（可切回穩定）':'穩定模式 R61');}

const generationInputs=():LocalGenerationSettings=>({model:$<HTMLSelectElement>('generation-model').value,maxTokens:Number($<HTMLInputElement>('generation-tokens').value),temperature:Number($<HTMLInputElement>('generation-temperature').value)});
function generationOption(model:string){const select=$<HTMLSelectElement>('generation-model');if(model&&!Array.from(select.options).some(o=>o.value===model)){const opt=document.createElement('option');opt.value=model;opt.textContent=model;select.append(opt);}}
function renderGeneration(){renderNarrative();const stored=save.generation??defaultLocalGeneration(),signature=JSON.stringify(stored);if(generationKey!==save.native.key||!generationBaseline||generationBaseline!==signature&&JSON.stringify(generationInputs())===generationBaseline){generationOption(stored.model);$<HTMLSelectElement>('generation-model').value=stored.model;$<HTMLInputElement>('generation-tokens').value=String(stored.maxTokens);$<HTMLInputElement>('generation-temperature').value=String(stored.temperature);generationKey=save.native.key;generationBaseline=signature;}const effective=resolveLocalGeneration(save.generation,getSitePrimary(),save.archivePrimary);$('generation-active').textContent='目前生效：'+effective.model+' ｜ '+effective.maxTokens+' tokens';$<HTMLOptionElement>('generation-follow').textContent='跟隨主站預設（'+resolveLocalGeneration({...defaultLocalGeneration(),model:''},getSitePrimary(),save.archivePrimary).model+'）';for(const id of ['generation-model','generation-tokens','generation-temperature','generation-save','generation-refresh'])($<HTMLButtonElement>(id)).disabled=busy||!!save.pending;}
let bibleTarget='',bibleWorld='',bibleName='',bibleBaseline='{}';
const bibleDialog=()=>$<HTMLDialogElement>('bible-dialog');
const fieldsNow=()=>Object.fromEntries(Array.from($('bible-fields').querySelectorAll<HTMLTextAreaElement>('textarea[data-field]')).map(x=>[x.dataset.field!,x.value]).filter(([,v])=>v.trim()));
const bibleDirty=()=>bibleDialog().open&&JSON.stringify(fieldsNow())!==bibleBaseline;
function setBibleFields(fields:BibleFields){const box=$('bible-fields');box.replaceChildren();for(const field of (bibleTarget?CHARACTER_FIELDS:WORLD_FIELDS)){const label=document.createElement('label');label.className='director-field';label.textContent=field;const input=document.createElement('textarea');input.dataset.field=field;input.rows=3;input.maxLength=800;input.value=fields[field]??'';input.oninput=()=>{$('bible-dirty').textContent=bibleDirty()?'尚未保存':'';};label.append(input);box.append(label);}}
function savedBibleFields(){const b=validateLocalBible(save.bible,save.native);return bibleTarget?b.characters[bibleTarget]??{}:b.world;}
function loadBibleTarget(id:string){bibleTarget=id;bibleWorld=save.native.key;bibleName=id?bibleRoster(save.native).find(a=>a.id===id)?.name??'':'';setBibleFields(savedBibleFields());bibleBaseline=JSON.stringify(fieldsNow());$('bible-dirty').textContent='';$('bible-evidence').textContent=bibleEvidence(save.native,id);}
function checkBibleBase(){if(save.pending||save.native.key!==bibleWorld||bibleTarget&&bibleRoster(save.native).find(a=>a.id===bibleTarget)?.name!==bibleName)throw Error('故事或人物已變更，請重新開啟設定簿');const current=savedBibleFields();const sorted=Object.fromEntries((bibleTarget?CHARACTER_FIELDS:WORLD_FIELDS).filter(k=>current[k]).map(k=>[k,current[k]]));if(JSON.stringify(sorted)!==bibleBaseline)throw Error('設定已由另一分頁修改，請重新開啟設定簿');}
function renderBibleControls(){for(const id of ['bible-open','bible-save','bible-draft','bible-target','bible-close'])($<HTMLButtonElement>(id)).disabled=busy||!!save.pending;for(const input of $('bible-fields').querySelectorAll('textarea'))input.disabled=busy||!!save.pending;}
$('bible-open').onclick=()=>{if(busy||save.pending)return;const select=$<HTMLSelectElement>('bible-target');select.replaceChildren(new Option('世界背景',''),...bibleRoster(save.native).map(a=>new Option(a.name+'｜'+a.role,a.id)));select.value='';loadBibleTarget('');bibleDialog().showModal();};
$<HTMLSelectElement>('bible-target').onchange=()=>{const select=$<HTMLSelectElement>('bible-target');if(bibleDirty()&&!confirm('放棄尚未保存的設定？')){select.value=bibleTarget;return;}loadBibleTarget(select.value);};
function closeBible(){if(busy)return;if(!bibleDirty()||confirm('放棄尚未保存的設定？'))bibleDialog().close();}
$('bible-close').onclick=closeBible;
bibleDialog().oncancel=e=>{e.preventDefault();closeBible();};
$('bible-save').onclick=async()=>{if(busy)return;try{const fields=parseBibleFields(fieldsNow(),bibleTarget?'character':'world');await lock(async()=>{await sync();checkBibleBase();const bible=updateLocalBible(save.native,save.bible,bibleTarget,fields);const next=await validateLocalSave({...save,bible,revision:save.revision+1});await store.install(next,save.revision);save=next;loadBibleTarget(bibleTarget);await sync();status('設定已確認並保存。');});}catch(e){status(String(e));}};
$('bible-draft').onclick=async()=>{if(busy||!confirm('使用目前模型額外生成一次設定草稿，會產生模型費用。草稿不會自動成為設定。是否繼續？'))return;busy=true;render();try{await lock(async()=>{await sync();checkBibleBase();const prior=parseBibleFields(fieldsNow(),bibleTarget?'character':'world'),model=resolveLocalGeneration(save.generation,getSitePrimary(),save.archivePrimary).model,req=prepareBibleDraft(save.native,updateLocalBible(save.native,save.bible,bibleTarget,prior),bibleTarget,model);
 // Persist charge uncertainty before the network call, never auto-resend.
 const pendingCharge={...save,revision:save.revision+1,unknownCharges:save.unknownCharges+1};await store.install(pendingCharge,save.revision);save=pendingCharge;status('正在向 '+model+' 生成設定草稿…');
 const result=await direct(req);
 const charged={...save,revision:save.revision+1,unknownCharges:save.unknownCharges-1,spentUSD:save.spentUSD+result.usd,spentDiem:save.spentDiem+result.diem};await store.install(charged,save.revision);save=charged;
 setBibleFields(parseBibleDraft(result.raw,bibleTarget,prior));$('bible-dirty').textContent='草稿待確認';status('草稿已生成。請核對已有故事，修改後按確認並保存。');});}catch(e){status('設定草稿未保存：'+String(e));}finally{busy=false;await sync().catch(e=>status(String(e)));}};

const ensembleDialog=()=>$<HTMLDialogElement>('ensemble-dialog'),candidateInput=()=>$<HTMLTextAreaElement>('ensemble-candidate'),relationInput=()=>$<HTMLTextAreaElement>('ensemble-relations');
let ensembleBase='',ensembleKey='',ensembleDraftIds:string[]=[],ensembleOriginalRelations='';
const ensembleSelected=()=>Array.from($('ensemble-roster').querySelectorAll<HTMLInputElement>('input:checked')).map(x=>x.value);
const ensembleDirty=()=>ensembleDialog().open&&(!!candidateInput().value.trim()||relationInput().value!==ensembleOriginalRelations);
function resetEnsemble(){const b=validateLocalBible(save.bible,save.native);ensembleKey=save.native.key;ensembleBase=JSON.stringify(b);candidateInput().value='';ensembleDraftIds=[];relationInput().value=JSON.stringify(b.relations??[],null,2);ensembleOriginalRelations=relationInput().value;}
function checkEnsemble(){if(save.pending||save.native.key!==ensembleKey||JSON.stringify(validateLocalBible(save.bible,save.native))!==ensembleBase)throw Error('故事或設定已變更，請重新開啟群像設定');}
function renderEnsembleControls(){for(const id of ['ensemble-open','ensemble-close','ensemble-draft','ensemble-save','ensemble-replace','ensemble-candidate','ensemble-relations'])($<HTMLButtonElement>(id)).disabled=busy||!!save.pending;for(const i of $('ensemble-roster').querySelectorAll('input'))i.disabled=busy||!!save.pending;}
$('ensemble-open').onclick=()=>{if(busy||save.pending)return;resetEnsemble();const roster=bibleRoster(save.native),box=$('ensemble-roster');box.replaceChildren();for(const [i,a] of roster.entries()){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=a.id;c.checked=i<6;c.style.width='auto';l.style.display='block';l.append(c,document.createTextNode(' '+a.name+'｜'+a.role));c.onchange=()=>{if(candidateInput().value.trim()){if(!confirm('修改人物選擇會清除未保存草稿，是否繼續？')){c.checked=!c.checked;return;}candidateInput().value='';ensembleDraftIds=[];}};box.append(l);}$('ensemble-names').textContent=roster.map(a=>a.id+'＝'+a.name).join('；');ensembleDialog().showModal();};
function closeEnsemble(){if(!busy&&(!ensembleDirty()||confirm('放棄尚未保存的群像設定？')))ensembleDialog().close();}
$('ensemble-close').onclick=closeEnsemble;ensembleDialog().oncancel=e=>{e.preventDefault();closeEnsemble();};
$('ensemble-draft').onclick=async()=>{if(busy)return;try{const ids=ensembleSelected();ensembleRoster(save.native,ids);if(relationInput().value!==ensembleOriginalRelations)throw Error('請先保存或放棄關係修改');if(candidateInput().value.trim()&&!confirm('取代未保存草稿？'))return;if(!confirm('使用目前模型生成一批群像設定，會產生模型費用；需確認後才生效。'))return;busy=true;render();await lock(async()=>{await sync();checkEnsemble();const model=resolveLocalGeneration(save.generation,getSitePrimary(),save.archivePrimary).model,req=prepareEnsemble(save.native,save.bible,ids,model);
 const pending={...save,revision:save.revision+1,unknownCharges:save.unknownCharges+1};await store.install(pending,save.revision);save=pending;status('正在生成群像設定草稿…');const r=await direct(req);
 const charged={...save,revision:save.revision+1,unknownCharges:save.unknownCharges-1,spentUSD:save.spentUSD+r.usd,spentDiem:save.spentDiem+r.diem};await store.install(charged,save.revision);save=charged;
 candidateInput().value=JSON.stringify(parseEnsembleDraft(r.raw,save.native,save.bible,ids),null,2);ensembleDraftIds=ids;status('群像草稿已生成，待確認。');});}catch(e){status(String(e));}finally{busy=false;await sync().catch(e=>status(String(e)));}};
$('ensemble-save').onclick=async()=>{if(busy)return;try{if(relationInput().value!==ensembleOriginalRelations)throw Error('請先保存或放棄關係修改');const raw=candidateInput().value,ids=ensembleDraftIds.length?ensembleDraftIds:ensembleSelected();await lock(async()=>{await sync();checkEnsemble();const bible=approveEnsemble(raw,save.native,save.bible,ids),next=await validateLocalSave({...save,bible,revision:save.revision+1});await store.install(next,save.revision);save=next;resetEnsemble();await sync();status('群像設定已確認並保存。');});}catch(e){status(String(e));}};
$('ensemble-replace').onclick=async()=>{if(busy)return;try{if(candidateInput().value.trim())throw Error('請先保存或放棄群像草稿');const raw=relationInput().value;await lock(async()=>{await sync();checkEnsemble();const bible=replaceRelations(raw,save.native,save.bible),next=await validateLocalSave({...save,bible,revision:save.revision+1});await store.install(next,save.revision);save=next;resetEnsemble();await sync();status('人物關係已更新。');});}catch(e){status(String(e));}};

function render(){
 style40?.update(raw40(save),busy||!!save.pending);
 const back=$('nl-undo');if(back)back.hidden=busy||!undo38||save.revision!==after38||!!save.pending;
 const s=readNativeShadow(save.native.payload,save.native.key)!;
 $('state').textContent=(getWorldline(save.native.payload.appSettings[WORLDLINE_SETTING_KEY],save.native.key)?.title??'世界')+'｜接駁後 T'+s.snapshot.world.loop.lab.tick+'h　｜　自主引擎完成 '+s.accepted.length+' 回合';
 const story=$('story'),key=save.native.key,history=save.native.history,pending=save.pending?.id??'';
 if(fixedKey!==key)directorBaseline=undefined;
 const world=getWorldline(save.native.payload.appSettings[WORLDLINE_SETTING_KEY],key);
 $('world-info').textContent=world?['目前位置：'+(world.location||'未記錄'),'能力：'+(world.ability||'未記錄'),'物品：'+(world.inventory.join('、')||'無'),'已知人物：'+(world.npcs.map(n=>n.name).join('、')||'無')].join('\n'):'';
 const memory=localMemoryStatus(save.native);$('memory-status').textContent='長期記憶：已整理 '+memory.processed+'／'+memory.total+' 條文字訊息'+(memory.partial?'（'+memory.partial+' 條部分整理）':'')+'；每 4 個已完成回合檢查舊訊息，額外請求先確認。';
 $('usage').textContent='本機累計模型費用：US$'+save.spentUSD.toFixed(4)+(save.spentDiem?' ／ '+save.spentDiem+' DIEM':'')+(save.unknownCharges?' ｜ '+save.unknownCharges+' 次未確認收費':'');
 // Do not recreate the long transcript when only busy state or controls change.
 const unchanged=renderedKey===key&&renderedAll===showAll&&renderedPending===pending&&renderedHistory?.length===history.length&&renderedHistory?.at(-1)?.id===history.at(-1)?.id;
 if(!unchanged){
  const keepScroll=renderedKey===key&&renderedAll!==showAll,oldHeight=story.scrollHeight,oldTop=story.scrollTop;
  story.replaceChildren();
  if(!showAll&&history.length>100){const more=document.createElement('button');more.textContent='顯示全部 '+history.length+' 條訊息';more.className='secondary';more.onclick=()=>{showAll=true;render();};story.append(more);}
  for(const m of (showAll?history:history.slice(-100))){const a=document.createElement('article');a.className=m.role==='user'?'user':'';a.dataset.messageId=m.id;const label=document.createElement('strong');label.textContent=m.role==='user'?'你':m.role==='model'?'旁白':m.role==='god-mode'?'導演':'系統';a.append(label,document.createTextNode(String((m.content as {text?:string}).text??'')));appendMedia(a,m.content);story.append(a);}
  if(save.pending){const a=document.createElement('article');a.className='user pending';a.id='pending-message';const label=document.createElement('strong');label.textContent=busy?'你・生成中':'你・尚未完成';a.append(label,document.createTextNode(save.pending.player));story.append(a);}
  renderedHistory=history;renderedPending=pending;renderedAll=showAll;renderedKey=key;
  if(keepScroll)story.scrollTop=oldTop+story.scrollHeight-oldHeight;else scrollLatest();
 }
 if(save.pending){const label=$('pending-message')?.querySelector('strong');if(label)label.textContent=busy?'你・生成中':'你・尚未完成';}
 if(fixedKey!==key||fixedBaseline===undefined||(!draftDirty()&&fixedBaseline!==save.fixed)){
  $<HTMLTextAreaElement>('fixed').value=save.fixed;fixedBaseline=save.fixed;fixedKey=key;
 }
 $('fixed-dirty').textContent=draftDirty()?'有未儲存修改':'';
 renderNotes();renderGeneration();renderBibleControls();renderEnsembleControls();
 $<HTMLButtonElement>('send').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('discard').hidden=!save.pending||busy;
 $<HTMLButtonElement>('save-fixed').disabled=busy||!!save.pending;
 $<HTMLTextAreaElement>('fixed').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('import').disabled=busy||!!save.pending;
 $<HTMLButtonElement>('export').disabled=busy;
 $<HTMLTextAreaElement>('player').disabled=busy||!!save.pending;
}
$<HTMLTextAreaElement>('fixed').oninput=()=>{$('fixed-dirty').textContent=draftDirty()?'有未儲存修改':'';};
function resetView(){if(ensembleDialog().open)ensembleDialog().close();if(bibleDialog().open)bibleDialog().close();generationKey='';generationBaseline='';narrativeKey='';narrativeBaseline=undefined;showAll=false;renderedHistory=undefined;fixedBaseline=undefined;directorBaseline=undefined;fixedKey='';renderedKey='';$('search-results').replaceChildren();$<HTMLInputElement>('search-history').value='';}
const confirmDraftLoss=()=>!(style40?.dirty()||(narrativeBaseline&&narrativeInput().value!==narrativeBaseline)||ensembleDirty()||bibleDirty()||draftDirty()||noteScopes.some(noteDirty)||(generationBaseline&&JSON.stringify(generationInputs())!==generationBaseline))||confirm('旁白設定尚未儲存，是否放棄修改？');
async function sync(){const row=await store.read();if(!row)throw Error('LOCAL_SAVE_MISSING');save=await validateLocalSave(row.save);await loadMedia(save.mediaId);render();$('previous').hidden=!(await store.previous())||busy||!!save.pending;return row;}
async function init(){
 store=await openLocalR50Store(slot38);const old=await store.read();
 if(slot38){if(!old){status('找不到這個本機小說存檔。');const back=document.createElement('button');back.textContent='返回原有世界';back.onclick=()=>go38();$('status').after(back);return;}await bind38(old.save);}
 if(!old){try{await store.install(await createLocalHarbor(),null);}catch(e){if(!await store.read())throw e;}}
 await sync();mount38(()=>save,()=>!busy&&!save.pending&&confirmDraftLoss()&&(!$<HTMLTextAreaElement>('player').value.trim()||confirm('放棄未送出嘅輸入？')),status);
 if(slot38){
 style40=editor40($('nl-session'),'nl-mode',raw40(save),async(value:string)=>{
  const expected=raw40(save),key=save.native.key;
  await lock(async()=>{
   await sync();
   if(busy||save.pending||key!==save.native.key||expected!==raw40(save))throw Error('故事或風格已變更，請重新載入。');
   const next=await validateLocalSave({...apply40(save,value),revision:save.revision+1});
   await store.install(next,save.revision);save=next;render();
  });
 });
 render();
 const undo=document.createElement('button');undo.textContent='退回上一回合';undo.className='secondary';$('nl-session').append(undo);
 undo.onclick=async()=>{if(busy||!undo38||!confirmDraftLoss()||!confirm('退回最近一回合？已付費用會保留。'))return;
 try{await lock(async()=>{await sync();if(!undo38||save.revision!==after38||save.pending)throw Error('進度或設定已變更，不能退回');
 const prior=await validateLocalSave({...undo38,revision:save.revision+1,spentUSD:save.spentUSD,spentDiem:save.spentDiem,unknownCharges:save.unknownCharges});
 await store.install(prior,save.revision);undo38=undefined;await sync();status('已退回上一回合。')})}catch(e){status(String(e))}};undo.id='nl-undo';undo.hidden=true;}
 $('auth').hidden=true;$('game').hidden=false;
 status(save.pending?'上次未完成回合仍保留，可能已收費。可手動放棄後再輸入，不會自動重送。':'本機故事已載入。');
}
const lock=async<T>(fn:()=>Promise<T>):Promise<T>=>{if(!navigator.locks)throw Error('瀏覽器不支援本機回合鎖');return navigator.locks.request('aigf-r50-local-game',{ifAvailable:true},async l=>{if(!l)throw Error('另一個分頁正在處理回合');return fn();});};
// Read provider capability only for a group request. Do not infer
// structured-output support from a model's name or silently switch models.
async function groupSchemaCapability(model:string){
 try{
  const r=await fetch('/api/venice-models',{credentials:'same-origin',signal:AbortSignal.timeout(20000)});
  if(!r.ok)return false;
  const j=await r.json(),m=Array.isArray(j.data)?j.data.find((x:any)=>x.id===model):undefined;
  return m?.model_spec?.capabilities?.supportsResponseSchema===true&&m.model_spec.offline!==true&&m.model_spec.capabilities.supportsE2EE!==true;
 }catch{return false;}
}
async function direct(req:PilotRequest){
 if(slot38)req=protect38(save,req) as PilotRequest;
 // Synchronous authenticated proxy only; no queue parameter, no VPS or cloud RPC.
 const r=await fetch('/api/venice-chat',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...req,...(req.model===LOCAL_DEFAULT_MODEL?{reasoning_effort:undefined}:{}),stream:false}),signal:AbortSignal.timeout(240000)});
 if(r.status===429){const h=r.headers.get('Retry-After');const delay=h&&/^\d{1,6}$/.test(h)?'（服務商建議 '+h+' 秒後再試）':'';throw Error('模型服務暫時限制請求 HTTP 429'+delay+'，本輪保留，不會自動重送');}
 if(!r.ok)throw Error('模型請求失敗 HTTP '+r.status);
 const j=await r.json(),choice=j.choices?.[0],raw=choice?.message?.content,cost=j.cost;
 if(j.model!==req.model||choice?.finish_reason!=='stop'||typeof raw!=='string'||!raw.trim()||!cost||![cost.usd,cost.diem].every(x=>Number.isFinite(x)&&x>=0))throw Error('模型回覆未完整或費用未確認，本輪不會提交');
 if(slot38){try{checkReply38(save,raw)}catch(e){if(save.pending)await store.receipt(save.pending.id,cost);throw e;}}return {raw,usd:cost.usd as number,diem:cost.diem as number};
}
$<HTMLFormElement>('login').onsubmit=async e=>{e.preventDefault();try{const password=$<HTMLInputElement>('password');const r=await fetch('/api/unlock',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:password.value})});password.value='';if(!r.ok)throw Error('網站密碼不正確');await init();}catch(e){status(String(e));}};
$('send').onclick=async()=>{if(busy)return;const player=$<HTMLTextAreaElement>('player'),text=player.value.trim();if(!text)return;busy=true;render();try{
 await lock(async()=>{await sync();if(save.pending)throw Error('請先處理未完成回合');const evidence=context38(save,text);const base=save,pending=startLocalTurn(base,text);await store.install(pending,base.revision);save=pending;render();status('正在即時生成小說…');
 const next=await completeLocalTurn(pending,async req=>{status('正在向 '+req.model+' 請求生成…');return direct(req);},phase=>window.confirm(phase==='memory'?'整理較舊的故事記憶需額外一次模型請求，是否整理？取消仍可繼續本輪小說。':phase==='rewrite'?'候選小說出現重複或人物連貫性問題，未提交。是否額外請求一次重新生成？':phase==='group-dialogue'?'多人對話將分開生成各角色的反應（最多三次模型請求），避免互相讀取私人記憶。是否繼續？':phase==='split-scene'?'本輪有新完成的 NPC 事件。是否額外生成一個獨立鏡頭？取消則使用單次生成。':phase==='split-rewrite'?'獨立 NPC 鏡頭出現問題，未提交。是否額外請求一次修正？':'本輪有額外世界準備請求（'+phase+'），是否繼續？'),async cost=>{await store.receipt(pending.pending!.id,cost);},getSitePrimary(),undefined,groupSchemaCapability,evidence,slot38?prompt40(base):'');
 await store.install(next,pending.revision);if(slot38){undo38=base;after38=next.revision;}save=next;player.value='';status('已保存本機故事及世界狀態。');});
 }catch(e){status(String(e)+'。未確認的回合不會自動重試。');}finally{busy=false;try{await sync();}catch(e){status(String(e));}}};
$('discard').onclick=async()=>{if(busy||!confirm('放棄未完成回合？模型可能已收費。已接受的故事不受影響。'))return;try{await lock(async()=>{const row=await sync();const next=abandonLocalTurn(row.save,row.known);await store.install(next,row.save.revision);$<HTMLTextAreaElement>('player').value=row.save.pending?.player??'';await sync();status('已放棄未完成回合，未推進世界時間。');});}catch(e){status(String(e));}};
$('save-fixed').onclick=async()=>{const fixed=$<HTMLTextAreaElement>('fixed').value;try{await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');await store.install({...save,fixed,revision:save.revision+1},save.revision);fixedBaseline=fixed;await sync();status('已保存寫作設定。');});}catch(e){status(String(e));}};
// Reuse the original Worldline director data format without touching localStorage/cloud.
for(const scope of noteScopes){
 noteInput(scope).oninput=()=>{$('dirty-'+scope).textContent=noteDirty(scope)?'有未儲存修改':'已儲存';};
 const persist=async(clear=false)=>{if(busy||!directorBaseline)return;const value=clear?'':noteInput(scope).value,expected=directorBaseline[scope]?.id;
 try{await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');if(notes()[scope]?.id!==expected)throw Error('導演設定已在其他分頁更新，請重新載入後再修改。');
 const appSettings={...save.native.payload.appSettings};const updated=saveDirector(directorStore(appSettings),save.native.key,scope,value);
 const candidate=await validateLocalSave({...save,revision:save.revision+1,native:{...save.native,payload:{...save.native.payload,appSettings}}});
 await store.install(candidate,save.revision);directorBaseline![scope]=updated[scope];noteInput(scope).value=updated[scope]?.text??'';await sync();status(value.trim()?'已保存導演指令。':'已清除導演指令。');});}catch(e){status(String(e));}};
 $('save-'+scope).onclick=()=>persist();$('clear-'+scope).onclick=()=>persist(true);
}
$('director-open').onclick=()=>{const d=$<HTMLDialogElement>('director-dialog');if(!d.open)d.showModal();};
$('director-close').onclick=()=>$<HTMLDialogElement>('director-dialog').close();
$('search-button').onclick=()=>{
 const q=$<HTMLInputElement>('search-history').value.trim().toLocaleLowerCase(),out=$('search-results');out.replaceChildren();if(!q||!save)return;
 const matches=save.native.history.filter(m=>String((m.content as {text?:string}).text??'').toLocaleLowerCase().includes(q));
 const summary=document.createElement('p');summary.textContent='找到 '+matches.length+' 條訊息'+(matches.length>50?'，顯示最近 50 條':'');out.append(summary);
 for(const m of matches.slice(-50).reverse()){const button=document.createElement('button');button.className='secondary search-result';const text=String((m.content as {text?:string}).text??''),at=text.toLocaleLowerCase().indexOf(q);button.textContent=(m.role==='user'?'你：':'旁白：')+text.slice(Math.max(0,at-30),at+100);button.onclick=()=>{showAll=true;render();const target=Array.from($('story').querySelectorAll<HTMLElement>('article[data-message-id]')).find(a=>a.dataset.messageId===m.id);if(target){target.scrollIntoView({block:'center'});target.classList.add('search-hit');setTimeout(()=>target.classList.remove('search-hit'),1800);}};out.append(button);}
};
$<HTMLInputElement>('search-history').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('search-button').click();}};
$('narrative-save').onclick=async()=>{if(busy)return;try{const value=narrativeInput().value;if(value!=='stable'&&value!=='experimental'&&value!=='verified')throw Error('無效小說引擎');const expected=narrativeBaseline,key=narrativeKey;if(value===expected)return;if(value!=='stable'&&!confirm(value==='verified'?'啟用嚴格 NPC 認知模式？未確認人物在場時，會先觀察或尋找；已確認後才進行獨立對話。多人場景可能需要額外生成。只影響往後回合，可切回其他模式。':'啟用實驗小說引擎？只影響往後回合。部分場景需額外生成，會先確認；人物知情、時間及文筆仍可能出錯。可隨時切回穩定模式。')){narrativeInput().value=expected??'stable';return;}await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');if(save.native.key!==key||narrativeChoice(save)!==expected)throw Error('小說引擎設定已變更，請重新載入');const next=await validateLocalSave({...save,narrativeMode:value==='verified'?'experimental':value,presenceMode:value==='verified'?'verified':undefined,revision:save.revision+1});await store.install(next,save.revision);narrativeBaseline=value;await sync();status('已切換小說引擎；原有故事不變。');});}catch(e){status(String(e));}};
$('generation-save').onclick=async()=>{if(busy)return;try{const value=generationInputs();resolveLocalGeneration(value,getSitePrimary(),save.archivePrimary);await lock(async()=>{await sync();if(save.pending)throw Error('尚有未完成回合');if(JSON.stringify(save.generation??defaultLocalGeneration())!==generationBaseline)throw Error('模型設定已變更，請重新載入');await store.install({...save,generation:value,revision:save.revision+1},save.revision);generationBaseline=JSON.stringify(value);await sync();status('已保存生成設定。');});}catch(e){status(String(e));}};
$('generation-refresh').onclick=async()=>{if(busy)return;const button=$<HTMLButtonElement>('generation-refresh');button.disabled=true;try{const models=await listVeniceTextModels(true);for(const m of models)generationOption(m.id);status('已載入 '+models.length+' 個模型選項。');}catch(e){status('無法讀取模型清單：'+String(e));}finally{button.disabled=busy||!!save.pending;}};
window.addEventListener('storage',e=>{if(e.key===CHAT_MODEL_SETTINGS_STORAGE_KEY&&save)renderGeneration();});
window.addEventListener('focus',()=>{if(save)renderGeneration();});
$('export').onclick=async()=>{if(busy)return;busy=true;render();try{await lock(async()=>{await sync();if(save.pending)throw Error('請先處理未完成回合再匯出');const media=await store.readMedia(save.mediaId);const zip=await createLocalPortableZip(withBook38(save),media,(done,total)=>status('正在打包本機備份 '+done+'/'+total));const u=URL.createObjectURL(zip);const a=document.createElement('a');a.href=u;a.download='worldline-local-'+Date.now()+'.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);status('已建立完整本機 ZIP 備份（'+media.length+' 個媒體檔案）。');});}catch(e){status(String(e));}finally{busy=false;await sync().catch(e=>status(String(e)));}};
$('import').onclick=()=>$<HTMLInputElement>('file').click();

const hideImport=()=>{archive=undefined;archiveReader=undefined;$('import-preview').hidden=true;};
$('import-cancel').onclick=hideImport;
function importSummary(){
 const key=$<HTMLSelectElement>('import-world').value,entry=listNativeImports(archive).find(x=>x.key===key);
 $('import-summary').textContent=entry?entry.title+'｜'+entry.count+' 條原有訊息。只複製所選故事；會讀取所選故事引用的 ZIP 內圖片及附件。建立 NPC 未來計劃需一次模型請求（只傳送相關世界設定及近期文字）。原始 ZIP 和正式存檔不會改動。':'請選擇有效世界';
}
$('import-world').onchange=importSummary;
$<HTMLInputElement>('file').onchange=async()=>{const input=$<HTMLInputElement>('file'),file=input.files?.[0];input.value='';if(!file||busy||slot38)return;hideImport();busy=true;render();try{
 if(file.name.toLowerCase().endsWith('.zip')){
  status('正在分段讀取 ZIP 內的故事資料（'+(file.size/1048576).toFixed(1)+' MiB）…');
  archiveReader=await openNativeArchive(file);archive=archiveReader.raw;if((archive as any)?.save?.novel38){if(!confirmDraftLoss()||!confirm('將呢個備份加入獨立小說書架？')){hideImport();return;}const id=await import38(archiveReader);go38(id);return;}
  if(isPortableLocalArchive(archive)){const reader=archiveReader;if(!confirmDraftLoss()||!confirm('還原完整本機 ZIP？包括自主世界進度、圖片及附件，不會重新生成或收費。')){hideImport();return;}await lock(async()=>{await sync();if(save.pending)throw Error('請先處理未完成回合');const restored=await restoreLocalPortableZip(reader,(done,total)=>status('還原媒體 '+done+'/'+total));const id=restored.media.length?crypto.randomUUID():undefined;await store.replaceFromImport({...restored.save,revision:save.revision+1,...(id?{mediaId:id}:{})},save.revision,id?restored.media:undefined);resetView();hideImport();status('完整本機備份已還原，無模型請求。');});return;}
  const rows=listNativeImports(archive);if(!rows.length)throw Error('ZIP 沒有可匯入的世界線');
  const select=$<HTMLSelectElement>('import-world');select.replaceChildren();for(const row of rows){const opt=document.createElement('option');opt.value=row.key;opt.textContent=row.title+'（'+row.count+' 條訊息）'+(row.paused?'・暫停':'');select.append(opt);}
  $('import-preview').hidden=false;importSummary();status('故事資料已讀取，請選擇要匯入的世界。');return;
 }
 if(file.size>MAX_LOCAL_JSON_BYTES)throw Error('本機 JSON 超過 256 MiB');
 const candidate=await validateLocalSave(JSON.parse(await file.text()));delete candidate.mediaId;if(candidate.pending)throw Error('不能匯入未完成回合');
 if(!confirmDraftLoss()||!confirm('匯入本機 Beta JSON？會保留上一個本機故事作為還原副本。'))return;
 await lock(async()=>{await sync();await store.replaceFromImport({...candidate,revision:save.revision+1},save.revision);resetView();await sync();status('已匯入本機存檔。');});
 }catch(e){hideImport();status(String(e));}finally{busy=false;await sync().catch(e=>status(String(e)));}};
$('import-confirm').onclick=async()=>{if(busy||!archive||!archiveReader||!confirmDraftLoss())return;const source=archive,reader=archiveReader,key=$<HTMLSelectElement>('import-world').value;busy=true;render();$<HTMLButtonElement>('import-confirm').disabled=true;$<HTMLButtonElement>('import-cancel').disabled=true;try{
 await lock(async()=>{await sync();if(save.pending)throw Error('請先處理未完成回合');
 const prepared=await prepareNativeImport(source,key,getSitePrimary());
 if(!confirm('匯入「'+prepared.title+'」的 '+prepared.count+' 條訊息？將進行一次收費模型請求，建立 '+prepared.roster.length+' 位既有 NPC 的未來計劃（模型：'+prepared.req.model+'）。圖片及附件會從 ZIP 本機讀取。'))return;
 const expected=save.revision;status('正在讀取所選世界圖片及附件…');const extracted=await extractLocalMedia(reader,prepared.native,(done,total)=>status('讀取圖片及附件 '+done+'/'+total));if(extracted.missing.length&&!confirm('有 '+extracted.missing.length+' 個引用檔案未在 ZIP 找到，仍然匯入故事？'))return;status('正在建立所選世界的 NPC 未來計劃…');
 const result=await direct(prepared.req);const initialized=await initializeLocalImport(prepared,result.raw,result);
 const mediaId=extracted.media.length?crypto.randomUUID():undefined;await store.replaceFromImport({...initialized.save,revision:expected+1,...(mediaId?{mediaId}:{})},expected,mediaId?extracted.media:undefined);resetView();hideImport();status('匯入成功，保留原有 '+prepared.count+' 條訊息及世界設定；已載入 '+extracted.media.length+' 個圖片及附件，缺少 '+extracted.missing.length+' 個。自主引擎由接駁時刻 T0 開始。');
 });
 }catch(e){status(String(e)+'。原有本機故事未被取代；模型請求可能已收費，不會自動重試。');}finally{busy=false;$<HTMLButtonElement>('import-confirm').disabled=false;$<HTMLButtonElement>('import-cancel').disabled=false;await sync().catch(e=>status(String(e)));}};
$('previous').onclick=async()=>{if(busy||!confirmDraftLoss()||!confirm('交換現時本機故事與上次匯入前副本？'))return;try{await lock(async()=>{await sync();const prior=await store.previous();if(!prior||prior.save.pending)throw Error('沒有有效副本');await validateLocalSave(prior.save);await store.replaceFromImport({...prior.save,revision:save.revision+1},save.revision);resetView();await sync();status('已還原上一個本機故事。');});}catch(e){status(String(e));}};
(async()=>{try{if(!allowed){status('此頁只在獨立 Beta 預覽環境啟用。');return;}const r=await fetch('/api/session',{credentials:'same-origin'});if(!r.ok)throw Error('網站登入檢查失敗');if((await r.json()).authenticated)await init();else $('auth').hidden=false;}catch(e){status(String(e));}})();
