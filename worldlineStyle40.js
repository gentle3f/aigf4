const KEY='novel.style.40'
const presets={
 original:['原著',''],
 adult:['成人向 · NSFW','描寫成年角色之間的吸引、慾望、曖昧與親密關係。按情境及玩家選擇決定描寫尺度，可以直接、露骨。親密互動只限明確成年並彼此自願的角色，尊重各自意願及改變心意的自由。保留人物性格、動機和既有關係，讓感情自然發展，不強行配對。'],
 dark:['黑暗向','透過人物的選擇與代價呈現權力、背叛及道德困境，保留人物原有動機，避免刻意製造悲劇。'],
 custom:['自訂','']
}
export const raw40=s=>s.native.payload.appSettings[KEY]||''
function parse(raw){
 try{
  const x=JSON.parse(raw)
  if(['adult','dark','custom'].includes(x.mode)&&typeof x.note==='string'&&x.note.trim()&&x.note.length<=3000)return x
 }catch{}
 return {mode:'original',note:''}
}
export function prompt40(s){
 const x=parse(raw40(s))
 return x.note?'【旁白風格 · 只供寫作，不代表劇情事實或人物知識】\n'+x.note:''
}
export function apply40(s,raw){
 const appSettings={...s.native.payload.appSettings}
 if(raw)appSettings[KEY]=raw
 else delete appSettings[KEY]
 return {...s,native:{...s.native,payload:{...s.native.payload,appSettings}}}
}
export function editor40(host,id,initial='',persist){
 const box=document.createElement('details')
 box.style.margin='12px 0'
 box.innerHTML='<summary></summary><label>故事風格<select></select></label><label>敘事指令<textarea rows="5" maxlength="3000" placeholder="寫低想要嘅語氣、節奏同描寫尺度"></textarea></label><p class="muted"></p><button type="button">儲存風格</button> <span role="status"></span>'
 host.append(box)
 const q=t=>box.querySelector(t),mode=q('select'),note=q('textarea'),button=q('button'),status=q('span')
 for(const [key,[label]] of Object.entries(presets))mode.add(new Option(label,key))
 mode.id=id;note.id=id+'-note';button.id=id+'-save';button.hidden=!persist
 let base,values,locked=false,saving=false
 const raw=()=>mode.value==='original'?'':JSON.stringify({mode:mode.value,note:note.value})
 const dirty=()=>raw()!==base
 function draw(){
  const current=persist?parse(base).mode:mode.value
  q('summary').textContent='故事風格 · '+presets[current][0]+(persist&&dirty()?'（未儲存）':'')
  note.parentElement.hidden=mode.value==='original'
  q('p').textContent=(mode.value==='original'?'沿用原有旁白設定，不加風格指令。':'指令會隨故事生成送到所選模型。')+(persist?'儲存後由下一回合生效。':'只套用到新世界。')
  mode.disabled=note.disabled=locked||saving
  button.disabled=locked||saving||!dirty()
 }
 function reset(value=''){
  const x=parse(value)
  values=Object.fromEntries(Object.entries(presets).map(([k,v])=>[k,v[1]]))
  mode.value=x.mode;note.value=values[x.mode]=x.note;base=raw();status.textContent='';draw()
 }
 function read(){
  if(mode.value!=='original'&&!note.value.trim())throw Error('請填寫敘事指令，或選擇原著。')
  return raw()
 }
 mode.onchange=()=>{note.value=values[mode.value];status.textContent='';draw()}
 note.oninput=()=>{values[mode.value]=note.value;status.textContent='';draw()}
 button.onclick=async()=>{
  if(saving||locked||!persist)return
  try{
   const value=read();saving=true;draw()
   await persist(value);base=value;status.textContent='已儲存'
  }catch(e){status.textContent=String(e)}finally{saving=false;draw()}
 }
 reset(initial)
 return {reset,read,dirty,update(value,busy){locked=busy;if(!saving&&!dirty()&&value!==base)reset(value);else draw()}}
}
