import {readFileSync} from 'node:fs';
export function readWorkerConfig(env=process.env,read=readFileSync){
 const dir=env.CREDENTIALS_DIRECTORY;
 if(!dir)throw Error('V4_CREDENTIALS_DIRECTORY_REQUIRED');
 const file=name=>read(dir+'/'+name,'utf8').trim();
 const connectionString=file('database-url');
 const u=new URL(connectionString);
 // Production is a separate explicitly configured service, never a pilot fallback.
 const target=env.AIGF_V4_TARGET||'pilot';
 if(!['pilot','production'].includes(target))throw Error('V4_TARGET_INVALID');
 const project=target==='pilot'?'hmrcvjxdmedrjjcjbtmd':'ebinyocojscfnxskybax';
 const login=target==='pilot'?'aigf_v4_pilot_worker':'aigf_v4_production_worker';
 if(!['postgres:','postgresql:'].includes(u.protocol)||decodeURIComponent(u.username).split('.')[0]!==login||!u.password||!u.hostname||u.hash||u.search||u.pathname!=='/postgres'||(u.port&&u.port!=='5432'))throw Error('V4_DATABASE_URL_INVALID');
 const direct=u.hostname==='db.'+project+'.supabase.co'&&decodeURIComponent(u.username)===login;
 const pooled=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&decodeURIComponent(u.username)===login+'.'+project;
 if(!direct&&!pooled)throw Error('V4_DATABASE_TARGET_REQUIRED');
 const token=file('queue-token');if(token.length<32)throw Error('V4_QUEUE_TOKEN_REQUIRED');
 if(env.AIGF_WORLD_RUNTIME_CANDIDATE==='1'&&target!=='pilot')throw Error('NATIVE_WORLD_CANDIDATE_PILOT_ONLY');
 return {connectionString,token,login,target};
}
export async function verifyWorkerDatabase(query,login='aigf_v4_pilot_worker'){
 const r=await query(`select
  current_user as login,
  pg_has_role(current_user,'aigf_generation_worker','USAGE') as worker_role,
  has_table_privilege(current_user,'public.wetapp_messages','SELECT,INSERT,UPDATE,DELETE') as direct_messages,
  has_table_privilege(current_user,'public.wetapp_state','SELECT,INSERT,UPDATE,DELETE') as direct_state,
  has_table_privilege(current_user,'aigf_worker.generation_outbox_v4','SELECT,INSERT,UPDATE,DELETE') as direct_outbox,
  has_function_privilege(current_user,'aigf_worker.claim_generation_v4()','EXECUTE') as can_claim,
  (select rolsuper or rolbypassrls or rolcreaterole or rolcreatedb from pg_roles where rolname=current_user) as elevated`,[]);
 const row=r.rows[0];
 if(row?.login!==login||row.worker_role!==true||row.can_claim!==true||row.direct_messages!==false||row.direct_state!==false||row.direct_outbox!==false||row.elevated!==false)throw Error('V4_DATABASE_ROLE_CHECK_FAILED');
}
