/** Isolated pilot operator entry. Never accepts production credentials.
 * Reads exact DB context and invokes the already tested lifecycle.
 * No provider calls. Seed request / review files are private operator files. */
import {Pool} from 'pg';
import {readFileSync,writeFileSync} from 'node:fs';
import {readWorkerConfig,verifyWorkerDatabase} from './generationWorkerConfigV4.mjs';
import {createNativeShadowLifecycle} from '../worldRuntimeNativeLifecycleR37.ts';
import {inspectShadow} from '../worldRuntimeCloudBridgeLab.ts';
export async function runLifecycleCommand(query,args,io={read:readFileSync,write:writeFileSync}){
 const [cmd,uid,key,...rest]=args;
 if(!['status','seed-request','review-seed','initialize','review-rewind','rewind'].includes(cmd)||!(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(uid||''))||!key||key.length>256)throw Error('R46_COMMAND_INVALID');
 const lifecycle=createNativeShadowLifecycle(query);
 const write=(path,v)=>{if(!path)throw Error('R46_OUTPUT_REQUIRED');io.write(path,JSON.stringify(v,null,2),{flag:'wx',mode:0o600});};
 if(cmd==='status'){
  const r=(await query('select * from aigf_worker.read_shadow_context_r37($1,$2)',[uid,key])).rows[0];
  if(!r)throw Error('SHADOW_CONTEXT_MISSING');
  const state=await inspectShadow({key,payload:r.payload,history:r.history.map(m=>({...m,createdAt:Number(m.createdAt),speakerId:m.speakerId??undefined}))});
  return {status:state.status,revision:Number(r.revision)};
 }
 if(cmd==='seed-request'){const [output]=rest,r=await lifecycle.seedMessages(uid,key);write(output,r);return {status:'SEED_REQUEST_SAVED',revision:r.revision};}
 if(cmd==='review-seed'||cmd==='initialize'){
  const [rawFile,worldId,last]=rest;
  if(!rawFile||!/^r25-[a-z0-9-]{1,40}$/.test(worldId||'')||!last)throw Error('R46_SEED_ARGUMENTS');
  const raw=io.read(rawFile,'utf8');
  if(cmd==='review-seed'){const r=await lifecycle.reviewSeed(uid,key,raw,worldId);write(last,r);return {status:'SEED_REVIEW_SAVED',revision:r.revision,actors:r.review.actors.length};}
  if(!/^[0-9a-f]{64}$/.test(last))throw Error('R46_APPROVAL_REQUIRED');
  const r=await lifecycle.initialize(uid,key,raw,worldId,last);return {status:'SHADOW_INITIALIZED',revision:r.revision};
 }
 if(cmd==='review-rewind'){const r=await lifecycle.reviewRewind(uid,key);write(rest[0],r);return {status:'REWIND_REVIEW_SAVED',revision:r.revision};}
 if(!/^[0-9a-f]{64}$/.test(rest[0]||''))throw Error('R46_APPROVAL_REQUIRED');
 const r=await lifecycle.rewind(uid,key,rest[0]);return {status:'SHADOW_REWOUND',revision:r.revision};
}
async function main(){
 if(process.env.AIGF_V4_TARGET!=='pilot'||process.env.AIGF_WORLD_RUNTIME_CANDIDATE!=='1')throw Error('R46_PILOT_REQUIRED');
 const cfg=readWorkerConfig();
 const db=new Pool({connectionString:cfg.connectionString,ssl:{rejectUnauthorized:true},max:1,connectionTimeoutMillis:10000,statement_timeout:20000,query_timeout:25000});
 try{
  const query=(s,a)=>db.query(s,a);
  await verifyWorkerDatabase(query,cfg.login);
  const r=await runLifecycleCommand(query,process.argv.slice(2));
  console.log(JSON.stringify(r));
 }finally{await db.end();}
}
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('R46_LIFECYCLE_FAILED');process.exitCode=1;});
