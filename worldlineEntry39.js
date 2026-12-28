// Editorial bookmarks are suggestions only. Match local sentence and verify cast against prefix.
const guide=[
[2893555718,'轉折','師徒之間的選擇','王崎','馮落衣 彌 陳由嘉','萬仙幻境','神京','馮落衣向王崎提出秘密任務，彌亦在場。可以先追問目的、談條件，或者拒絕。','高','高','高'],
[3874982170,'危機','有證據，沒有疑犯','刑律司新到的協查員','辰風 真闡子 王崎 陳由嘉','神京刑律司','實證部','辰風一方掌握法力特徵，卻無人可供比對。你可以由舊案入手，毋須預設同主角相識。','中','高','高'],
[2822361363,'初入仙門','試煉前的請求','王崎','薄筱雅 毛梓淼 蘇君宇','辛嶽仙院外','辛嶽仙院','薄筱雅與王崎將在武試交手。她先開口請你讓賽，你會點答？','低','高','高'],
[3502430580,'奇遇','深夜離營','王崎','蘇君宇 真闡子 項琪','湖邊','營地','蘇君宇沒有追問，王崎趁夜離開篝火。可以獨自驗證想法，亦可以找人商量。','低','高','中'],
[1775322598,'危機','迎面一擊','王崎','楊俊 蘇君宇 真闡子','交手處','仙院','楊俊已經衝過來，先決定迎擊定拉開距離。適合想即刻動手嘅玩家。','高','低','高'],
[1709361009,'新人物','靈舟上的初遇','同船旅人','王崎 真闡子 蘇君宇','靈舟甲板','船艙','王崎練習飛騰時飄向船尾。你可以出聲提醒，亦可以先旁觀。','低','高','中'],
[4279225891,'轉折','空中交鋒','武詩琴','王崎 蘇君宇 辰風','交手上空','地面','武詩琴與王崎剛擦身而過。由對手視角決定下一招。','高','中','高'],
[2910998969,'新人物','師父點名','艾輕蘭','詹臥神 辰風 王崎','師徒談話處','實證部','詹臥神向弟子交代事情，艾輕蘭正在確認人選。可以先問清楚自己要負責甚麼。','中','高','高'],
[4272200076,'勢力','守住退路','龍族要塞守衛','月落雲圖 王崎 陳由嘉','龍吼天地','要塞內海','恆星要塞關係到龍族存續。由基層守衛角度觀察大軍集結。','高','中','高'],
[4044856482,'轉折','爭取一次驗證','王崎','薄耳 陳由嘉 辰風','討論現場','實證部','薄耳願意聽，王崎仍堅持模型有意義。你會提出甚麼驗證方法？','高','高','中'],
[3102920007,'奇遇','仙路前的會合','王崎','史龍玄宇 陳由嘉 馮落衣','仙路大門','神州','王崎告別陳由嘉，史龍玄宇已在等候。出發之前還有甚麼要問？','高','中','高']
]
const signals=[
['初入仙門',/拜[师師]|入[门門學学]|招收弟子|試煉|试炼/,'新來的學徒','先問清楚門檻，再決定是否加入。'],
['危機',/救命|遇襲|遇袭|[敌敵]襲|追兵|包圍|包围|[衝冲]了過來|警報|警报/,'現場目擊者','先判斷邊個需要援手，亦可以撤離。'],
['奇遇',/秘境|藏寶|藏宝|遺跡|遗迹|密道|奇遇|異象|异象/,'旅人','可以先查探異常，亦可以搵人同行。'],
['新人物',/初次見面|初次见面|自我介紹|自我介绍|在下姓|敢問閣下|敢问阁下/,'過路人','有人初次接觸，適合自然地介紹自己。'],
['勢力',/結盟|结盟|招募|入盟|投靠|加入我們|加入我们/,'外來訪客','先了解各方條件，毋須立即表態。'],
['轉折',/願意|愿意|要不要|如何選|如何选|打算怎|怎麼辦|怎么办|答不答應|答不答应/,'在場的旅人','有人提出選擇，可以追問理由或另提方案。']
]
export function picks39(b){
 const n=b.ends.length, found=new Map(),bins=new Map()
 const special=b.text.includes('王崎')&&b.text.includes('馮落衣')&&b.text.includes('薄筱雅')
 let ch=0
 for(let i=0;i<n;i++){
  while(ch+1<b.chapters.length&&b.chapters[ch+1].start<=i)ch++
  if(i<3||b.titles.has(i))continue
  const s=b.line(i)
  if(s.length<4||s.length>260||/求月票|未完待續|公眾號|公众号|訂閱|订阅|求推薦|作者的話|^PS/i.test(s))continue
  const cut=i+1
  if(special){
   let h=0
   for(const c of s.replace(/[\s\p{P}]/gu,'').slice(-24))h=(Math.imul(31,h)+c.charCodeAt(0))>>>0
   const g=guide.find(a=>a[0]===h)
   if(g&&(!found.has(h)||h===1709361009&&b.chapters[ch].title.includes("手裡有糧"))){
    const [,type,label,role,names,scene,other,why,diff,freedom,story]=g
    const cast=names.split(' '),prefix=b.text.slice(0,b.ends[i])
    if(cast.every(x=>prefix.includes(x))&&(!['王崎','武詩琴','艾輕蘭'].includes(role)||prefix.includes(role)))found.set(h,{addressed:h===2893555718,cut,ch,type,label,role,cast,scene,other,why,diff,freedom,story})
   }
  }
  const hit=signals.find(a=>a[1].test(s))
  if(!hit)continue
  const [type,,role,why]=hit,question=/[?？]/.test(s),score=+question*3+Number(/[「“]/.test(s))+Number(s.length<90)+Number(i>b.chapters[ch].start+3)
  const bin=Math.floor(i*16/n),prev=bins.get(bin)
  if(!prev||prev.score<score)bins.set(bin,{cut,ch,type,label:type,role,why,score,diff:type==='危機'?'高':'中',freedom:type==='危機'?'中':'高',story:question?'高':'中'})
 }
 const out=guide.map(a=>found.get(a[0])).filter(Boolean)
 if(out.length>=10)return out
 const seen=new Set(out.map(x=>x.ch))
 for(const p of [...bins.values()].sort((a,b)=>b.score-a.score)){
  if(out.length>=16||seen.has(p.ch)&&b.chapters.length>=10||out.some(x=>Math.abs(x.cut-p.cut)<Math.min(100,n/24)))continue
  seen.add(p.ch);out.push(p)
 }
 return out
}
export function show39(b,root,apply){
 root.replaceChildren()
 const items=picks39(b)
 if(!items.length){root.textContent='未搵到明確轉折，可以直接揀章節。';return}
 const el=(p,t,v)=>{const a=document.createElement(t);a.textContent=v;p.append(a);return a}
 const panel=el(root,'details','')
 el(panel,'summary','揀個入場位 · '+items.length+' 個建議')
 el(panel,'p','本機分析 · 展開會見到當時情節。評級只供參考，唔會改動遊戲設定。').className='muted'
 const menu=el(panel,'select','');menu.setAttribute('aria-label','入場類別')
 for(const name of new Set(['全部',...items.map(x=>x.type)]))menu.add(new Option(name,name))
 const list=el(panel,'div','')
 list.style.cssText='max-height:23rem;overflow:auto;margin:10px 0'
 menu.onchange=()=>{
  list.replaceChildren()
  for(const x of items){
   if(menu.value!=='全部'&&menu.value!==x.type)continue
   const d=el(list,'details','')
   d.style.cssText='padding:10px 6px;border-bottom:1px solid #8885'
   el(d,'summary',Math.round(x.cut*100/b.ends.length)+'% · '+x.label+' · 第 '+x.cut+' 句')
   el(d,'p',b.chapters[x.ch].title+' ｜ '+x.role)
   el(d,'p',x.why)
   el(d,'blockquote',b.line(x.cut-1).slice(-180))
   el(d,'p','難度 '+x.diff+'　自由度 '+x.freedom+'　劇情潛力 '+x.story).className='muted'
   const btn=el(d,'button','套用入場點');btn.type='button'
   btn.onclick=()=>{apply(x);panel.open=false}
   const next=el(d,'details','');el(next,'summary','劇透 · 睇原著下文')
   next.ontoggle=()=>{if(next.open&&next.children.length===1)el(next,'p',Array.from({length:Math.min(6,b.ends.length-x.cut)},(_,i)=>b.line(x.cut+i)).join(' ').slice(0,250))}
  }
 }
 menu.onchange()
}
