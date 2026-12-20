import {groupTurn,readPublicLines} from './worldRuntimeLocalGroupR70.js';
/** R68: durable source-derived personal disclosure memory.
 * A statement is a received claim, NOT objective truth. No mutable summary
 * or duplicated source text in the save; derive from accepted receipts. */
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import {actorScene,addressed,follow,arrival} from './worldRuntimeLocalKnowledgeR67.js';
type Disclosure={actorId:string;turnId:string;replyId:string;scene:string;at:number;statement:string;kind:'claim'|'correction';speaker?:string};
const text=(m:{content?:unknown}|undefined)=>String((m?.content as {text?:string})?.text??'');
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function explicitStatement(player:string,name:string,allowFollow:boolean){
 // Colon is an intentional speech boundary. Do not infer a disclosure
 // from a question, request to relay later, or mention of another NPC.
 const who=esc(name)+(allowFollow?'|他|她|佢':'');
 const re=new RegExp('^(?:我)?(?:(?:直接|私下|悄悄|當面)\\s*)?(告訴|通知|更正|對)('+who+')(?:說|説|講)?[：:]\\s*([\\s\\S]{1,1200})$','u');
 const m=player.trim().match(re);
 if(!m||!m[3].trim())return;
 return {statement:m[3].trim(),kind:m[1]==='更正'?'correction' as const:'claim' as const};
}
export function personalDisclosures(n:Native,s:Snapshot,id:string):Disclosure[]{
 const name=s.meta.actorNames[id];if(!name)return [];
 const scenes=new Set(s.world.exposures.filter(e=>s.world.loop.operators.some(o=>o.id===e.operatorId&&o.actorId===id)).map(e=>e.scene));
 const titles=new Map(s.meta.scenes.map(x=>[x.id,x.title])),byId=new Map(n.history.map(m=>[m.id,m]));
 const count=new Map<string,number>();
 for(const scene of scenes)count.set(scene,Object.keys(s.meta.actorNames).filter(a=>actorScene(s,a,scene)).length);
 const out:Disclosure[]=[];let lastScene='',open=false;
 for(const r of s.world.receipts){
  if(r.observationOnly){open=false;continue;}
  if(r.scene!==lastScene){open=false;lastScene=r.scene;}
  if(!r.group&&!scenes.has(r.scene)){open=false;continue;}
  const u=byId.get(r.turnId),a=byId.get(r.acceptedId);if(u?.role!=='user'||a?.role!=='model'){open=false;continue;}
  const player=text(u),prose=text(a).split(/\n\s*[—─]{2,}\s*\n/u)[0];
  // A named character in prose is only a conservative witness heuristic;
  // exclude explicit absence / inability to hear. Never treat offscreen
  // prose or speaker's own assertion as proof of truth.
  const witnessed=prose.includes(name)&&!new RegExp(esc(name)+'[^。！？\n]{0,12}(?:不在場|不在這裏|不在這裡|沒有聽到|沒聽到|未聽到|聽不見|已經離開|並未出現)','u').test(prose);
  const single=count.get(r.scene)===1;
  const group=r.group??groupTurn({...s,world:{...s.world,scene:r.scene}},player,r.scene,0);
  if(group){
   const lines=readPublicLines(prose,group.actors);
   if(lines&&group.actors.some(a=>a.id===id)){
    if(group.kind!=='question'&&group.speech.length<=1200)out.push({actorId:id,turnId:r.turnId,replyId:r.acceptedId,scene:r.scene,at:r.at,statement:group.speech,kind:group.kind});
    // An actual accepted public utterance is heard by this audience.
    // Never promote a speaker's claim to an objective world event.
    for(const [i,line] of lines.entries())if(group.actors[i].id!==id)out.push({actorId:id,turnId:r.turnId,replyId:r.acceptedId,scene:r.scene,at:r.at,statement:line.speech,kind:'claim',speaker:line.name});
   }
   open=false;continue;
  }
  const d=explicitStatement(player,name,open&&single);
  if(d&&witnessed)out.push({actorId:id,turnId:r.turnId,replyId:r.acceptedId,scene:r.scene,at:r.at,...d});
  open=witnessed&&(!!d||addressed(name,player)||(open&&single&&follow(player))||(single&&arrival(player,titles.get(r.scene)??r.scene)));
 }
 return out;
}
const norm=(x:string)=>x.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu,'');
export function selectDisclosures(rows:readonly Disclosure[],query:string,budget=4500){
 const q=norm(query),grams=new Set(Array.from({length:Math.max(0,q.length-1)},(_,i)=>q.slice(i,i+2)));
 const rank=(r:Disclosure)=>{const v=norm(r.statement);let hits=0;for(const g of grams)if(v.includes(g))hits++;return hits;};
 const ranked=rows.map((r,i)=>({r,i,score:rank(r)})).sort((a,b)=>b.score-a.score||b.i-a.i);
 const chosen=new Map<string,{r:Disclosure;i:number}>();
 let size=0;
 // Reserve space for latest claims, then retrieve relevant older claims.
 // Return chronologically so later corrections remain later.
 const add=(x:{r:Disclosure;i:number})=>{const key=JSON.stringify([x.r.turnId,x.r.speaker??null]);if(chosen.has(key)||size+x.r.statement.length+120>budget)return;chosen.set(key,x);size+=x.r.statement.length+120;};
 for(const x of rows.slice(-3).map((r,i)=>({r,i:rows.length-Math.min(3,rows.length)+i})))add(x);
 for(const x of ranked){if(chosen.size>=12)break;add(x);}
 return [...chosen.values()].sort((a,b)=>a.i-b.i).map(x=>x.r);
}
export function disclosureContext(n:Native,s:Snapshot,id:string,query:string){
 const rows=selectDisclosures(personalDisclosures(n,s,id),query);if(!rows.length)return '';
 return ['【本人曾收到的說法】以下只記錄玩家及其他人物曾向此人物或在同場公開說過甚麼，不保證內容真實，不代表本人必須相信，更不代表其他角色知道。後來的更正也是新收到的說法，保留其來源及先後。若內容涉及傳聞或猜測，仍用傳聞或猜測理解。',...rows.map(r=>'T'+r.at+'｜'+(r.speaker?r.speaker+' 在同場公開說':r.kind==='correction'?'玩家更正':'玩家告知')+'：「'+r.statement+'」')].join('\n');
}
