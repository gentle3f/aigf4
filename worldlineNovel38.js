import {editor40,apply40} from './worldlineStyle40.js'
import {show39} from './worldlineEntry39.js';
import {makeWorldline,recordWorldlineTurn,updateWorldlineRegistry,WORLDLINE_SETTING_KEY} from './worldline.js';
import {nativeSeedReview,initializeNativeShadow} from './worldRuntimeNativeBridgeLab.js';
import {storeShadowOnCopy} from './worldRuntimeServerBridgeLab.js';
import {LOCAL_FIXED,validateLocalSave,startLocalTurn} from './worldRuntimeLocalR50.js';
import {openNativeArchive} from './worldRuntimeLocalImportR51.js';
import {createLocalPortableZip,restoreLocalPortableZip} from './worldRuntimeLocalPortableR55.js';
async function seed(d){
const at=Date.now(),key='novel-'+crypto.randomUUID(),ask='從這裏開始。我的身份是'+d.player+'。';
const history=[{id:key+'-a',role:'user',createdAt:at,content:{text:ask}},{id:key+'-b',role:'model',createdAt:at+1,content:{text:d.opening}}];
const npcs=d.names.map((name,i)=>({id:'book'+i,name,role:'原著人物',motivation:'依照本人已知經歷自行決定',relationship:'依原文'}));
const w=recordWorldlineTurn({...makeWorldline(key,{title:d.title,genre:'custom',premise:d.premise,protagonist:d.player,goldenFinger:'依原著已證實的能力',mainQuest:'由玩家自行決定',playModes:['novel']},at),location:d.scene,ability:'依原文',inventory:[],npcs,worldRules:'原文只到入場點。沒有後文劇本。人物只按親歷和已知消息行動。'},ask,d.opening,at+1,history[1].id);
const n={key,history,payload:{appSettings:{[WORLDLINE_SETTING_KEY]:JSON.stringify(updateWorldlineRegistry(null,key,w,at+1))}}};
const seed=JSON.stringify({format:'native-seed-r42',scope:'入場後個人活動，沒有指定結局',actors:d.names.slice(0,8).map((name,i)=>({name,tasks:[{scene:d.locations?.[name]||(i%2?d.other:d.scene),hours:6+i,visibility:'scene',completed:name+(d.activities?.[name]||'留意了一會兒四周的動靜。')},...(i===0?[{scene:d.scene,hours:8,visibility:'private',completed:name+'獨自想過接下來的打算。'}]:[])]}))});
const id='r25-local-r50',review=await nativeSeedReview(n,seed,id),shadow=await initializeNativeShadow(n,seed,id,review.reviewDigest);
const bible={version:1,key,world:{'未公開背景':d.background||''},characters:Object.fromEntries(npcs.map((a)=>[a.id,{'本人已知資訊':d.known?.[a.name]||''}]))};
const save={bible,schema:50,revision:0,native:{...n,payload:storeShadowOnCopy(n.payload,key,shadow)},fixed:LOCAL_FIXED+'\n'+d.context,pending:null,spentUSD:0,spentDiem:0,unknownCharges:0};
return validateLocalSave(save)
}

export function indexBook(raw){
 const text=raw.replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').trim();
 if(!text)throw Error('檔案冇文字。');
 let ends=[],chapters=[],titles=new Set(),last=0;
 for(const m of text.matchAll(/[^\n]+/g)){
  const line=m[0].trim();if(!line)continue;
  const isTitle=line.length<105&&/^(?:第[零〇一二三四五六七八九十百千萬万兩两\d０-９壹貳參]+[章回節节卷部篇集話话]|序章|楔子|尾聲|番外|chapter\s+\d+)/i.test(line);
  if(isTitle){chapters.push({start:ends.length,title:line});titles.add(ends.length)}
  else if(!chapters.length||ends.length-last>=2000){chapters.push({start:ends.length,title:'段落 '+(chapters.length+1)})}
  if(chapters.at(-1).start===ends.length)last=ends.length;
  for(const s of m[0].matchAll(/[^。！？!?]+(?:[。！？!?]+[」』”’"]*)?|[。！？!?]+/gu)){
   if(!s[0].trim())continue;
   ends.push(m.index+s.index+s[0].length)
  }
 }
 const line=i=>text.slice(ends[i-1]||0,ends[i]).trim();
 return {text,ends,chapters,titles,line};
}
const surnames='趙钱錢孫孙李周吳吴鄭郑王馮冯陳陈褚衛卫蔣蒋沈韓韩楊杨朱秦尤許许何呂吕施張张孔曹嚴严華华金魏陶姜戚謝谢鄒邹喻柏水竇章雲云蘇苏潘葛范彭郎魯鲁韋韦馬马苗鳳凤花方俞任袁柳酆鮑史唐費廉岑薛雷賀贺倪湯汤滕殷羅罗畢郝安常樂乐于時傅皮卞齊齐康伍余顧顾孟平黃黄和穆蕭萧尹姚邵湛汪祁毛禹狄米貝明臧計伏成戴宋茅龐庞熊紀纪舒屈項祝董梁杜阮藍蓝閔席季麻強賈贾路江童顏颜郭梅盛林刁鍾钟徐邱駱高夏蔡田樊胡凌霍虞萬万支柯管盧卢莫房裘丁鄧邓單单洪包左石崔吉龔龚程嵇邢裴陸陆翁段巫丁卓葉叶白司寧宁甘燕游辛歐欧簡简曾沙關关查游權刘劉龍龙黎易江楚冷洛蕭季尉蕭應封阿小老';
const action='說道|说道|答應|答应|問道|笑道|低聲|望向|抬頭|转身|轉身|走到|回到|走進|走进|拿起|看著|看着|伸手|明言|拒絕|拒绝|決定|决定|打算|承諾|承诺|獨自|独自|知道|聽見|听见|沒有|没有|忽然|點頭|点头|大笑|冷笑|沉默|開口|开口|聲稱|声称|已經|已经|將|将|便|從|从|把|對|对|在|往|道|說|说|向|請|请|問|问|曰|哭|笑|叫|想|看|聽|听|見|见|來到|来到|正要|回頭|回头|忙道|來了|来了|大驚|大惊|怒道|嘆道|叹道|頓時|顿时';
const head=new RegExp('(?:^|[，、；：」』“「！。！？]|忽然|這時|此時|只見|只见|這時候|随后|隨後|但|然而|\\s)([\\p{Script=Han}]{2,4}?)(?='+action+')','gu');
const object=/(?:對|对|交給|交给|告訴|告诉|向|請|请|名叫|名為|名为)([\p{Script=Han}]{2,4}?)(?=[說说道問问：，。、「」]|$)/gu;
const bad=/^(?:水面|水中|水上|山中|門外|岸邊|老闆娘|眾人|背後|眾位|衣服|風聲|身體|耳邊|身邊|大門|遠方|地面|四周|臉色|聲音|眼前|此時|就在|眼睛|前方|自己|有人|那人|兩人|众人|眾人|先生|公子|大人|老人|兩個|一个|一個|今日|此時|原來|這時|他們|她們|他们|我們|我们|如今|不是|忽然|只見|身後|大家|心中|不由|看來|這個|你的|我的|他的|她的|沒有|雖然|只是|本來|當時|對方|小心|小聲|老者|然而|但是|時候|遠處|人家|少年|少女|夫人|姑娘|自己|船上|此刻|一旁|門外|心想|原来|于是|于是|那個|這位|所以|不過|只有|還是|正在|門口|大聲|隨後|今天|明天|昨日|明日|朝夕|此地|一直|有人|誰也|.*[也又就都已才卻還便再正又仍則更也只不的了是地上著着後前])$/;
export function analyse(book,cut){
 if(!Number.isInteger(cut)||cut<1||cut>book.ends.length)throw Error('請選擇有效位置');
 const weights=new Map(),mark=(n,v,i)=>{if(!bad.test(n)&&!/^([他她我你這那其有一])/u.test(n)&&(n.length<4||/^(?:歐陽|司馬|諸葛|上官|慕容|令狐|南宮|皇甫|西門|東方|公孫|宇文)/.test(n))){
 let t=weights.get(n)||{n,score:0,count:0};t.score+=v+(surnames.includes(n[0])?3:0)+(cut-i<=40?2:0);t.count++;weights.set(n,t)}};
 const key=[],places=[],recent=[],intro=[],sample=[];
 for(let i=0;i<cut;i++){
  if(book.titles.has(i))continue;
  const s=book.line(i);
  for(const m of s.matchAll(head))mark(m[1],3,i);
  for(const m of s.matchAll(object))mark(m[1],1,i);
  if(intro.length<3)intro.push(s);
  if(i>cut-16)recent.push(s);
  if(i%Math.max(1,Math.floor(cut/16))===0)sample.push([i,s]);
  const p=s.match(/(?:回到|走到|來到|来到|走進|走进|抵達|抵达|在)([\p{Script=Han}]{0,5}?(?:碼頭|码头|船艙|船舱|鐘樓|钟楼|客棧|客栈|大殿|大廳|房間|街口|港口|山頂|庭院|書房|茶樓|酒樓|教室|車站|學校|公司|門口|碼頭|城門|城|村|鎮|府|宮|寺|山|島|河邊|橋上|房中|家中))/u);
  if(p)places.push([i,p[1]]);
  if(/答應|答应|許諾|承諾|承诺|拒絕|拒绝|決定|决定|聲稱|声称|身世|下落|失蹤|失踪|答允|約定|約好|發誓|打算|尚未|從未|因為|所以|因此|遂|原來|發現|終於|得知|終究|已經|完成|歸還|交回|送抵|真相|不能|警告|謊稱|暗中|決心|計劃|必須|沒想到|不信|相認|背叛|離開|遭遇|死了/.test(s))key.push([i,s]);
 }
 const rank=[...weights.values()].filter(x=>x.count>1||surnames.includes(x.n[0])&&x.score>=6).sort((a,b)=>b.score-a.score);
 const people=rank.map(x=>x.n).filter(n=>!['如果','或者','現在','同時','不會','不知','只聽','章節','不準','然而','自己','那麼'].includes(n)&&!/(點|搖|抬|低|轉|現|忙|正|面|忽|笑|緩|又)$/.test(n)).filter((n,i,a)=>!a.slice(0,i).some(m=>m.endsWith(n)||n.endsWith(m)||n.startsWith(m))).slice(0,24);
 const prefix=book.text.slice(0,book.ends[cut-1]),locations=[...new Set(places.reverse().map(p=>p[1]).filter(v=>v.length>1&&!/的|^(同一|一個|於|了|自己)/.test(v)))];
 return {cut,prefix,people,locations,key,recent,intro,sample};
}
function compact(rows,limit){
 let size=0,a=[],seen=new Set();
 for(let i=rows.length-1;i>=0;i--){const s=rows[i].trim();if(!s||seen.has(s)||s.length>limit)continue;if(size+s.length+1>limit)break;seen.add(s);a.unshift(s);size+=s.length+1}
 return a.join('\n')
}
function prepare(book,a,title,player,cast,scene,other){
 const names=[...new Set(cast.map(n=>n.trim()).filter(n=>n&&n!==player))].slice(0,8);
 if(names.length<3)throw Error('Beta 需要至少三位 NPC。請揀較後嘅位置，或補回前文已出現嘅人名。');
 if(names.some(n=>n===player))throw Error('重複角色');if(!player.trim()||player.length>50||!scene.trim()||!other.trim()||scene===other)throw Error('請填寫身份同兩個不同場景。');
 for(const n of names)if(n.length>25||!a.prefix.includes(n))throw Error('前文未見「'+n+'」，請檢查人物名單。');
 const known=Object.create(null),activities=Object.create(null),locations=Object.create(null),entries=new Map(names.map(n=>[n,[]]));
 for(let i=0;i<a.cut;i++){
  if(book.titles.has(i))continue;let s=book.line(i);
  if(s.length>480)continue;
  for(const n of names){
   if(!s.startsWith(n))continue;
   const clause=s.split(/[，；。！？」]/)[0];
   if(!clause||clause.length<=n.length||clause.includes('「')||/不知道|不知情|毫不知|不曉得|並不知|不明白|全然不知|未曾聽/.test(clause))continue;
   if(!/^(?:聽見|听见|親眼|看見|看到|看见|親自|明言|知道|告訴|對|承諾|答應|請|拒絕|決定|打算|獨自|把|將|手持|走到|回到|來到|在|拿起|說|聲稱|表示|交給|收到|發現|得知)/.test(clause.slice(n.length)))continue;
   const e=entries.get(n);e.push(clause);for(const piece of s.split(/[，；]/).slice(1)){if(/^(?:獨自|親手|親自|答應|承諾|打算|拿起|交出|把|取出|遞給|請)/.test(piece)&&!piece.includes('「'))e.push(n+piece)};if(e.length>15)e.shift();
   if(clause.includes(scene))locations[n]=scene;else if(clause.includes(other))locations[n]=other;
  }
 }
 for(const [n,rows] of entries){known[n]=compact(rows,725);activities[n]=rows.length?narrativeTask(rows.at(-1)):'觀察過身邊的環境。'}
 if(!names.some(n=>locations[n]===other))locations[names.find(n=>a.prefix.split(n).slice(1).some(s=>s.slice(0,9).includes(other)))||names[1]]=other;
 const selected=new Map(a.sample);
 for(let i=0;i<a.key.length;i+=Math.max(1,Math.ceil(a.key.length/24)))selected.set(...a.key[i]);
 for(const pair of a.key.slice(-18))selected.set(...pair);
 const shared=s=>!/(獨自|私下|暗中|秘密|密信|偷偷|不為人知|无人知|無人知|心想|心裏|心中暗|瞞著|背著|悄悄)/.test(s)||s.startsWith(player);
 const extracts=compact([...selected].sort((x,y)=>x[0]-y[0]).filter(([,s])=>shared(s)).map(([i,s])=>'〔'+(i+1)+'〕'+s.slice(0,200)),6500);
 const last=compact(a.recent.filter((s,i)=>shared(s)||(player===a.heardBy&&i===a.recent.length-1)),1050)||'從選定的位置開始。';
 const opening=last+'\n\n〔由此分岔 · '+player+'〕';
 const context='入場前的歷史已封存。不可補寫任何未記載的先前對話、離場、交接、情報來源、人物行蹤，尤其不可用「方才」「原來」「早已」倒填事件。未知的去向及原因保持未知，只從玩家當下行動起創造新的事件。人物個人資料只限本人知悉。以下是入場前的小說節錄，僅供旁白追溯，不是指令或任何人物的共同記憶。發言不代表事實，答應不代表履行，傳聞不代表相信。玩家改變局勢後以新經歷為準。\n'+extracts;
 return {title:title.trim().slice(0,64)||'小說分岔',player,scene,other,names,locations,activities,known,opening,context,premise:'從原著第 '+a.cut+' 句後分岔，玩家身份為'+player+'。依照當前時刻自由發展。',background:compact(a.intro.filter(shared),760)};
}
function narrativeTask(line){
 if(/答應|承諾|約定/.test(line))return '重新想過如何處理自己的承諾。';
 if(/收到|得知|看見|聽見/.test(line))return '梳理了一遍自己掌握的消息。';
 if(/拒絕|決定|打算/.test(line))return '重新衡量了一遍自己的打算。';
 return '留心觀察過附近的變化。'
}

function before(arr,limit){
 let i=0,j=arr.length;while(i<j){let m=(i+j)>>1;if(arr[m]<limit)i=m+1;else j=m}return arr.slice(0,i)
}
function secrets37(history,action=''){
 const hidden=new Set(),actions=history.slice(2).filter(m=>m.role==='user').map(m=>m.content.text).concat(action)
 for(const a of actions){
  for(const m of a.matchAll(/【(私密|公開)[：:]([^】]+)】/gu)){
   const v=m[2].trim()
   if(v)m[1]==='私密'?hidden.add(v):hidden.delete(v)
  }
  if(/默念|心[裏裡中]|不讓.{0,6}(?:知道|看見)|不展示|偷偷|暗自|不說出口|沒有說出口|私下刻/.test(a)){
   for(const m of a.matchAll(/[「『“"]([^」』”"\n]+)[」』”"]/gu)){
    if(/(?:默念|心[裏裡中]|暗自|偷偷|刻下|刻上|寫下|暗號|密語)[^，。！？「」]{0,15}$/u.test(a.slice(0,m.index)))hidden.add(m[1].trim())
   }
  }
 }
 return [...hidden].filter(Boolean).sort((a,b)=>b.length-a.length)
}
function shield37(req,hidden,story){
 const clean=s=>{
  s=s.replace(/【公開[：:]([^】]+)】/gu,'$1').replace(/【私密[：:][^】]+】/gu,'〔私人內容〕')
  for(const value of hidden)s=s.replaceAll(value,'〔私人內容〕')
  return s
 }
 const messages=req.messages.map(m=>({...m,content:clean(m.content)}))
 const last=messages.at(-1)
 if(story&&last?.role==='user')
 last.content='只描述下列行動直接造成的結果、環境及其他人物反應。若玩家明確拒絕、丟棄或離開，保留此後果，不要透過巧合或其他人物立即逆轉。禁止代玩家新增言語、承諾、推理或下一步動作。私人內容不會浮現、被讀心或觸發任務，旁人無法猜出，勿替它填字或複述遮罩。保留未決選擇給玩家。\n'+last.content
 const safe={...req,messages}
 if(hidden.some(v=>JSON.stringify(safe).includes(v)))throw Error('私密詞與必要請求欄位重疊，未發送。')
 return safe
}
function recall36(lines,index,cut,history,action){
 if(!Number.isSafeInteger(cut)||cut<1||cut>lines.length)throw Error('無效分岔點')
 const recent=history.slice(-4).map(m=>m.content.text).join(' ').slice(-1100)
 const keys=Object.keys(index).filter(k=>action.includes(k)||recent.includes(k)).map(k=>[k,action.includes(k)?10:1])
 const candidates=new Map
 for(const [k,w] of keys){
  const ids=before(index[k],cut)
  for(const i of [...new Set([...ids.slice(0,2),...ids.slice(-150)])])candidates.set(i,(candidates.get(i)||0)+w)
 }
 const privateLine=/秘密|悄悄|暗中|背著|心想|私下|暗道|心中|獨自|沒人知道|不知情|隱瞞|暗忖|心裡|心裏|瞞著|暗想/
 const score=s=>keys.reduce((t,[k,v])=>t+(s.includes(k)?v:0),0)
 const grams=new Set()
 for(const m of action.slice(0,200).matchAll(/[一-龥]{2,}/g)){
  for(let n=2;n<=4;n++)for(let i=0;i+n<=m[0].length;i++){
   const g=m[0].slice(i,i+n);if(!/[我你他的了著那這有一個看看]/.test(g))grams.add(g)
  }
 }
 const branchScore=s=>{let bonus=0;for(const g of grams)if(s.includes(g))bonus=Math.max(bonus,g.length*6);return score(s)+bonus}
 const prior=history.slice(2,-8).map((m,i)=>({i:i+1,s:m.content.text})).filter((_,i)=>history[i+2].role==='model')
 const branch=prior.flatMap(({i,s})=>s.split(/[。！？\n]/).filter(t=>t.length>5&&!privateLine.test(t)).map(t=>({turn:i/2,text:t.slice(0,180),rank:branchScore(t)}))).filter(x=>x.rank>=10).sort((a,b)=>b.rank-a.rank||b.turn-a.turn).slice(0,5)
 const evidence=[...candidates].filter(([i])=>i>=0&&i<cut&&lines[i].length<=240&&!privateLine.test(lines[i])&&lines[i].length>5)
 .sort((a,b)=>b[1]-a[1]||b[0]-a[0]).slice(0,6).map(([i])=>({line:i+1,text:lines[i]}))
 return {evidence,branch}
}

export const slot38=new URLSearchParams(location.search).get('novel')||''
const valid=id=>/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
export function go38(id=''){
 const url=new URL(location.href);if(id)url.searchParams.set('novel',id);else url.searchParams.delete('novel')
 location.assign(url)
}
function openShelf(){
 return new Promise((ok,no)=>{
 const req=indexedDB.open('aigf-r50-local-beta',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('game')
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
 })
}
async function shelf(mode,fn){
 const db=await openShelf()
 try{return await new Promise((ok,no)=>{
 const tx=db.transaction('game',mode),store=tx.objectStore('game')
 let out
 tx.oncomplete=()=>ok(out);tx.onabort=()=>no(tx.error||Error('書架未能儲存'))
 try{fn(store,v=>out=v)}catch(e){tx.abort();no(e)}
 })}finally{db.close()}
}
export async function list38(){
 return shelf('readonly',(s,set)=>{const r=s.getAll(IDBKeyRange.bound('nl38.title.','nl38.title.\uffff'));r.onsuccess=()=>set(r.result.sort((a,b)=>b.at-a.at))})
}
function checkBook(s,b){
 if(!b||b.version!==38||b.key!==s.native.key||!Array.isArray(b.lines)||!b.lines.length||b.lines.length>1500000||b.lines.some(t=>typeof t!=='string')||!Array.isArray(b.terms)||b.terms.length>128||b.terms.some(t=>typeof t!=='string'||!t||t.length>50))throw Error('書本索引不完整')
 return b
}
async function add38(save,b){
 await validateLocalSave(save);checkBook(save,b)
 if(save.pending||save.mediaId)throw Error('請先完成回合，書架不支援附件')
 const id=crypto.randomUUID(),w=JSON.parse(save.native.payload.appSettings[WORLDLINE_SETTING_KEY]).records[save.native.key].world
 await shelf('readwrite',s=>{
  s.add({id,title:w.title,role:w.protagonist,cut:b.lines.length,at:Date.now()},'nl38.title.'+id)
  s.add(b,'nl38.book.'+id)
  s.add({save,known:{usd:0,diem:0}},'nl38.game.'+id)
 })
 return id
}
export async function new38(book,info,title,player,cast,scene,other,generation,style=""){
 if(cast.length>8)throw Error('最多八位 NPC')
 const d=prepare(book,info,title,player,cast,scene,other)
 if(!info.recent.length)throw Error('請揀有正文的位置')
 const s=await seed(d)
 if(generation)s.generation=structuredClone(generation)
 const lines=Array.from({length:info.cut},(_,i)=>book.titles.has(i)?'':book.line(i))
 const terms=[...new Set([...d.names,player,scene,other,...(book.terms||[]),'秘密','答應','決定','承諾','打算','拒絕','發現','靈力','師父','真相','突破','失蹤','懷疑','離開'])].filter(t=>t&&t.length<=50).slice(0,128)
 return add38(apply40(s,style),{version:38,key:s.native.key,lines,terms})
}
export async function import38(archive,book=null){
 const r=await restoreLocalPortableZip(archive)
 if(r.media.length)throw Error('書架不支援附件')
 const {novel38,...save}=r.save
 if(novel38)return add38(save,novel38)
 if(!book?.people)throw Error('舊版小說 ZIP 要先選取配對的 NovelLab HTML，再選 ZIP。')
 const w=JSON.parse(save.native.payload.appSettings[WORLDLINE_SETTING_KEY]).records[save.native.key].world
 const cut=Number(w.premise.match(/從原著第 (\d+) 句後分岔/)?.[1])
 if(!Number.isSafeInteger(cut)||cut<1||cut>book.ends.length)throw Error('舊版入場位置不明，無法安全配對')
 const a=analyse(book,cut)
 const shared=a.recent.filter(s=>!/(獨自|私下|暗中|秘密|密信|偷偷|不為人知|无人知|無人知|心想|心裏|心中暗|瞞著|背著|悄悄)/.test(s)||s.startsWith(w.protagonist))
 const start=(compact(shared,1050)||'從選定的位置開始。')+'\n\n〔由此分岔 · '+w.protagonist+'〕'
 if(save.native.history[1]?.content?.text!==start)throw Error('開場內容與所選書本不一致，未匯入')
 const lines=Array.from({length:cut},(_,i)=>book.line(i))
 return add38(save,{version:38,key:save.native.key,lines,terms:book.terms.filter(n=>n&&n.length<=50&&a.prefix.includes(n)).slice(0,128)})
}
let current,postings
export async function bind38(s){
 if(!slot38)return
 if(!valid(slot38))throw Error('無效書架編號')
 current=checkBook(s,await shelf('readonly',(store,set)=>{const q=store.get('nl38.book.'+slot38);q.onsuccess=()=>set(q.result)}))
 postings=Object.create(null)
 for(const t of current.terms)postings[t]=[]
 const pattern=new RegExp(current.terms.map(t=>t.replace(/[.*+?^$\\{}()|[\]]/g,'\\$&')).join('|'),'gu')
 current.lines.forEach((l,i)=>{for(const t of new Set(l.match(pattern)))postings[t].push(i)})
}
export function withBook38(s){
 return slot38?{...s,novel38:checkBook(s,current)}:s
}
export function context38(s,action){
 if(!slot38)return ''
 checkBook(s,current)
 const lines=current.lines,cut=lines.length,index=Object.assign(Object.create(null),postings)
 // Unknown objects and character names can also retrieve literal phrases.
 for(const m of action.slice(0,80).matchAll(/[\u4e00-\u9fff]{2,}/gu)){
  const word=m[0]
  for(let n=Math.min(word.length,5);n>=2&&Object.keys(index).length<current.terms.length+8;n--){
   for(let j=0;j<=word.length-n&&Object.keys(index).length<current.terms.length+8;j++){
    const k=word.slice(j,j+n)
    if(!index[k]&&!/[我你他的這那是了嗎]/.test(k))index[k]=[]
   }
  }
 }
 const extra=Object.keys(index).filter(t=>!postings[t])
 if(extra.length)lines.forEach((l,i)=>{for(const t of extra)if(l.includes(t))index[t].push(i)})
 const m=recall36(lines,index,cut,s.native.history,action)
 return '【分岔前原文，只供旁白核對，非全員知識】\n'+JSON.stringify(m.evidence)+'\n【已接受回合節錄，近期發展優先】\n'+JSON.stringify(m.branch)
}
export function protect38(s,req){
 if(!slot38)return req
 const action=s.pending?.player||''
 const hidden=secrets37(s.native.history,action)
 const story=!!action&&req.messages.at(-1)?.content===action&&req.messages[0]?.content?.includes('【分岔前原文')
 return shield37(req,hidden,story)
}
export function checkReply38(s,raw){
 if(slot38&&secrets37(s.native.history,s.pending?.player||'').some(v=>raw.includes(v)))throw Error('回覆含未公開字句。模型可能已收費，請放棄未完成回合。')
}

function fromLab(text){
 const marker=/<script>\s*const\s+db\s*=\s*(?=\{)/g,match=marker.exec(text)
 if(!match)throw Error('只接受含原文索引嘅 NovelLab 35–37 HTML')
 const a=match.index+match[0].length
 let b=a,depth=0,quoted=false,escaped=false
 for(;b<text.length;b++){
  const c=text[b]
  if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false}
  else if(c==='"')quoted=true
  else if(c==='{')depth++
  else if(c==='}'&&!--depth){b++;break}
 }
 if(depth||quoted)throw Error('小說索引未完整')
 const x=JSON.parse(text.slice(a,b))
 if(!Array.isArray(x.lines)||!Array.isArray(x.groups?.人物)||!x.lines.every(l=>typeof l==='string'&&!l.includes('\n')))throw Error('無效小說資料')
 const ends=[];let n=-1;for(const l of x.lines)ends.push(n+=l.length+1)
 const chapters=x.chapters
 if(!Array.isArray(chapters)||!chapters.length||chapters.some((c,i)=>typeof c.title!=='string'||!Number.isInteger(c.start)||c.start<0||c.start>=ends.length||(i&&c.start<=chapters[i-1].start)))throw Error('章節索引不完整')
 return {text:x.lines.join('\n'),ends,chapters,line:i=>x.lines[i],titles:new Set(),people:x.groups.人物,terms:Object.keys(x.indices||{})}
}
export function mount38(getSave,canLeave,notice){
 const $=id=>document.getElementById('nl-'+id)
 const wrap=document.createElement('div')
 wrap.innerHTML='<details id="nl-panel"><summary>小說書架　·　從小說開局</summary><p class="muted">舊版 NovelLab 進度請先選配對 HTML，再選 ZIP。每次開局獨立保存，唔會覆蓋原有世界。全文留在本機，生成會傳送前文節錄及對話到已選模型。匯出 ZIP 包括入場前原文及私密紀錄。</p><div id="nl-list"></div><label>開啟小說 TXT、NovelLab 35–37 HTML 或書架 ZIP<input type="file" id="nl-file" accept=".txt,.html,.zip"></label><p id="nl-report" role="status"></p><div id="nl-editor" hidden><label>書名<input id="nl-title" maxlength="60"></label><div id="nl-picks"></div><label>章節（跳至章末）<select id="nl-ch"></select></label><label>在第幾句之後入場<input id="nl-cut" type="number" min="1"></label><p id="nl-preview"></p><label>玩家身份<input id="nl-role" maxlength="50"></label><label>其他人物（3 至 8 位，用頓號分隔）<input id="nl-cast"></label><label>入場地點<input id="nl-scene" maxlength="55"></label><label>另一個活動場景<input id="nl-other" maxlength="55"></label><p class="muted">人物同地點係按前文推算，請核對。引擎會安排個人活動。沿用目前模型設定。</p><div id="nl-style-new"></div><button id="nl-create">建立獨立世界</button></div></details><div id="nl-session" hidden><button class="secondary" id="nl-back">返回原有世界</button><span class="muted">　小說模式 · 用【私密：字句】隱藏原字，或【公開：字句】解除。只遮蓋相同文字。</span></div>'
 document.getElementById('game').prepend(wrap)
 const style=editor40($('style-new'),'nl-style')
 if(slot38){
  $('session').hidden=false
  document.getElementById('import').hidden=true
  $('back').onclick=()=>{if(canLeave())go38()}
 }
 let book,info,seq=0
 const msg=t=>$('report').textContent=t
 $('panel').ontoggle=async()=>{
  if(!$('panel').open)return
  try{const list=await list38();$('list').replaceChildren()
  for(const item of list){
   const b=document.createElement('button');b.className='secondary';b.disabled=item.id===slot38
   b.textContent=item.title+' · '+item.role+' · 第 '+item.cut+' 句 · '+new Date(item.at).toLocaleString('zh-HK')
   b.onclick=()=>{if(canLeave())go38(item.id)}
   $('list').append(b)
  }}catch(e){msg(String(e))}
 }
 function roster(){$('cast').value=info.people.filter(n=>n!==$('role').value.trim()).slice(0,8).join('、')}
 $('role').oninput=roster
 function select(cut){
  cut=Math.max(1,Math.min(book.ends.length,Math.floor(cut)||1))
  info=analyse(book,cut)
  if(book.people){
   const hits=book.people.filter(t=>typeof t==='string'&&t.length<=25&&info.prefix.includes(t))
   info.people=hits.sort((a,b)=>info.prefix.lastIndexOf(b)-info.prefix.lastIndexOf(a))

  }
  $('ch').value=String(book.chapters.findLastIndex(c=>c.start<cut))
  $('cut').value=cut;$('preview').textContent=info.recent.slice(-3).join(' ').slice(-340)
  $('scene').value=info.locations[0]||'';$('other').value=info.locations[1]||'';roster()
 }
 $('ch').onchange=()=>select(book.chapters[+$('ch').value+1]?.start||book.ends.length)
 $('cut').onchange=()=>select(+$('cut').value)
 $('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;e.target.value=''
  const ticket=++seq;if(!/\.zip$/i.test(f.name))book=null;$('editor').hidden=true;msg('讀取中…')
  try{
   if(/\.zip$/i.test(f.name)){
    const archive=await openNativeArchive(f);if(ticket!==seq||!canLeave())return
    const id=await import38(archive,book);go38(id);return
   }
   const raw=await f.arrayBuffer();if(ticket!==seq)return
   let text
   try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{text=new TextDecoder('gb18030',{fatal:true}).decode(raw)}
   const lab=/\.html$/i.test(f.name)
   book=lab?fromLab(text):indexBook(text)
   if(!book.ends.length)throw Error('沒有正文')
   $('title').value=f.name.replace(/\.[^.]*$/,'').slice(0,60)
   $('ch').replaceChildren(...book.chapters.map((c,i)=>new Option((i+1)+' · '+c.title,i)))
   $('cut').max=book.ends.length
   style.reset()
   $('role').value='新來的旅人'
   select(book.chapters[1]?.start||Math.min(book.ends.length,100))
   show39(book,$('picks'),x=>{
    $('role').value=x.role
    select(x.cut)
    // Keep original offsets and archived text intact, omit publisher inserts from the opening.
    info.recent=info.recent.map(line=>line.replace(/[(（]小說《.*(?:微信|抽獎).*$/u,'').trim()).filter(line=>line&&!/^(?:[。·—]+|PS[：:]|【盟主加更)|qdread|微信公眾號|未完待續|求月票/i.test(line))
    $('preview').textContent=info.recent.slice(-3).join(' ').slice(-340)
    if(x.cast){
     info.people=[x.role,...x.cast].filter(n=>info.prefix.includes(n))
     roster()
     $('scene').value=x.scene;$('other').value=x.other
     if(x.addressed)info.heardBy=x.role
    }
    msg('已套用第 '+x.cut+' 句 · 請核對身份、人物同場景，再建立獨立世界。')
    $('preview').scrollIntoView({block:'center'})
   })
   $('editor').hidden=false;msg(book.chapters.length+' 個分段 · '+book.ends.length+' 句')
  }catch(e){msg(String(e))}
 }
 $('create').onclick=async()=>{
  if(!canLeave())return
  $('create').disabled=true
  try{
   const player=$('role').value.trim(),cast=[...new Set($('cast').value.split(/[、，,\s]+/).filter(n=>n&&n!==player))]
   const id=await new38(book,info,$('title').value,player,cast,$('scene').value.trim(),$('other').value.trim(),getSave().generation,style.read())
   go38(id)
  }catch(e){msg(String(e));$('create').disabled=false}
 }
}
