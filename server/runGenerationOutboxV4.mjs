import {setTimeout as sleep} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {Pool} from 'pg';
import {createLocalGenerationQueue,createPostgresOutboxStore,processOneGeneration} from './generationOutboxWorker.mjs';
import {finalizeAcceptedAssistantJob} from '../serverAssistantFinalizer.ts';
import {finalizeAcceptedSingleJob} from '../serverTurnFinalizer.ts';
import {finalizeShadowServerJob} from '../worldRuntimeServerBridgeLab.ts';
import {finalizeAcceptedGroupJob} from '../serverGroupFinalizer.ts';
import {createPersonaMemoryStore,processOnePersonaMemory} from './personaMemoryWorkerV4.mjs';
import {createGroupMemoryStore,processOneGroupMemory} from './groupMemoryWorkerV4.mjs';
import {createStudioMediaStore,processOneStudioMedia} from './studioMediaWorkerV4.mjs';
import {createWorldLedgerStore,processOneWorldLedger} from './worldLedgerWorkerV4.mjs';

import {readWorkerConfig,verifyWorkerDatabase} from './generationWorkerConfigV4.mjs';
export {readWorkerConfig,verifyWorkerDatabase} from './generationWorkerConfigV4.mjs';
export async function runWorkerLoop({processOne,signal,once=false,pause=sleep,log=console.log}){
 let failures=0,idleStreak=0;
 while(!signal?.aborted){
  try{
   const status=await processOne();
   failures=0;
   if(status!=='idle')log('V4_WORKER '+status);
   if(once)return status;
   // Back off idle polling; busy jobs retain the existing fast path.
   idleStreak=status==='idle'?Math.min(idleStreak+1,5):0;
   await pause(status==='idle'?Math.min(15000,1500*2**(idleStreak-1)):status==='waiting'?1500:250,undefined,{signal});
  }catch(error){
   if(signal?.aborted)return 'stopped';
   if(once)throw error;
   failures++;idleStreak=0;
   // Never emit database errors: they may contain credentials or private messages.
   log('V4_WORKER transient_error');
   await pause(Math.min(30000,1000*2**Math.min(failures,5)),undefined,{signal}).catch(()=>{});
  }
 }
 return 'stopped';
}
export function createNativeCandidateWorkerDispatch(query,enabled=false){
 const base=createPostgresOutboxStore(query);
 const store=enabled?{...base,claim:async()=> (await query('select * from aigf_worker.claim_generation_shadow_r33()',[])).rows[0]??null}:base;
 const finalize=(row,job)=>{
  if(row.finalizer_context?.worldRuntimeShadow){
   if(!enabled||row.finalizer_context.version!==1)throw Error('UNSUPPORTED_FINALIZER');
   return finalizeShadowServerJob(row,job);
  }
  return row.finalizer_context?.version===3?finalizeAcceptedAssistantJob(row,job):row.finalizer_context?.version===2?finalizeAcceptedGroupJob(row,job):finalizeAcceptedSingleJob(row,job);
 };
 return {store,finalize};
}
async function main(){
 const cfg=readWorkerConfig();
 const db=new Pool({connectionString:cfg.connectionString,ssl:{rejectUnauthorized:true},max:2,connectionTimeoutMillis:10000,query_timeout:15000,statement_timeout:15000});
 db.on('error',()=>console.error('V4_WORKER idle_connection_error'));
 const query=(sql,params)=>db.query(sql,params);
 const stop=new AbortController();
 process.once('SIGTERM',()=>stop.abort());process.once('SIGINT',()=>stop.abort());
 try{
  await verifyWorkerDatabase(query,cfg.login);
  const memoryAccess=(await query("select has_function_privilege(current_user,'aigf_worker.claim_persona_memory_v4()','EXECUTE') as can_claim,has_table_privilege(current_user,'aigf_worker.persona_memory_outbox_v4','SELECT,INSERT,UPDATE,DELETE') as direct_memory",[])).rows[0];
  if(memoryAccess?.can_claim!==true||memoryAccess.direct_memory!==false)throw Error('V4_MEMORY_DATABASE_ROLE_CHECK_FAILED');
  const ledgerAccess=(await query("select has_function_privilege(current_user,'aigf_worker.claim_world_ledger_v4()','EXECUTE') as can_claim,has_table_privilege(current_user,'aigf_worker.world_ledger_outbox_v4','SELECT,INSERT,UPDATE,DELETE') as direct_ledger",[])).rows[0];
  if(ledgerAccess?.can_claim!==true||ledgerAccess.direct_ledger!==false)throw Error('V4_LEDGER_DATABASE_ROLE_CHECK_FAILED');
  const groupAccess=(await query("select has_function_privilege(current_user,'aigf_worker.claim_group_memory_v4()','EXECUTE') as can_claim,has_table_privilege(current_user,'aigf_worker.group_memory_outbox_v4','SELECT,INSERT,UPDATE,DELETE') as direct_memory",[])).rows[0];
  if(groupAccess?.can_claim!==true||groupAccess.direct_memory!==false)throw Error('V4_GROUP_MEMORY_DATABASE_ROLE_CHECK_FAILED');
  const mediaAccess=(await query("select has_function_privilege(current_user,'aigf_worker.claim_studio_media_v4()','EXECUTE') as can_claim,has_table_privilege(current_user,'aigf_worker.studio_media_recovery_v4','SELECT,INSERT,UPDATE,DELETE') as direct_media",[])).rows[0];
  if(mediaAccess?.can_claim!==true||mediaAccess.direct_media!==false)throw Error('V4_MEDIA_DATABASE_ROLE_CHECK_FAILED');
  const candidate=process.env.AIGF_WORLD_RUNTIME_CANDIDATE==='1';
  if(candidate){
   const access=(await query("select has_function_privilege(current_user,'aigf_worker.claim_generation_shadow_r33()','EXECUTE') as allowed",[])).rows[0];
   if(access?.allowed!==true)throw Error('NATIVE_WORLD_CANDIDATE_CLAIM_REQUIRED');
  }
  if(process.argv.includes('--check')){console.log('V4_WORKER_DB_ROLE_PASS');return;}
  const {store,finalize}=createNativeCandidateWorkerDispatch(query,candidate),queue=createLocalGenerationQueue({token:cfg.token});
  console.log('V4_WORKER_READY');
  const memoryStore=createPersonaMemoryStore(query),ledgerStore=createWorldLedgerStore(query);
  const groupStore=createGroupMemoryStore(query);
  let nextFollowup=0;
  const mediaStore=createStudioMediaStore(query);
  const chatLoop=()=>runWorkerLoop({processOne:async()=>{const chat=await processOneGeneration({store,queue,finalize});if(chat!=='idle')return chat;const tasks=[()=>processOnePersonaMemory({store:memoryStore,queue}),()=>processOneWorldLedger({store:ledgerStore,queue}),()=>processOneGroupMemory({store:groupStore,queue})];for(let i=0;i<tasks.length;i++){const n=nextFollowup++%tasks.length;const result=await tasks[n]();if(result!=='idle')return result;}return 'idle';},signal:stop.signal,once:process.argv.includes('--once')});
  const mediaLoop=()=>runWorkerLoop({processOne:()=>processOneStudioMedia({store:mediaStore,queue}),signal:stop.signal,once:process.argv.includes('--once')});
  try{await Promise.all([chatLoop(),mediaLoop()]);}finally{stop.abort();}
 }finally{await db.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('V4_WORKER_START_OR_RUN_FAILED');process.exitCode=1;});
