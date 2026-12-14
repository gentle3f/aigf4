/** R24 isolated playable session. All generated text is provisional until
 * accepted. The world checkpoint and story are committed as one value. */
import {createHarborWorld,scenes} from './worldRuntimeHarborDemo.js';
import {prepareWorldTurn,commitWorldTurn,visibleEvents,type WorldRuntime} from './worldRuntimeBridgeLab.js';
import {NARRATIVE_CRAFT_R19} from './worldNarrativeCraftLab.js';
export type Message={role:'system'|'assistant'|'user';content:string};
export type Turn={id:string;player:string;prose:string;elapsed:number;scene:string;before:WorldRuntime};
export type Input={id:string;player:string;elapsed:number;scene:string;fixed:string};
export type Pending={input:Input;revision:number;status:'generating'|'ready'|'uncertain';prose?:string;reason?:string};
export type Game={schema:1;world:WorldRuntime;turns:Turn[];fixed:string;pending:Pending|null;spentUSD:number;spentDiem:number;unknownCharges:number;requests:number};
export const MODEL='glm-5-3-flash-uncensored';
export const OPENING='雲港的清晨，窗外船帆沿水道緩緩移動。你在城中有一間私人煉器室，桌上放著常用工具及自己的筆記。港務廣場、雲燈市集和匠師書院都可以自由前往。今日沒有必須完成的任務。你想做甚麼，由你決定。';
export const DEFAULT_FIXED='你是互動小說旁白，以自然繁體中文寫出具體場面、人物及對話。玩家的身份、能力及財產以玩家與已有小說明確建立的事實為準，未確立的能力或財產不擅自增加。尊重玩家行動和節奏；不可擅自購買、簽約、承諾、加入勢力或替玩家選擇下一步。\n'+NARRATIVE_CRAFT_R19;
export const sceneTitle=(id:string)=>scenes.find(s=>s.id===id)?.title??id;
const sceneOK=(s:string)=>scenes.some(x=>x.id===s);
export function newGame(budget=8):Game{
 if(![4,8].includes(budget))throw Error('INVALID_BUDGET');
 return {schema:1,world:createHarborWorld(budget),turns:[],fixed:DEFAULT_FIXED,pending:null,spentUSD:0,spentDiem:0,unknownCharges:0,requests:0};
}
export function begin(g:Game,input:Input):Game{
 if(g.pending)throw Error('PENDING_TURN');
 if(g.turns.length>=120)throw Error('PILOT_TURN_LIMIT');
 if(typeof input.id!=='string'||!input.id||typeof input.player!=='string'||!input.player.trim()||input.player.length>6000||typeof input.fixed!=='string'||input.fixed.length>16000||!sceneOK(input.scene)||!Number.isSafeInteger(input.elapsed)||input.elapsed<0||input.elapsed>100)throw Error('INVALID_INPUT');
 prepareWorldTurn(g.world,{turnId:input.id,elapsed:input.elapsed,scene:input.scene});
 return {...g,fixed:input.fixed,pending:{input:structuredClone(input),revision:g.world.revision,status:'generating'},requests:g.requests+1};
}
export function messages(g:Game):Message[]{
 const p=g.pending;if(!p)throw Error('NO_PENDING');
 const prep=prepareWorldTurn(g.world,{turnId:p.input.id,elapsed:p.input.elapsed,scene:p.input.scene});
 const facts=prep.visible.map(e=>'['+e.id+' T'+e.at+'] '+e.description);
 // Always include clock, including zero time and no event. Public information
 // is available through plausible channels, not automatic player knowledge.
 const context=['【獨立世界狀態】','本輪開始 T'+g.world.loop.lab.tick+'；經玩家選定推進 '+p.input.elapsed+' 單位後，結束 T'+prep.next.loop.lab.tick+'。','本輪玩家選定場景：'+sceneTitle(p.input.scene)+'。','時間及場景是本輪明確輸入，不能替玩家推進到更晚或移到別處。時間單位是故事抽象刻度，非固定分鐘。','以下已發生事件可透過相關現場或消息渠道接觸，並非玩家已知；未發生的引擎控制事項不可寫成已發生。可自由演繹其他人物、日常與非引擎事件；不得改寫已建立的倉庫租約、供應網或雲燈展示成果。',...facts.length?facts:['目前沒有可接觸的已完成引擎事件。']].join('\n');
 return [{role:'system',content:[p.input.fixed,context].filter(Boolean).join('\n\n')},{role:'assistant',content:OPENING},...g.turns.flatMap(t=>[{role:'user' as const,content:t.player},{role:'assistant' as const,content:t.prose}]),{role:'user',content:p.input.player}];
}
export function ready(g:Game,id:string,prose:string,cost:{usd:number;diem:number}):Game{
 if(g.pending?.status!=='generating'||g.pending.input.id!==id||g.pending.revision!==g.world.revision||!prose.trim()||prose.length>40000||![cost.usd,cost.diem].every(n=>Number.isFinite(n)&&n>=0))throw Error('INVALID_GENERATION');
 return {...g,spentUSD:g.spentUSD+cost.usd,spentDiem:g.spentDiem+cost.diem,pending:{...g.pending,status:'ready',prose}};
}
export function uncertain(g:Game,id:string,reason:string,cost?:{usd:number;diem:number}):Game{
 if(g.pending?.status!=='generating'||g.pending.input.id!==id)throw Error('NO_GENERATION');
 return {...g,spentUSD:g.spentUSD+(cost?.usd??0),spentDiem:g.spentDiem+(cost?.diem??0),unknownCharges:g.unknownCharges+(cost?0:1),pending:{...g.pending,status:'uncertain',reason}};
}
export function accept(g:Game,id:string):Game{
 const p=g.pending;
 if(p?.status!=='ready'||p.input.id!==id||p.revision!==g.world.revision||!p.prose)throw Error('INVALID_ACCEPT');
 const prep=prepareWorldTurn(g.world,{turnId:id,elapsed:p.input.elapsed,scene:p.input.scene});
 const next=commitWorldTurn(g.world,prep,'accepted:'+id);
 return {...g,world:next,pending:null,turns:[...g.turns,{id,player:p.input.player,prose:p.prose,elapsed:p.input.elapsed,scene:p.input.scene,before:g.world}]};
}
export function discard(g:Game,id:string):Game{
 if(!g.pending||g.pending.input.id!==id||g.pending.status==='generating')throw Error('INVALID_DISCARD');
 return {...g,pending:null};
}
export function undo(g:Game):Game{
 if(g.pending||!g.turns.length)throw Error('CANNOT_UNDO');
 return {...g,world:g.turns.at(-1)!.before,turns:g.turns.slice(0,-1)};
}
export function view(g:Game){
 const p=g.pending;
 return {model:MODEL,opening:OPENING,scenes,scene:g.world.scene,tick:g.world.loop.lab.tick,fixed:g.fixed,turns:g.turns.map(({before,...t})=>t),events:visibleEvents(g.world),pending:p?{...p,preview:prepareWorldTurn(g.world,{turnId:p.input.id,elapsed:p.input.elapsed,scene:p.input.scene}).visible,request:messages(g)}:null,spentUSD:g.spentUSD,spentDiem:g.spentDiem,unknownCharges:g.unknownCharges,requests:g.requests};
}
