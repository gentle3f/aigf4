import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {SupabaseCloudSyncManager} from '../supabaseCloudSync.js';
import {MemoryManager} from '../managers.js';
import {RoomManager} from '../roomManager.js';
import {readCloudSyncIndex,writeCloudSyncIndexesAtomically} from '../cloudSyncIndexStore.js';
import {readAtomicBaseline,saveAtomicBaseline,pendingAtomicJournal,planAtomicDelta,prepareAtomicJournal,retireStaleAtomicJournal} from '../atomicCloudDelta.js';
import {mergeBaseIndex,readMergeBase,equalMergeSnapshot} from '../atomicCloudMerge.js';
const pending='wetappCloudPendingV1',messageIndex='wetappCloudMessageIndexV1',convIndex='wetappCloudConversationIndexV1',mediaIndex='wetappCloudMediaIndexV1',stateIndex='wetappCloudStateEntityIndexV1';
const id='fixture-room\u0000old';
const payload={schemaVersion:1,customPersonas:{},diaries:{},interests:{},rooms:{version:2,rooms:[]},appSettings:{}};
async function fixture(uid:string,base=7){
 const m=new Map<string,string>();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,String(v)),removeItem:(k:string)=>m.delete(k)}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true,locks:{request:async(_name:string,fn:()=>Promise<unknown>)=>fn()}}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:Object.assign(new EventTarget(),{setTimeout,clearTimeout})});
 Object.defineProperty(globalThis,'document',{configurable:true,value:Object.assign(new EventTarget(),{visibilityState:'visible'})});
 await writeCloudSyncIndexesAtomically({[messageIndex]:{[id]:'old-hash'},[convIndex]:{'fixture-room':'1'},[mediaIndex]:{},[stateIndex]:{}});
 await saveAtomicBaseline(uid,base);
 const sync=new SupabaseCloudSyncManager(new MemoryManager(),new RoomManager(),{onStateChange:()=>{},onRemoteApplied:()=>{}},false,()=>true,true);
 const x=sync as any;const receipts=new Map<string,number>(),calls:string[]=[];
 let rev=base,lose=false,readFail=false;
 x.session={user:{id:uid,email:'fixture@example.invalid'}};
 x.schedulePush=()=>{};x.schedulePull=()=>{};x.buildStatePayload=async()=>payload;
 x.collectLocalMedia=async()=>[];
 x.collectLocalMessages=()=>({conversations:[{conversation_key:'fixture-room',title:'Room',kind:'room'}],messages:[{conversation_key:'fixture-room',message_id:'old',position:0,role:'user',speaker_id:null,content:{text:'old'},created_at_ms:1},{conversation_key:'fixture-room',message_id:'new',position:1,role:'model',speaker_id:'npc',content:{text:'new'},created_at_ms:2}],hashes:{[id]:'old-hash',['fixture-room\u0000new']:'new-hash'}});
 x.readCloudStateHead=async()=>({revision:rev,sourceDeviceId:'device'});
 x.client={from:(table:string)=>{assert.equal(table,'wetapp_chat_delta_receipts_v3');let op='';const chain={select:()=>chain,eq:(k:string,v:string)=>{if(k==='operation_id')op=v;return chain;},maybeSingle:async()=>{calls.push('GET');if(readFail)throw Error('offline read');return {data:receipts.has(op)?{revision:receipts.get(op)}:null,error:null};}};return chain;},rpc:async(name:string,req:any)=>{calls.push('POST');assert.equal(name,'wetapp_commit_chat_delta_receipted_v3');assert.equal(req.expected_revision,rev);assert.equal(req.delta.messages.length,1);assert.equal(req.delta.messages[0].message_id,'new');rev++;receipts.set(req.operation_id,rev);if(lose){readFail=true;throw Error('lost response');}return {data:rev,error:null};}};
 const initial=x.collectLocalMessages();await saveAtomicBaseline(uid,base,mergeBaseIndex(uid,base,{conversations:initial.conversations,messages:initial.messages.slice(0,1),payload}));
 m.set(pending,'true');
 return {x,m,calls,lose:()=>lose=true,online:()=>{readFail=false;lose=false;},advance:()=>rev++};
}
test('actual manager commits a delta through one RPC and only updates indexes after confirmed revision',async()=>{
 const f=await fixture('atomic-1');assert.equal(await f.x.pushLocalToCloud(),true);assert.deepEqual(f.calls,['GET','POST']);
 assert.equal(await readAtomicBaseline('atomic-1'),8);assert.equal(await pendingAtomicJournal('atomic-1'),null);
 assert.equal((await readCloudSyncIndex(messageIndex))['fixture-room\u0000new'],'new-hash');assert.equal(f.m.has(pending),false);
});
test('lost response leaves original indexes and durable journal; next invocation checks GET only',async()=>{
 const f=await fixture('atomic-2');f.lose();assert.equal(await f.x.pushLocalToCloud(),false);
 assert.ok(await pendingAtomicJournal('atomic-2'));assert.deepEqual(await readCloudSyncIndex(messageIndex),{[id]:'old-hash'});
 f.online();assert.equal(await f.x.pushLocalToCloud(),true);assert.deepEqual(f.calls,['GET','POST','GET','GET']);
 assert.equal(await readAtomicBaseline('atomic-2'),8);assert.equal(await pendingAtomicJournal('atomic-2'),null);assert.equal(f.m.get(pending),'true');
});
test('stale baseline and new media both refuse all cloud mutations',async()=>{
 const f=await fixture('atomic-3');f.advance();assert.equal(await f.x.pushLocalToCloud(),false);assert.deepEqual(f.calls,[]);assert.equal(f.m.get(pending),'true');
 const g=await fixture('atomic-4');g.x.collectLocalMedia=async()=>[{asset_id:'photo',signature:'new'}];assert.equal(await g.x.pushLocalToCloud(),false);assert.deepEqual(g.calls,[]);assert.equal(await pendingAtomicJournal('atomic-4'),null);
});
test('whole conversation deletion does not include contradictory individual row deletes',()=>{
 const d=planAtomicDelta([],[],{}, {'a\u0000x':'1','b\u0000y':'2'},{a:'1'});
 assert.deepEqual(d.remove_conversations,['a']);assert.deepEqual(d.remove_messages,[{conversation_key:'b',message_id:'y'}]);
});

async function mergeFixture(uid:string){
 const f=await fixture(uid);
 const original=f.x.collectLocalMessages(),base={conversations:original.conversations,messages:original.messages.slice(0,1),payload};
 await saveAtomicBaseline(uid,7,mergeBaseIndex(uid,7,base));
 f.advance();
 const other={conversation_key:'other',title:'Other',kind:'persona'};
 const remoteMessage={conversation_key:'other',message_id:'other-u',position:0,role:'user',speaker_id:null,content:{text:'remote'},created_at_ms:3};
 const previousFrom=f.x.client.from;
 f.x.client.from=(table:string)=>{if(table!=='wetapp_state')return previousFrom(table);const chain={select:()=>chain,maybeSingle:async()=>({data:{revision:8,payload},error:null})};return chain;};
 f.x.fetchAllRows=async(table:string)=>table==='wetapp_conversations'?[...base.conversations,other]:table==='wetapp_messages'?[...base.messages,remoteMessage]:[];
 let current=structuredClone(original);
 f.x.collectLocalMessages=()=>current;
 let installs=0;
 f.x.createCloudPullTransactionSnapshot=async()=>structuredClone(current);
 f.x.rollbackCloudPullTransaction=async(s:any)=>{current=s;};
 f.x.applyRemoteData=async(_payload:any,rows:any[],_merge:boolean,conversations:any[])=>{installs++;current={conversations,messages:rows,hashes:{}};};
 return {...f,base,original,current:()=>current,installs:()=>installs,change:()=>{current.messages.push({conversation_key:'fixture-room',message_id:'later',position:2,role:'user',speaker_id:null,content:{text:'later'},created_at_ms:4});}};
}
test('manager commits and installs three-way merge, then publishes indexes',async()=>{
 const uid='atomic-merge-1',f=await mergeFixture(uid);
 assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.calls,['GET','POST']);assert.equal(f.installs(),1);
 assert.equal(f.current().messages.length,3);
 assert.equal(await pendingAtomicJournal(uid),null);assert.equal(await readAtomicBaseline(uid),9);
 assert.equal((await readMergeBase(uid,9))!.messages.length,3);
 assert.equal(f.m.has(pending),false);
});
test('confirmed merge with lost response resumes with GET only and installs once',async()=>{
 const uid='atomic-merge-2',f=await mergeFixture(uid);f.lose();
 assert.equal(await f.x.pushLocalToCloud(),false);assert.equal(f.installs(),0);
 assert.ok((await pendingAtomicJournal(uid))?.mergeInstall);assert.equal(await readAtomicBaseline(uid),7);
 f.online();assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.calls,['GET','POST','GET','GET']);assert.equal(f.installs(),1);
 assert.equal(await readAtomicBaseline(uid),9);assert.equal(await pendingAtomicJournal(uid),null);
});
test('new local edit after confirmed merge is not overwritten and receipt stays recoverable',async()=>{
 const uid='atomic-merge-3',f=await mergeFixture(uid);f.lose();
 assert.equal(await f.x.pushLocalToCloud(),false);f.change();f.online();
 assert.equal(await f.x.pushLocalToCloud(),false);assert.equal(f.installs(),0);
 assert.equal(f.current().messages.at(-1)?.message_id,'later');assert.ok((await pendingAtomicJournal(uid))?.mergeInstall);
 assert.equal(await readAtomicBaseline(uid),7);assert.deepEqual(f.calls,['GET','POST','GET','GET']);
});

test('real local managers install verified merge and restore durable messages on reload',async()=>{
 const uid='atomic-real-install',f=await fixture(uid);
 delete f.x.collectLocalMessages;delete f.x.buildStatePayload;
 const mem=f.x.memoryManager as MemoryManager;
 mem.setChatHistory('cc',[{id:'fixture-u',role:'user',createdAt:1000,content:{text:'original'}}],true);
 const local=await f.x.captureAtomicLocal(uid),merged=structuredClone(local);
 const group=merged.messages.filter((r:any)=>r.conversation_key==='cc');
 merged.messages.push({conversation_key:'cc',message_id:'fixture-r',position:group.length,role:'model',speaker_id:null,content:{text:'remote reply'},created_at_ms:1001});
 await f.x.installAtomicMerge(uid,f.x.sessionGeneration,{local,merged});
 assert.ok(equalMergeSnapshot(await f.x.captureAtomicLocal(uid),merged));
 assert.equal(mem.peekChatHistory('cc').at(-1)?.id,'fixture-r');
 const reopened=new MemoryManager();
 assert.equal(reopened.peekChatHistory('cc').at(-1)?.id,'fixture-r');
});

test('stale request retired only after higher revision and confirmed receipt absence',async()=>{
 const uid='atomic-stale-retirement',f=await fixture(uid);
 await prepareAtomicJournal(uid,{expected_revision:7,new_payload:payload,delta:planAtomicDelta([],[],{},{},{}),device:'test'},{});
 assert.equal(await retireStaleAtomicJournal(uid,7,async()=>null,()=>{}),false);
 assert.equal(await retireStaleAtomicJournal(uid,8,async()=>8,()=>{}),false);
 await assert.rejects(retireStaleAtomicJournal(uid,8,async()=>{throw Error('network')},()=>{}),/network/);
 assert.ok(await pendingAtomicJournal(uid));
 assert.equal(await retireStaleAtomicJournal(uid,8,async()=>null,()=>{}),true);
 assert.equal(await pendingAtomicJournal(uid),null);
 assert.equal(await readAtomicBaseline(uid),7);
});

test('manager stages media then commits linked metadata in one receipted delta',async()=>{
 const uid='atomic-media-manager',f=await fixture(uid),blob=new Blob(['image fixture'],{type:'image/webp'}),files=new Map<string,Blob>();
 f.x.collectLocalMedia=async()=>[{asset_id:'character-photo:fixture',conversation_key:'fixture-room',kind:'character_photo',storage_path:'unused-legacy-path',mime_type:blob.type,byte_size:blob.size,signature:'image-v1',metadata:{id:'fixture'},created_at_ms:1000,blob}];
 f.x.client.storage={from:(bucket:string)=>{assert.equal(bucket,'wetapp-private');return {upload:async(path:string,b:Blob,opts:any)=>{assert.equal(opts.upsert,false);f.calls.push('UPLOAD');files.set(path,b);return {error:null};},download:async(path:string)=>{f.calls.push('DOWNLOAD');return {data:files.get(path),error:null};}};}};
 const previousRPC=f.x.client.rpc;
 f.x.client.rpc=async(name:string,req:any)=>{assert.equal(req.delta.media.upsert.length,1);assert.equal(req.delta.media.upsert[0].asset_id,'character-photo:fixture');assert.ok(files.has(req.delta.media.upsert[0].storage_path));assert.equal('blob' in req.delta.media.upsert[0],false);return previousRPC(name,req);};
 assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.calls,['UPLOAD','DOWNLOAD','GET','POST']);
 assert.deepEqual(await readCloudSyncIndex(mediaIndex),{'character-photo:fixture':'image-v1'});assert.equal(await pendingAtomicJournal(uid),null);
});

test('confirmed remote media removal only removes previously indexed unchanged local assets, rollback restores bytes',async()=>{
 const {saveCharacterPhotoAsset,getCharacterPhotoAsset,deleteCharacterPhotoAsset}=await import('../photoStore.js');
 const uid='atomic-media-delete',f=await fixture(uid),blob=new Blob(['photo bytes'],{type:'image/webp'});
 const id='atomic-remove-fixture',other='atomic-unknown-fixture';
 for(const key of [id,other])await saveCharacterPhotoAsset({id:key,personaKey:'cc',prompt:'fixture',createdAt:1000,blob});
 f.x.collectLocalMedia=async()=>[id,other].map(key=>({asset_id:'character-photo:'+key,kind:'character_photo',signature:'v1',metadata:{id:key},blob}));
 await writeCloudSyncIndexesAtomically({[mediaIndex]:{['character-photo:'+id]:'v1'}});
 const transaction=await f.x.createCloudPullTransactionSnapshot();
 await f.x.pullMedia([],false,transaction);
 assert.equal(await getCharacterPhotoAsset(id),undefined);
 assert.ok(await getCharacterPhotoAsset(other));
 await f.x.rollbackCloudPullTransaction(transaction);
 assert.equal(await (await getCharacterPhotoAsset(id))!.blob.text(),'photo bytes');
 await deleteCharacterPhotoAsset(id);await deleteCharacterPhotoAsset(other);
});

test('ordinary site push preserves unknown cloud settings from confirmed baseline',async()=>{
 const uid='atomic-foreign-settings',f=await fixture(uid),original=f.x.collectLocalMessages();
 const prior={...payload,appSettings:{foreignStorySetting:'keep-me'}};
 await saveAtomicBaseline(uid,7,mergeBaseIndex(uid,7,{conversations:original.conversations,messages:original.messages.slice(0,1),payload:prior}));
 const rpc=f.x.client.rpc;
 f.x.client.rpc=async(name:string,req:any)=>{assert.equal(req.new_payload.appSettings.foreignStorySetting,'keep-me');return rpc(name,req);};
 assert.equal(await f.x.pushLocalToCloud(),true);
 assert.equal((await readMergeBase(uid,8))!.payload && ((await readMergeBase(uid,8))!.payload as any).appSettings.foreignStorySetting,'keep-me');
});

test('first login establishes remote baseline despite startup pending marker',async()=>{
 const f=await fixture('atomic-first-setup'),uid='atomic-first-login';
 f.x.session={user:{id:uid,email:'fixture@example.invalid'}};
 delete f.x.collectLocalMessages;delete f.x.buildStatePayload;delete f.x.collectLocalMedia;
 f.x.roomManager.ensureIuGroupRoom(f.x.memoryManager);
 assert.equal(await readAtomicBaseline(uid),0);
 const row={user_id:uid,conversation_key:'cc',message_id:'first-remote',position:0,role:'user',speaker_id:null,content:{text:'remote message'},created_at_ms:1000};
 const conversation={user_id:uid,conversation_key:'cc',title:'CC',kind:'persona',message_count:1};
 f.x.client.from=(table:string)=>{assert.equal(table,'wetapp_state');const chain={select:()=>chain,maybeSingle:async()=>({data:{revision:3,payload,source_device_id:'remote'},error:null})};return chain;};
 f.x.fetchAllRows=async(table:string)=>table==='wetapp_conversations'?[conversation]:table==='wetapp_messages'?[row]:[];
 await f.x.initialSync(uid,f.x.sessionGeneration);
 assert.equal(await readAtomicBaseline(uid),3);
 assert.equal(f.x.memoryManager.peekChatHistory('cc').at(-1)?.id,'first-remote');
 assert.equal((await readMergeBase(uid,3))!.messages.length,1);
 assert.deepEqual(f.calls,[]);
});
test('first login with divergent local and cloud histories preserves both without committing',async()=>{
 const f=await fixture('atomic-first-existing-setup'),uid='atomic-first-existing';
 f.x.session={user:{id:uid,email:'fixture@example.invalid'}};
 delete f.x.collectLocalMessages;delete f.x.buildStatePayload;
 f.x.memoryManager.setChatHistory('cc',[{id:'unsynced',role:'user',createdAt:1000,content:{text:'local unsynced'}}],true);
 const row={user_id:uid,conversation_key:'cc',message_id:'remote-divergent',position:0,role:'user',speaker_id:null,content:{text:'remote divergent'},created_at_ms:1001};
 f.x.client.from=(table:string)=>{assert.equal(table,'wetapp_state');const chain={select:()=>chain,maybeSingle:async()=>({data:{revision:3,payload,source_device_id:'remote'},error:null})};return chain;};
 f.x.fetchAllRows=async(table:string)=>table==='wetapp_messages'?[row]:[];
 await f.x.initialSync(uid,f.x.sessionGeneration);
 assert.equal(await readAtomicBaseline(uid),0);
 assert.equal(f.x.memoryManager.peekChatHistory('cc').at(-1)?.id,'unsynced');
 assert.equal(f.x.bootstrapConflictBlocked,true);
 f.x.client.from=()=>{throw Error('unexpected automatic retry');};
 assert.equal(await f.x.bootstrapAtomicBaseline(),false);
 assert.equal(f.m.get(pending),'true');assert.deepEqual(f.calls,[]);
});

const generationJob='00000000-0000-4000-8000-000000000091',generationReply='00000000-0000-4000-8000-000000000092';
function generationFixture(){
 const marker={version:1,jobId:generationJob,replyId:generationReply};
 const plan={workflow_version:1 as const,primary:{model:'fixture',messages:[{role:'user' as const,content:'new'}]},review:{model:'fixture',messages:[]}};
 const admission={job_id:generationJob,reply_id:generationReply,conversation_key:'fixture-room',user_message_id:'new',plan,finalizer_context:{version:1 as const,worldActive:false,single:{personaKey:'fixture',personaName:'Fixture',latestUserMessage:'new',wardrobe:{user:'',characters:{}},wardrobeParticipants:[],establishedNpcNames:[],addressedNpcNames:[],recentCandidateReplies:[],recentReviewReplies:[],requireAttributedNpcSpeech:false}}};
 return {marker,admission};
}
async function withV4(uid:string){
 const f=await fixture(uid),{marker,admission}=generationFixture();
 const original=f.x.collectLocalMessages;
 f.x.collectLocalMessages=()=>{const current=original();current.messages[1]={...current.messages[1],role:'user',speaker_id:null,content:{text:'new',vpsServerGeneration:marker}};return current;};
 const calls:string[]=[];
 const rpc=f.x.client.rpc;
 f.x.client.rpc=async(name:string,req:any)=>{
  calls.push(name);assert.equal(name,'wetapp_accept_generation_v4');assert.equal(req.job_id,generationJob);assert.equal(req.reply_id,generationReply);assert.deepEqual(req.plan,admission.plan);assert.deepEqual(req.finalizer_context,admission.finalizer_context);assert.equal('operation_id' in req,false);
  const {job_id,reply_id,conversation_key,user_message_id,plan,finalizer_context,...args}=req;
  return rpc('wetapp_commit_chat_delta_receipted_v3',{...args,operation_id:job_id});
 };
 return {...f,admission,rpcCalls:calls};
}
test('V4 marked draft cannot escape through normal V3 autosync',async()=>{
 const f=await withV4('atomic-v4-draft');
 assert.equal(await f.x.pushLocalToCloud(),false);assert.deepEqual(f.calls,[]);assert.equal(await pendingAtomicJournal('atomic-v4-draft'),null);
 assert.equal(f.m.get(pending),'true');
 await f.x.admitServerGeneration(f.admission);
 assert.deepEqual(f.rpcCalls,['wetapp_accept_generation_v4']);assert.deepEqual(f.calls,['GET','POST','GET']);assert.equal(await readAtomicBaseline('atomic-v4-draft'),8);
 assert.equal(await pendingAtomicJournal('atomic-v4-draft'),null);
});
test('V4 lost acknowledgement leaves exact immutable plan and deterministic job ID in journal; retry is GET only',async()=>{
 const uid='atomic-v4-lost',f=await withV4(uid);
 f.lose();await assert.rejects(f.x.admitServerGeneration(f.admission),/offline read/);
 const j=await pendingAtomicJournal(uid);assert.equal(j?.request.operation_id,generationJob);assert.deepEqual(j?.generation,f.admission);
 assert.equal(await retireStaleAtomicJournal(uid,9,async()=>null,()=>{}),false);
 f.online();assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.rpcCalls,['wetapp_accept_generation_v4']);assert.equal(await readAtomicBaseline(uid),8);assert.equal(await pendingAtomicJournal(uid),null);
});
test('V4 stale admission never falls through to V3 merge',async()=>{
 const uid='atomic-v4-stale',f=await withV4(uid);f.advance();
 await assert.rejects(f.x.admitServerGeneration(f.admission),/ATOMIC_GENERATION_BASELINE_CHANGED/);
 assert.deepEqual(f.rpcCalls,[]);assert.equal(await pendingAtomicJournal(uid),null);assert.equal(f.m.get(pending),'true');
});

test('V4 admission tolerates equivalent historical marker with changed legacy hash',async()=>{
 const uid='atomic-v4-historical-marker',f=await withV4(uid);
 const oldMarker={version:1,jobId:'00000000-0000-4000-8000-000000000081',replyId:'00000000-0000-4000-8000-000000000082'};
 const collect=f.x.collectLocalMessages;
 f.x.collectLocalMessages=()=>{const x=collect();x.messages[0].content={vpsServerGeneration:oldMarker,text:'old'};x.hashes[id]='new-key-order';return x;};
 const x=f.x.collectLocalMessages();const baseline=structuredClone(x.messages[0]);baseline.content={text:'old',vpsServerGeneration:oldMarker};
 await saveAtomicBaseline(uid,7,mergeBaseIndex(uid,7,{conversations:x.conversations,messages:[baseline],payload}));
 await f.x.admitServerGeneration(f.admission);assert.deepEqual(f.rpcCalls,['wetapp_accept_generation_v4']);
});
test('V4 recovery moves only positively unsubmitted draft, not existing server job',async()=>{
 const f=await withV4('atomic-v4-recovery');
 let restored=0;f.x.getServerGenerationStatus=async()=>null;
 assert.equal(await f.x.recoverUnsubmittedGeneration(generationJob,()=>restored++),'draft');assert.equal(restored,1);
 f.x.getServerGenerationStatus=async()=> 'queued';
 assert.equal(await f.x.recoverUnsubmittedGeneration(generationJob,()=>restored++),'accepted');assert.equal(restored,1);
});
test('V4 preflight detects stale revision before creating local draft',async()=>{
 const f=await fixture('atomic-v4-preflight');f.m.delete(pending);
 await f.x.preflightServerGeneration();
 f.advance();f.x.reloadFromCloud=async()=>{};
 await assert.rejects(f.x.preflightServerGeneration(),/ATOMIC_GENERATION_BASELINE_CHANGED/);
 assert.deepEqual(f.calls,[]);
});

test('atomic cloud captures dynamic director keys without treating unrelated storage as settings',async()=>{
 const f=await fixture('v4-director-sync');
 const key='aigfWorldlineDirectorV1:fixture-world',raw=JSON.stringify({standing:{id:'s',text:'Concise replies'},next:{id:'n',text:'Describe the forest'}});
 f.m.set(key,raw);f.m.set('private-unrelated-token','not a synced setting');
 Object.defineProperties(localStorage,{length:{get:()=>f.m.size},key:{value:(n:number)=>[...f.m.keys()][n]??null}});
 assert.equal(f.x.ownsCloudSetting(key),true);
 assert.equal(f.x.ownsCloudSetting('private-unrelated-token'),false);
 assert.ok(f.x.cloudSettingKeys().includes(key));assert.ok(!f.x.cloudSettingKeys().includes('private-unrelated-token'));
 const captured=await (SupabaseCloudSyncManager.prototype as any).buildStatePayload.call(f.x);
 assert.equal(captured.appSettings[key],raw);assert.equal(captured.appSettings['private-unrelated-token'],undefined);
 f.x.atomicDeltaMode=false;assert.ok(!f.x.cloudSettingKeys().includes(key));
});

test('V4 group workflow admission remains durable after lost acknowledgement',async()=>{
 const uid='atomic-v4-group-lost',f=await withV4(uid);
 const a=f.admission as any;
 a.plan.workflow_version=3;
 a.finalizer_context={version:2,worldActive:false,roomDigest:'a'.repeat(64),group:{latestUserMessage:'new',personaName:'Fixture',fallbackMemberId:'a',recentReplies:[],ownerV2:false,alreadyOfferedNames:[]}};
 f.lose();await assert.rejects(f.x.admitServerGeneration(a),/offline read/);
 const j=await pendingAtomicJournal(uid);assert.deepEqual(j?.generation,a);assert.equal(j?.request.operation_id,generationJob);
 f.online();assert.equal(await f.x.pushLocalToCloud(),true);assert.deepEqual(f.rpcCalls,['wetapp_accept_generation_v4']);
 assert.equal(await pendingAtomicJournal(uid),null);
});

test('first login with offline append installs union then uploads only through confirmed atomic revision',async()=>{
 const f=await fixture('atomic-first-append-setup'),uid='atomic-first-append';
 f.x.session={user:{id:uid,email:'fixture@example.invalid'}};
 delete f.x.collectLocalMessages;delete f.x.buildStatePayload;
 f.x.memoryManager.setChatHistory('cc',[{id:'shared',role:'user',createdAt:1000,content:{text:'shared'}},{id:'offline',role:'model',createdAt:1001,content:{text:'offline'}}],true);
 const rows=f.x.collectLocalMessages(uid);
 const remoteRow=rows.messages.find((r:any)=>r.message_id==='shared');
 const remoteConversation=rows.conversations.find((r:any)=>r.conversation_key==='cc');
 const otherRow={user_id:uid,conversation_key:'assistant_fixture',message_id:'remote-only',position:0,role:'user',speaker_id:null,content:{text:'remote-only'},created_at_ms:1002};
 const otherConversation={user_id:uid,conversation_key:'assistant_fixture',title:'assistant_fixture',kind:'assistant',message_count:1};
 let rev=3,commits=0;
 const receipts=new Map<string,number>();
 f.x.client.from=(table:string)=>{let op='';const chain={select:()=>chain,eq:(k:string,v:string)=>{if(k==='operation_id')op=v;return chain;},maybeSingle:async()=>table==='wetapp_state'?{data:{revision:rev,payload,source_device_id:'remote'},error:null}:{data:receipts.has(op)?{revision:receipts.get(op)}:null,error:null}};return chain;};
 f.x.fetchAllRows=async(table:string)=>table==='wetapp_conversations'?[remoteConversation,otherConversation]:table==='wetapp_messages'?[remoteRow,otherRow]:[];
 f.x.readCloudStateHead=async()=>({revision:rev,sourceDeviceId:'remote'});
 f.x.client.rpc=async(name:string,req:any)=>{assert.equal(name,'wetapp_commit_chat_delta_receipted_v3');assert.equal(req.expected_revision,3);assert.deepEqual(req.delta.remove_messages,[]);assert.deepEqual(req.delta.remove_conversations,[]);assert.ok(req.delta.messages.some((r:any)=>r.message_id==='offline'));commits++;rev++;receipts.set(req.operation_id,rev);return {data:rev,error:null};};
 await f.x.initialSync(uid,f.x.sessionGeneration);
 assert.equal(commits,1);
 assert.equal(await readAtomicBaseline(uid),4);
 assert.deepEqual(f.x.memoryManager.peekChatHistory('cc').map((r:any)=>r.id),['shared','offline']);
 assert.equal(f.x.memoryManager.peekChatHistory('assistant_fixture').at(-1)?.id,'remote-only');
 assert.equal(f.m.has(pending),false);
});

test('first login preserves a 1029-message offline world and 959-message cloud branch with world metadata',async()=>{
 const {makeWorldline,updateWorldlineRegistry,emptyWorldlineRegistry,getWorldline,WORLDLINE_SETTING_KEY}=await import('../worldline.js');
 const {WORLD_LEDGER_KEY,WORLD_LEDGER_SCHEMA,sourceFingerprint}=await import('../worldLedger.js');
 const f=await fixture('atomic-first-world-fork-setup'),uid='atomic-first-world-fork';
 f.x.session={user:{id:uid,email:'fixture@example.invalid'}};
 delete f.x.collectLocalMessages;delete f.x.buildStatePayload;
 const key='custom_fixture_world',director='aigfWorldlineDirectorV1:'+key;
 Object.defineProperties(localStorage,{length:{get:()=>f.m.size},key:{value:(n:number)=>[...f.m.keys()][n]??null}});
 const make=(id:string,i:number)=>({id,createdAt:10000+i,role:(i%2?'model':'user') as 'model'|'user',content:{text:'fixture '+id}});
 const shared=Array.from({length:956},(_,i)=>make('common-'+i,i));
 const a=[...shared,...Array.from({length:73},(_,i)=>make('offline-'+i,956+i))],b=[...shared,...Array.from({length:3},(_,i)=>make('cloud-'+i,956+i))];
 const persona={...f.x.memoryManager.getPersona('cc'),name:'Fixture narrator',avatarUrl:null,conversationLabel:'Fixture world'};
 const vLocal=Array.from({length:9},(_,i)=>make(i===0?'v-common':'v-local-'+i,2000+i)),vRemote=Array.from({length:22},(_,i)=>make(i===0?'v-common':'v-cloud-'+i,2000+i));
 f.x.memoryManager.loadAllData({customPersonas:{[key]:persona},chatHistories:{[key]:a,venice_ai:vLocal}},true);
 f.x.roomManager.ensureIuGroupRoom(f.x.memoryManager);
 const roomKey='room_iu_jennie_irene_v1';
 assert.equal(f.x.memoryManager.peekChatHistory(roomKey).length,1);
 assert.equal(f.x.isBootstrapRealHistory(roomKey,f.x.memoryManager.peekChatHistory(roomKey)),false);
 const w=makeWorldline(key,{title:'Fixture world',genre:'fantasy',premise:'A forest'},1000);
 f.m.set(WORLDLINE_SETTING_KEY,JSON.stringify(updateWorldlineRegistry(emptyWorldlineRegistry(),key,{...w,turnCount:514},2000)));
 f.m.set(WORLD_LEDGER_KEY,JSON.stringify({schema:WORLD_LEDGER_SCHEMA,worlds:{[key]:{[a[0].id]:{sourceId:a[0].id,fingerprint:sourceFingerprint(a[0]),at:1000,observations:[]}}}}));
 f.m.set(director,JSON.stringify({standing:{id:'fixture',text:'Short chapters'}}));
 const remoteRows=[...b.map((m,position)=>({user_id:uid,conversation_key:key,message_id:m.id,position,role:m.role,speaker_id:null,content:m.content,created_at_ms:m.createdAt})),...vRemote.map((m,position)=>({user_id:uid,conversation_key:'venice_ai',message_id:m.id,position:position<13?position:position-13,role:m.role,speaker_id:null,content:m.content,created_at_ms:m.createdAt,source_device_id:position<13?'older-device':'newer-device'})),...Array.from({length:790},(_,i)=>({user_id:uid,conversation_key:'room_iu_jennie_irene_v1',message_id:'room-'+i,position:i<789?i:0,role:'model',speaker_id:'iu',content:{text:'fixture '+i},created_at_ms:1000+i,source_device_id:i<789?'older-device':'newer-device'}))];
 const remoteConversation={user_id:uid,conversation_key:key,title:'Archive',kind:'unknown',message_count:b.length};
 let rev=3,commits=0;const receipts=new Map<string,number>();
 f.x.client.from=(table:string)=>{let op='';const chain={select:()=>chain,eq:(k:string,v:string)=>{if(k==='operation_id')op=v;return chain;},maybeSingle:async()=>table==='wetapp_state'?{data:{revision:rev,payload,source_device_id:'remote'},error:null}:{data:receipts.has(op)?{revision:receipts.get(op)}:null,error:null}};return chain;};
 f.x.fetchAllRows=async(table:string)=>table==='wetapp_conversations'?[remoteConversation,{user_id:uid,conversation_key:'venice_ai',title:'Venice AI',kind:'persona',message_count:22},{user_id:uid,conversation_key:'room_iu_jennie_irene_v1',title:'Group fixture',kind:'room',message_count:790}]:table==='wetapp_messages'?remoteRows:[];
 f.x.readCloudStateHead=async()=>({revision:rev,sourceDeviceId:'remote'});
 const target='custom_sync_'+key+'_offline-72';
 f.x.client.rpc=async(name:string,req:any)=>{assert.equal(name,'wetapp_commit_chat_delta_receipted_v3');assert.equal(req.expected_revision,3);assert.deepEqual(req.delta.remove_messages,[]);assert.deepEqual(req.delta.remove_conversations,[]);assert.equal(req.delta.messages.filter((r:any)=>r.conversation_key===target).length,1029);assert.equal(req.delta.messages.filter((r:any)=>r.conversation_key===key).length,0);assert.equal(req.delta.messages.filter((r:any)=>r.conversation_key==='venice_ai').length,9);assert.deepEqual(req.delta.messages.filter((r:any)=>r.conversation_key==='venice_ai').map((r:any)=>r.position),Array.from({length:9},(_,i)=>i+13));assert.equal(req.delta.messages.filter((r:any)=>r.conversation_key==='room_iu_jennie_irene_v1').length,1);assert.equal(req.delta.messages.find((r:any)=>r.conversation_key==='room_iu_jennie_irene_v1').position,789);assert.equal(req.delta.messages.filter((r:any)=>r.conversation_key==='custom_sync_venice_ai_v-local-8').length,9);assert.equal(getWorldline(req.new_payload.appSettings[WORLDLINE_SETTING_KEY],target)?.turnCount,514);commits++;rev++;receipts.set(req.operation_id,rev);return {data:rev,error:null};};
 f.x.bootstrapDiagnosticOnly=true;f.x.bootstrapConflictBlocked=true;
 await f.x.syncNow();
 assert.match(f.x.getState().detail,/ATOMIC_DIAGNOSTIC_PASS/);assert.equal(commits,0);
 assert.deepEqual(f.x.memoryManager.peekChatHistory(key).map((r:any)=>r.id),a.map(m=>m.id));
 assert.deepEqual(f.x.memoryManager.peekChatHistory('venice_ai').map((r:any)=>r.id),vLocal.map(m=>m.id));
 await f.x.reloadFromCloud();
 assert.equal(commits,1);assert.equal(await readAtomicBaseline(uid),4);
 assert.equal(f.x.bootstrapDiagnosticOnly,false);
 assert.deepEqual(f.x.memoryManager.peekChatHistory(key).map((r:any)=>r.id),b.map(m=>m.id));
 assert.deepEqual(f.x.memoryManager.peekChatHistory(target).map((r:any)=>r.id),a.map(m=>m.id));
 assert.equal(getWorldline(f.m.get(WORLDLINE_SETTING_KEY),target)?.conversationKey,target);
 assert.equal(getWorldline(f.m.get(WORLDLINE_SETTING_KEY),key),null);
 assert.equal(Object.keys(JSON.parse(f.m.get(WORLD_LEDGER_KEY)!).worlds[target]).length,1);
 assert.ok(f.m.has('aigfWorldlineDirectorV1:'+target));assert.ok(!f.m.has(director));
 assert.ok(f.x.memoryManager.getPersona(key));assert.ok(f.x.memoryManager.getPersona(target));assert.equal(f.m.has(pending),false);
 assert.deepEqual(f.x.memoryManager.peekChatHistory('venice_ai').map((r:any)=>r.id),vRemote.map(m=>m.id));assert.equal(f.x.memoryManager.peekChatHistory('room_iu_jennie_irene_v1').length,790);
 assert.deepEqual(f.x.memoryManager.peekChatHistory('custom_sync_venice_ai_v-local-8').map((r:any)=>r.id),vLocal.map(m=>m.id));
});

test('paused first-login diagnostic leaves UI interactive and never writes histories or cloud',async()=>{
 const f=await fixture('atomic-diagnostic-setup'),uid='atomic-diagnostic-no-baseline';
 f.x.session={user:{id:uid,email:'fixture@example.invalid'}};
 f.x.bootstrapDiagnosticOnly=true;f.x.bootstrapConflictBlocked=true;
 Object.defineProperty(document,'body',{value:{inert:false},configurable:true});
 f.x.memoryManager.setChatHistory('cc',[{id:'local',role:'user',createdAt:1000,content:{text:'offline'}}],true);
 const remote={user_id:uid,conversation_key:'cc',message_id:'remote',position:0,role:'user',speaker_id:null,content:{text:'cloud'},created_at_ms:1001};
 const before=JSON.stringify(f.x.memoryManager.getAllChatHistories()),store=JSON.stringify([...f.m]);
 f.x.client.from=(table:string)=>{assert.equal(table,'wetapp_state');assert.equal(document.body.inert,false);const chain={select:()=>chain,maybeSingle:async()=>({data:{revision:3,payload},error:null})};return chain;};
 f.x.client.rpc=()=>{throw Error('unexpected mutation')};
 f.x.fetchAllRows=async(table:string,_order:any,keys:string[])=>{assert.equal(table,'wetapp_messages');assert.ok(keys.includes('cc'));assert.equal(document.body.inert,false);return [remote];};
 await f.x.syncNow();
 assert.match(f.x.getState().detail,/ATOMIC_BOOTSTRAP_HISTORY_CONFLICT.*local=1; cloud=1; position=1; reason=ID/);
 assert.equal(JSON.stringify(f.x.memoryManager.getAllChatHistories()),before);
 assert.equal(JSON.stringify([...f.m]),store);
 assert.equal(document.body.inert,false);assert.equal(await readAtomicBaseline(uid),0);
 assert.equal(f.x.bootstrapConflictBlocked,true);
});

test('permanent invalid delta displays structured error and retains exact durable request without scheduled retries',async()=>{
 const uid='atomic-invalid-delta-detail',f=await fixture(uid);
 const detail='delta_bytes=41000000 payload_bytes=5000000 delta_type=object payload_type=object device_length=36 expected_revision=7';
 f.x.client.rpc=async()=>({data:null,error:{message:'INVALID_DELTA',code:'22023',details:detail}});
 let retries=0;f.x.scheduleCloudRetry=()=>retries++;
 assert.equal(await f.x.pushLocalToCloud(),false);
 assert.match(f.x.getState().detail,/INVALID_DELTA \[22023\] delta_bytes=41000000/);
 assert.equal(f.x.bootstrapConflictBlocked,true);assert.equal(retries,0);
 assert.equal(await readAtomicBaseline(uid),7);assert.ok(await pendingAtomicJournal(uid));
 assert.equal(f.m.get(pending),'true');
});

test('confirmed same-revision startup reads only cloud head, never reloads the whole history',async()=>{
 const {messageManifestIndex}=await import('../cloudMessageBlocks.js');
 const uid='atomic-fast-start',f=await fixture(uid);
 await writeCloudSyncIndexesAtomically(messageManifestIndex(uid,{revision:7,blocks:[['fixture-room',0,'a'.repeat(64),1,true]]}));
 f.m.delete(pending);f.m.set('wetappCloudSyncedUserIdV1',uid);f.x.pullRecoveryRequired=false;
 let calls=0;
 f.x.client.from=(table:string)=>{assert.equal(table,'wetapp_state');const chain={select:(fields:string)=>{assert.equal(fields,'revision,updated_at,source_device_id');calls++;return chain;},maybeSingle:async()=>({data:{revision:7,source_device_id:'remote'},error:null})};return chain;};
 f.x.fetchAllRows=()=>{throw Error('unexpected full pull');};
 await f.x.initialSync(uid,f.x.sessionGeneration);
 assert.equal(calls,1);assert.equal(f.x.getState().phase,'synced');
 assert.deepEqual(f.calls,[]);
});
test('manager incremental pull fetches only the changed 32-row block from a confirmed cached baseline',async()=>{
 const {messageManifestIndex}=await import('../cloudMessageBlocks.js');
 const uid='atomic-fast-pull',f=await fixture(uid);
 const base=Array.from({length:65},(_,position)=>({conversation_key:'fixture-room',message_id:'row-'+position,position,role:position%2?'model':'user',speaker_id:null,content:{text:'fixture'},created_at_ms:position+1}));
 const manifest={revision:7,blocks:[['fixture-room',0,'a'.repeat(64),32,true],['fixture-room',1,'b'.repeat(64),32,true],['fixture-room',2,'c'.repeat(64),1,true]]} as import('../cloudMessageBlocks.js').MessageManifest;
 await saveAtomicBaseline(uid,7,{...mergeBaseIndex(uid,7,{conversations:[{conversation_key:'fixture-room',title:'Fixture',kind:'room'}],messages:base,payload}),...messageManifestIndex(uid,manifest)});
 const current=structuredClone(manifest);current.revision=8;current.blocks[2][2]='d'.repeat(64);current.blocks[2][3]=2;
 f.x.client.rpc=async(name:string)=>{assert.equal(name,'wetapp_message_blocks_v1');return {data:current,error:null};};
 f.x.fetchAllRows=()=>{throw Error('unexpected full pull');};
 let requests=0;const latest={...base[64],position:65,message_id:'reply',role:'model',created_at_ms:66};
 f.x.client.from=(table:string)=>{assert.equal(table,'wetapp_messages');requests++;const chain={select:()=>chain,eq:(k:string,v:string)=>{assert.equal(k,'conversation_key');assert.equal(v,'fixture-room');return chain;},gte:(k:string,v:number)=>{assert.equal(k,'position');assert.equal(v,64);return chain;},lt:(k:string,v:number)=>{assert.equal(k,'position');assert.equal(v,96);return chain;},order:()=>chain,then:(resolve:(x:unknown)=>void)=>resolve({data:[base[64],latest],error:null})};return chain;};
 const result=await f.x.loadCloudMessageRows(uid,8,true);
 assert.equal(requests,1);assert.equal(result.rows.length,66);assert.equal(result.rows.at(-1).message_id,'reply');assert.equal(result.manifest.revision,8);
});

test('production patch transport keeps full intended snapshot durable and uses only a small settings patch',async()=>{
 const uid='atomic-state-patch-small',f=await fixture(uid),rows=f.x.collectLocalMessages();
 const big={...payload,appSettings:{foreignFixture:'x'.repeat(9200000)},rooms:{version:2,rooms:[]}};
 await saveAtomicBaseline(uid,7,mergeBaseIndex(uid,7,{conversations:rows.conversations,messages:rows.messages.slice(0,1),payload:big}));
 f.x.statePatchMode=true;f.x.buildStatePayload=async()=>big;
 const rpc=f.x.client.rpc;
 f.x.client.rpc=async(name:string,req:any)=>{
  assert.equal(name,'wetapp_commit_chat_delta_patch_v1');
  assert.equal('new_payload' in req,false);assert.deepEqual(req.state_patch,{version:1,edits:[]});
  const j=await pendingAtomicJournal(uid);
  assert.deepEqual(j?.statePatch,req.state_patch);
  assert.equal((j?.request.new_payload as any).appSettings.foreignFixture.length,9200000);
  const {state_patch,...other}=req;
  return rpc('wetapp_commit_chat_delta_receipted_v3',{...other,new_payload:big});
 };
 assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.calls,['GET','POST']);
 assert.equal(await pendingAtomicJournal(uid),null);
 assert.equal(await readAtomicBaseline(uid),8);
});
test('generation patch commit retains the exact job ID and does not send the full settings',async()=>{
 const {buildAtomicCommit}=await import('../serverGenerationAdmission.js');
 const {marker,admission}=generationFixture();
 const delta={conversations:[],messages:[{conversation_key:admission.conversation_key,message_id:admission.user_message_id,position:0,role:'user',speaker_id:null,content:{text:'new',vpsServerGeneration:marker},created_at_ms:1}],remove_messages:[],remove_conversations:[]};
 const req={expected_revision:7,new_payload:payload,delta,device:'device',operation_id:admission.job_id};
 const commit=buildAtomicCommit(req,admission,{version:1,edits:[]});
 assert.equal(commit.name,'wetapp_accept_generation_patch_v1');
 assert.equal('new_payload' in commit.args,false);assert.equal('operation_id' in commit.args,false);
 assert.equal((commit.args as any).job_id,admission.job_id);assert.equal((commit.args as any).reply_id,admission.reply_id);
 assert.deepEqual((commit.args as any).state_patch,{version:1,edits:[]});
});

test('confirmed conversation metadata is omitted without losing message changes or deletions',()=>{
 const old=[{conversation_key:'a',title:'A',kind:'persona'},{conversation_key:'b',title:'B',kind:'room'},{conversation_key:'c',title:'C',kind:'room'}];
 const current=[old[0],{...old[1],title:'Renamed'},{conversation_key:'d',title:'New',kind:'persona'}];
 const msg={conversation_key:'a',message_id:'x',position:0,role:'user',speaker_id:null,content:{text:'new'},created_at_ms:1};
 const delta=planAtomicDelta(current,[msg],{'a\u0000x':'new'},{'a\u0000x':'old','c\u0000y':'old'},{a:'1',b:'1',c:'1'},old);
 assert.deepEqual(delta.conversations,current.slice(1));
 assert.deepEqual(delta.messages,[msg]);
 assert.deepEqual(delta.remove_conversations,['c']);assert.deepEqual(delta.remove_messages,[]);
 assert.equal(planAtomicDelta(current,[msg],{}, {},{a:'1',b:'1',c:'1'}).conversations.length,3);
});
async function unchangedFixture(uid:string){
 const f=await fixture(uid);
 const local=f.x.collectLocalMessages();
 await saveAtomicBaseline(uid,7,{...mergeBaseIndex(uid,7,{conversations:local.conversations,messages:local.messages,payload}),[messageIndex]:local.hashes});
 return f;
}
test('identical confirmed snapshot skips the write and retains the same durable baseline',async()=>{
 const uid='atomic-noop-exact',f=await unchangedFixture(uid);
 assert.equal(await f.x.pushLocalToCloud(),true);
 assert.deepEqual(f.calls,[]);assert.equal(await readAtomicBaseline(uid),7);
 assert.equal(await pendingAtomicJournal(uid),null);assert.equal(f.m.has(pending),false);
});
test('unchanged snapshot cannot clear pending after a racing remote head or local edit',async()=>{
 const f=await unchangedFixture('atomic-noop-racing-head');let reads=0;
 f.x.readCloudStateHead=async()=>({revision:++reads===1?7:8,sourceDeviceId:'other'});
 assert.equal(await f.x.pushLocalToCloud(),false);assert.deepEqual(f.calls,[]);assert.equal(f.m.get(pending),'true');
 const g=await unchangedFixture('atomic-noop-racing-local');reads=0;
 g.x.readCloudStateHead=async()=>{if(++reads===2)g.x.atomicLocalEpoch++;return {revision:7,sourceDeviceId:'device'};};
 assert.equal(await g.x.pushLocalToCloud(),false);assert.deepEqual(g.calls,[]);assert.equal(g.m.get(pending),'true');
});
test('state-only edit is still written even with unchanged messages and metadata',async()=>{
 const uid='atomic-noop-state-change',f=await unchangedFixture(uid);
 f.x.buildStatePayload=async()=>({...payload,appSettings:{veniceImageSeed:'123'}});
 f.x.client.rpc=async(_name:string,req:any)=>{f.calls.push('POST');assert.equal(req.delta.conversations.length,0);assert.equal(req.delta.messages.length,0);assert.equal(req.new_payload.appSettings.veniceImageSeed,'123');return {data:8,error:null};};
 assert.equal(await f.x.pushLocalToCloud(),true);assert.deepEqual(f.calls,['GET','POST']);assert.equal(await readAtomicBaseline(uid),8);
});
