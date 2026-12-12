/** Living World phase 2: a replayable, source-bound clock and agenda.
 * No wall-clock timers, extra generation calls, hidden canonical writes,
 * or dependence on local/remote finalizer versions. Unknown time stays unknown.
 */
import type {WorldSource} from './worldOs.js';
import type {ProjectedObservation} from './worldLedger.js';
type Unit='hour'|'day'|'week'|'month'|'year';
type Duration={amount:number;unit:Unit};
export type WorldTick=Duration&{sourceId:string;position:number;quote:string};
type AgendaRow={actor:string;key:string;goal:string;sourceId:string;position:number;status:'due'|'waiting'|'unclocked'|'open';delay?:Duration;elapsed?:number;remaining?:number};
type Projection={timeline:readonly ProjectedObservation[];open:readonly ProjectedObservation[];currentUncertain:readonly ProjectedObservation[];archived:readonly ProjectedObservation[];closed:readonly ProjectedObservation[];conflicts:readonly ProjectedObservation[]};
const digits:Record<string,number>={'零':0,'〇':0,'一':1,'二':2,'兩':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
const num=(raw:string)=>{
 if(/^\d{1,5}$/.test(raw))return Number(raw);
 if([...raw].every(c=>c in digits))return Number([...raw].map(c=>digits[c]).join(''));
 let total=0,part=0;
 for(const c of raw){if(c in digits){part=digits[c];continue;}const m=c==='十'?10:c==='百'?100:c==='千'?1000:0;if(!m)return NaN;total+=(part||1)*m;part=0;}
 return total+part;
};
const amountPattern='([0-9]{1,5}|[零〇一二兩两三四五六七八九十百千]{1,8})';
const unitPattern='(個?小時|時辰|個?鐘頭|日|天|個?星期|週|周|個?月|年)';
const duration=(n:string,u:string):Duration|null=>{
 const amount=num(n);if(!Number.isSafeInteger(amount)||amount<1||amount>36500)return null;
 // A fictional 時辰 is not necessarily a modern hour; leave it unknown.
 if(u==='時辰')return null;
 const unit:Unit=/月/.test(u)?'month':u==='年'?'year':/星期|週|周/.test(u)?'week':/日|天/.test(u)?'day':'hour';
 return {amount,unit};
};
const total0=():Record<Unit,number>=>({hour:0,day:0,week:0,month:0,year:0});
const names:Record<Unit,string>={hour:'小時',day:'日',week:'週',month:'月',year:'年'};
export const formatDuration=(d:Duration)=>d.amount+names[d.unit];
// Only a clear transition at the opening of a narrator response, or a
// source-backed event explicitly describing external-world elapsed time.
// Not countdowns, time-room elapsed time, retrospective ages or dialogue.
const outer='(?:現世|外界|外部世界|外界時間|現世時間)';
const openingClock=new RegExp('^\\s*(?:#{1,4}\\s*|[【\\[（(]\\s*)?'+outer+'\\s*(?:又過了|又過去|再過了|時間推進了?|向前推進了?|本輪經過了?|經過了|過了)\\s*'+amountPattern+'\\s*'+unitPattern+'(?=[。！；，、\\s】\\]）)\\n]|$)','u');
const explicitClock=new RegExp(outer+'\\s*(?:又過了|又過去|再過了|時間推進了?|向前推進了?|本輪經過了?|經過了|過了)\\s*'+amountPattern+'\\s*'+unitPattern+'(?=[。！；，、\\s】\\]）)\\n]|$)','u');
const planClock=new RegExp(amountPattern+'\\s*'+unitPattern+'\\s*後(?=[，、。；\\s]|[\\p{Script=Han}])','u');
const negated=/(?:如果|假如|倘若|可能|預計|預計要|估計|尚未|還沒|並未|不是|不會|倒數|倒計時|夢中|假設|預言|回憶|前曾|說道|問道|心想)/u;
// A chapter heading can identify a local day without proving external elapsed time.
export type SceneClock={sourceId:string;position:number;label:string;day?:number;phase?:string};
const sceneClock=(s:WorldSource,position:number):SceneClock|undefined=>{
 const header=/^\s*(?:\*\*)?【([^】\n]{1,240})】(?:\*\*)?/u.exec((s.content.text||'').slice(0,400));
 if(!header||!s.id)return;
 const parts=header[1].split(/[・·｜|]/u).map(x=>x.trim()).filter(x=>x&&!/[《》]/u.test(x));
 for(const part of parts){
  const day=/^([\p{Script=Han}]{0,12}?)第([零〇一二兩两三四五六七八九十百千\d]{1,8})[日天](?:晨至夜|晨|夜|清晨|早晨|傍晚|白日|午時)?$/u.exec(part);
  if(day){const n=num(day[2]);if(Number.isSafeInteger(n)&&n>0)return {sourceId:s.id,position,label:part,day:n,phase:day[1]||parts[0]};}
 }
 const time=parts.find(x=>/^(?:次日|翌日|翌晨|翌夜|當日|同日|清晨|晨光|晨|早晨|午時|午後|傍晚|黃昏|入夜|夜|深夜|夜深|夜半|夜闌|夜闌更深|最後一日|休整最後一日)$/u.test(x));
 if(time)return {sourceId:s.id,position,label:time};
 return undefined;
};
const keyOf=(o:ProjectedObservation)=>JSON.stringify([o.entityId,o.kind,o.key.normalize('NFKC').toLowerCase()]);
export function simulateLivingWorld(history:readonly WorldSource[],p:Projection){
 const rejected=new Set([...p.archived,...p.conflicts]);
 const bySource=new Map<string,ProjectedObservation[]>();
 for(const o of p.timeline){
  if(rejected.has(o)||o.kind!=='event'||o.key!=='elapsed-world-time'||!['established','change'].includes(o.state))continue;
  const list=bySource.get(o.sourceId)||[];list.push(o);bySource.set(o.sourceId,list);
 }
 const ticks:WorldTick[]=[];const seen=new Set<string>();let scene:SceneClock|undefined;
 const retiredClockSources=new Set(p.archived.filter(o=>o.kind==='event'&&o.key==='elapsed-world-time').map(o=>o.sourceId));
 const total=total0();
 for(let position=0;position<history.length;position++){
  const s=history[position];const raw=s.content?.text||'';
  if(s.role!=='model'||!s.id||seen.has(s.id)||retiredClockSources.has(s.id))continue;
  seen.add(s.id);
  const local=sceneClock(s,position);if(local)scene=local;
  const candidates:{d:Duration;quote:string}[]=[];
  const a=openingClock.exec(raw);
  if(a&&!negated.test(a[0])){const d=duration(a[1],a[2]);if(d)candidates.push({d,quote:a[0].trim()});}
  for(const o of bySource.get(s.id)||[]){
   if(!raw.includes(o.quote)||negated.test(o.quote)||/[「『“”」』]/u.test(o.quote))continue;
   const m=explicitClock.exec(o.quote);if(!m)continue;
   const at=raw.indexOf(o.quote)+m.index;const prefix=raw.slice(Math.max(0,at-140),at);
   if(/[「『“][^」』”]*$/u.test(prefix)||negated.test(prefix.split(/[。！？；\n]/u).at(-1)||''))continue;
   const d=duration(m[1],m[2]);if(d)candidates.push({d,quote:o.quote});
  }
  // Two inconsistent claims from one reply are not two independent time skips.
  if(!candidates.length||candidates.some(c=>c.d.amount!==candidates[0].d.amount||c.d.unit!==candidates[0].d.unit))continue;
  const {d,quote}=candidates[0];
  ticks.push({...d,sourceId:s.id,position,quote});total[d.unit]+=d.amount;
 }
 const closed=new Set(p.closed.map(keyOf));
 const actors=new Map<string,ProjectedObservation>();
 for(const o of [...p.open,...p.currentUncertain]){
  if(!['goal','faction'].includes(o.kind)||!['established','change','plan','correction'].includes(o.state)||closed.has(keyOf(o))||rejected.has(o))continue;
  if(!o.subject.trim()||/^(?:我|玩家|主角|主人公|你|系統|旁白|世界)$/u.test(o.subject.trim())||!o.quote.includes(o.subject)||history[o.position]?.role!=='model')continue;
  // Faction membership, names, historical locations and contracts are facts,
  // not independently executable goals. Old undated plans require reconfirmation.
  if(o.kind==='faction'&&o.state!=='plan'&&!/(?:goal|objective|intent|plan|agenda|commitment|initiative|strategy|stance|movement|task)/iu.test(o.key))continue;
  const k=keyOf(o),prev=actors.get(k);if(!prev||o.position>prev.position)actors.set(k,o);
 }
 const agenda:AgendaRow[]=[];
 // Prefix totals avoid repeatedly scanning the whole transcript per actor.
 const suffix=total0();const elapsedByPosition=new Map<number,Record<Unit,number>>();
 const tickAt=new Map(ticks.map(t=>[t.position,t]));const actorPositions=new Set([...actors.values()].map(o=>o.position));
 for(let i=history.length-1;i>=0;i--){if(actorPositions.has(i))elapsedByPosition.set(i,{...suffix});const t=tickAt.get(i);if(t)suffix[t.unit]+=t.amount;}
 for(const o of actors.values()){
  const row:AgendaRow={actor:o.subject,key:o.key,goal:o.value,sourceId:o.sourceId,position:o.position,status:'open'};
  const m=planClock.exec(o.quote);
  if(m&&o.state==='plan'&&!negated.test(o.quote)&&/(?:打算|計劃|計畫|將會|將於|準備|約定|決定|預定|承諾|安排|定於|將在|會在)/u.test(o.quote)){
   const delay=duration(m[1],m[2]);if(delay){
    // Only later verified intervals can advance this commitment.
    const later=elapsedByPosition.get(o.position)||total0();
    const elapsed=later[delay.unit];
    const mixed=Object.entries(later).some(([u,n])=>u!==delay.unit&&n>0);
    row.delay=delay;row.elapsed=elapsed;
    if(elapsed>=delay.amount){row.status='due';row.remaining=0;}
    else if(mixed||elapsed===0){row.status='unclocked';}
    else{row.status='waiting';row.remaining=delay.amount-elapsed;}
   }
  }
  // Avoid resurrecting old untimed intentions merely because an extractor
  // never closed their key. Retain long-term goals as background in the ledger.
  if((row.status==='open'||row.status==='unclocked')&&history.length-1-row.position>160)continue;
  agenda.push(row);
 }
 const priority={due:0,open:1,unclocked:2,waiting:3};
 agenda.sort((a,b)=>priority[a.status]-priority[b.status]||(a.status==='due'?a.position-b.position:b.position-a.position)||a.actor.localeCompare(b.actor));
 if(scene&&history.length-1-scene.position>24)scene=undefined;
 return {ticks,total,agenda,scene};
}
export function compileLivingWorld(sim:ReturnType<typeof simulateLivingWorld>,budget=1350):string{
 if(!sim.ticks.length&&!sim.agenda.length&&!sim.scene)return '';
 const clocks=Object.entries(sim.total).filter(([,v])=>v>0).map(([unit,amount])=>formatDuration({unit:unit as Unit,amount}));
 const lines=['LIVING WORLD — computed from retained story evidence; not future canon.',
  'Elapsed external-world intervals observed: '+(clocks.join(' + ')||'unknown')+'. These are known intervals, not an absolute date. Units are not converted without a calendar.',
  ...(sim.scene?['Latest scene-local clock #'+(sim.scene.position+1)+': '+sim.scene.label+'. This is a local heading, not a global elapsed interval.']:[]),
  'Independent actors may pursue their own objectives. Due = sufficient verified time has elapsed, NOT that the action succeeded. Respect the current scene, secrets, travel and resources; reveal effects only through a plausible in-world channel. Do not force a mission or recycle a completed arc.'];
 let used=lines.join('\n').length;
 if(used>budget)return '';
 const seen=new Set<string>();
 for(const a of sim.agenda){
  if(seen.has(a.actor))continue;
  const status=a.status==='due'?'DUE TO ACT':a.status==='waiting'?'WAITING '+formatDuration({amount:a.remaining!,unit:a.delay!.unit}):a.status==='unclocked'?'TIME UNKNOWN':'INDEPENDENT OBJECTIVE';
  const line='- '+status+' #'+(a.position+1)+' '+a.actor+' / '+a.key+': '+a.goal;
  if(used+line.length+1>budget)continue;
  lines.push(line);used+=line.length+1;seen.add(a.actor);if(seen.size>=4)break;
 }
 return lines.join('\n');
}
