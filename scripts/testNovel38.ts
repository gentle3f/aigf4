import {build} from 'vite';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,statSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve('AI_STATE/R38_NOVEL_ISOLATED'),checks:string[]=[],requests:string[]=[],provider:any[]=[];
let browser:any,profile:string|undefined,server:any,cdp:any,unlocked=false,failNext=false;
const check=(v:string)=>{checks.push(v);console.log(v);};
const json=JSON.stringify, sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const prose='余清在陶藝坊仔細端詳剛製成的陶哨。哨聲清亮，像海鳥掠過屋簷。林寧把整理好的航海圖鋪開，讓來訪的街坊慢慢欣賞。陳月修好工作間，將新木工尺放在桌上。客棧裡，沈舟按自己的意思休息了一日，未另作安排。';
const player='時間推進24小時。我只休息，不替我登記或付款。';
try{
 for(const k of Object.keys(process.env))if(k.startsWith('VITE_'))delete process.env[k];
 Object.assign(process.env,{VITE_AIGF_WORLD_RUNTIME_CANDIDATE:'1',VITE_AIGF_ATOMIC_TARGET:'pilot'});
 await build({configFile:false,envDir:false,mode:'r50-isolated',logLevel:'silent',build:{outDir:out,emptyOutDir:true,rollupOptions:{input:resolve('worldline-local.html')}}});
 server=createServer(async(req,res)=>{
  const u=new URL(req.url!,'http://127.0.0.1'),path=u.pathname;requests.push(req.method+' '+u.pathname+u.search);
  const send=(value:unknown,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(json(value));};
  const body=async()=>{let b='';for await(const c of req)b+=c;return JSON.parse(b);};
  try{
   if(path==='/api/session')return send({authenticated:unlocked});
   if(path==='/api/unlock'){const r=await body();assert.equal(r.password,'local-fixture-password');unlocked=true;return send({ok:true});}
   if(path==='/api/venice-chat'){
    assert(unlocked);assert.equal(u.search,'');assert.equal(req.method,'POST');const v=await body();provider.push(v);assert.equal(v.stream,false);
    if(failNext){failNext=false;return send({error:'fixture network failure'},503);}
    return send({model:v.model,choices:[{message:{content:'沈青停在原地。對岸的燈影在水面分開，姚寧也朝那邊望去。'},finish_reason:'stop'}],cost:{usd:.001,diem:0}});
   }
   if(path.startsWith('/api/')||path.startsWith('/rest/')||u.search&&!u.searchParams.has('novel'))return send({error:'unexpected route'},404);
   const name=path==='/'?'worldline-local.html':path.slice(1),file=join(out,name);
   if(name.includes('..')||!existsSync(file)||!statSync(file).isFile())return send({},404);
   res.writeHead(200,{'content-type':extname(file)==='.html'?'text/html; charset=utf-8':extname(file)==='.js'?'application/javascript':'text/css','cache-control':'no-store'});res.end(readFileSync(file));
  }catch(e){console.log('R50_HTTP_ERROR',String(e));send({error:String(e)},500);}
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const chrome=[process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean).map(p=>join(p!,'Google/Chrome/Application/chrome.exe')).find(existsSync)||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';assert(existsSync(chrome));
 profile=mkdtempSync(join(tmpdir(),'aigf-r50-browser-'));
 browser=spawn(chrome,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-extensions','--disable-gpu','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1','about:blank'],{stdio:'ignore',windowsHide:true});
 let launchError:unknown;browser.on('error',(e:unknown)=>launchError=e);
 const until=async(fn:()=>Promise<any>,label:string,ms=30000)=>{const end=Date.now()+ms;for(;;){if(launchError)throw launchError;try{const x=await fn();if(x)return x;}catch(e){if(!/navigated|execution context|Cannot find context/i.test(String(e)))throw e;}if(Date.now()>end)throw Error('TIMEOUT:'+label);await sleep(120);}};
 const portFile=join(profile,'DevToolsActivePort'),port=await until(async()=>existsSync(portFile)?readFileSync(portFile,'utf8').split(/\r?\n/)[0]:null,'chrome');
 const page=await until(async()=>{try{return (await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find((x:any)=>x.type==='page');}catch{return null;}},'page');
 cdp=new WebSocket(page.webSocketDebuggerUrl);await new Promise<void>((r,j)=>{cdp.addEventListener('open',r,{once:true});cdp.addEventListener('error',j,{once:true});});
 let seq=0;const pending=new Map<number,any>();
 const call=(method:string,params:any={})=>new Promise<any>((r,j)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);j(Error('CDP_TIMEOUT:'+method));},15000);pending.set(id,{r,j,timer});cdp.send(json({id,method,params}));});
 cdp.addEventListener('message',event=>{const m=JSON.parse(String(event.data));if(m.id){const p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.j(Error(json(m.error))):p.r(m.result);}}else if(m.method==='Page.javascriptDialogOpening'){void call('Page.handleJavaScriptDialog',{accept:true});}});
 await call('Page.enable');await call('Runtime.enable');
 const ev=async(expression:string)=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('BROWSER_JS:'+json(r.exceptionDetails));return r.result.value;};
 await call('Page.navigate',{url:base+'/worldline-local.html'});
 await until(()=>ev('document.querySelector("#auth")?.hidden===false'),'auth');
 await ev('document.querySelector("#password").value="local-fixture-password";document.querySelector("#login").requestSubmit();true');
 await until(()=>ev('document.querySelector("#game")?.hidden===false&&document.querySelector("#state").textContent.includes("T0h")'),'local-init');
 check('R50_BROWSER_GATE_AND_LOCAL_INIT_PASS');

 const fixture="第一章　停航\n薄霧封住了港口。沈青在碼頭收起最後一張船票。林棠走到船艙，獨自把一封密信藏在燈座下。陸遠對沈青說：「今夜最後一班船取消了。」沈青沒有表態。姚寧在鐘樓修好了壞掉的掛鐘。林棠回到碼頭，請沈青明早送她過海。沈青答應明早開船。\n第二章　回潮\n陸遠回到碼頭，把一張濕透的航行令遞給沈青。姚寧走到碼頭，低聲說：「剛才的鐘聲不是我敲的。」沈青望向對岸，水面忽然亮起兩盞燈。\n第三章　未拆的信\n林棠獨自打開密信，才發現落款是失蹤多年的姐姐。";
 const waitPage=async(cond:string,label:string)=>{try{await until(()=>ev(cond),label,12500)}catch(e){console.log(String(await ev("JSON.stringify([location.search,document.querySelector('#status')?.textContent,document.querySelector('#nl-report')?.textContent])")));throw e}}
 const original=await ev('document.querySelector("#story").textContent')
 const file=async (text:string,name:string)=>ev(`(()=>{const f=document.querySelector('#nl-file'),d=new DataTransfer();d.items.add(new File([${json(text)}],${json(name)}));f.files=d.files;f.dispatchEvent(new Event('change'));return true})()`)
 await ev("document.querySelector('#nl-panel').open=true")
 await file(fixture,'港口.txt')
 await waitPage("document.querySelector('#nl-editor')?.hidden===false",'loadTXT')
 await ev(`(()=>{const q=k=>document.querySelector('#nl-'+k);q('cut').value=13;q('cut').dispatchEvent(new Event('change'));q('role').value='沈青';q('role').dispatchEvent(new Event('input'));return true})()`)
 const names=await ev("document.querySelector('#nl-cast').value");assert.equal(names.split('、').length,3);assert(!names.includes('沈青'))
 await ev("const choice40=document.querySelector('#nl-style');choice40.value='adult';choice40.dispatchEvent(new Event('change'));true")
 await ev("document.querySelector('#nl-create').click();true")
 await waitPage("location.search.includes('novel=')&&document.querySelector('#game')?.hidden===false",'novel slot')
 check('TXT_CREATE')
 assert.equal(provider.length,0);assert(!String(await ev("document.querySelector('#story').textContent")).includes('失蹤多年'))
 const clickSend=async()=>ev('document.querySelector("#player").value="我默念「銅雀九」，只站在碼頭看看對岸的燈光。";document.querySelector("#send").click();true')
 await clickSend()
 await waitPage("document.querySelector('#story')?.textContent.includes('燈影在水面分開')",'novel turn')
 assert.equal(provider.length,1);const msg=json(provider[0]);assert(!msg.includes('銅雀九'));assert(!msg.includes('失蹤多年'));assert(msg.includes('分岔前原文'));assert(msg.includes('拒絕、丟棄'))
 assert(msg.includes('露骨')&&msg.includes('彼此自願'))
 check('RETRIEVAL_PRIVACY_AGENCY')
 await ev("document.querySelector('#nl-undo').click();true")
 await waitPage("document.querySelector('#status')?.textContent.includes('已退回')",'undo')
 assert.equal(provider.length,1)
 await ev("(()=>{const m=document.querySelector('#nl-mode'),a=document.querySelector('#nl-mode-note');m.value='custom';m.dispatchEvent(new Event('change'));a.value='保留露骨字眼，節奏如潮汐';a.dispatchEvent(new Event('input'));document.querySelector('#nl-mode-save').click();return true})()")
 await waitPage("document.querySelector('#nl-mode-save').nextElementSibling.textContent==='已儲存'",'save custom')
 await clickSend()
 await waitPage("document.querySelector('#story')?.textContent.includes('燈影在水面分開')",'second')
 await ev("window.marker='old';location.reload();true")
 await waitPage("!window.marker&&document.querySelector('#story')?.textContent.includes('燈影在水面分開')",'reload')
 assert(json(provider[1]).includes('保留露骨字眼，節奏如潮汐')&&!json(provider[1]).includes('彼此自願'))
 assert.equal(await ev("document.querySelector('#nl-mode').value"),'custom')
 check('UNDO_RELOAD')
 await ev("URL.createObjectURL=(b)=>{window.captured=b;return 'blob:mock'};HTMLAnchorElement.prototype.click=()=>{};document.querySelector('#export').click();true")
 await waitPage('!!window.captured','export')
 const payload=await ev("new Promise(ok=>{let r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.readAsDataURL(window.captured)})")
 const opened=await ev('location.search')
 await ev(`(()=>{const f=document.querySelector('#nl-file'),d=new DataTransfer();d.items.add(new File([Uint8Array.from(atob(${json(payload)}),c=>c.charCodeAt(0))],'restore.zip'));f.files=d.files;f.dispatchEvent(new Event('change'));return true})()`)
 await waitPage('location.search!=='+json(opened)+'&&document.querySelector("#story")?.textContent.includes("燈影在水面分開")','novel restore')
 assert.equal(provider.length,2)
 assert.equal(await ev("document.querySelector('#nl-mode-note').value"),'保留露骨字眼，節奏如潮汐')
 await ev("(()=>{const m=document.querySelector('#nl-mode');m.value='original';m.dispatchEvent(new Event('change'));document.querySelector('#nl-mode-save').click();return true})()")
 await waitPage("document.querySelector('#nl-mode-save').nextElementSibling.textContent==='已儲存'",'clear style')
 check('STYLE40_CREATE_EDIT_RELOAD_ZIP_CLEAR')
 check('ZIP_SEPARATE_SLOT')
 const mockbook={chapters:[{title:'第一章',start:0},{title:'第二章',start:4}],lines:['沈青走到碼頭。','姚寧回到鐘樓。','林棠走到船艙。','陸遠問沈青。','這是後文。'],indices:{沈青:[],林棠:[]},groups:{人物:['沈青','姚寧','林棠','陸遠']}}
 await file('<script>window.executed=1</script><script>const db='+json(mockbook)+';\\n</script>','NovelLab37.html')
 await waitPage("document.querySelector('#nl-editor')?.hidden===false",'indexed html')
 assert(!await ev("window.executed||document.querySelector('#nl-preview').textContent.includes('這是後文')"))
 assert.equal(await ev("document.querySelector('#nl-cut').value"),'4')
 check('HTML_DATA_ONLY')
 await file(Array.from({length:14},(_,i)=>'第'+(i+1)+'章\n沈青走到碼頭。姚寧回到鐘樓。林棠走到船艙。陸遠問：「你願意加入嗎？」後文'+i+'。').join('\n'),'choices.txt')
 await waitPage("document.querySelectorAll('#nl-picks button').length>=10",'entry suggestions')
 await ev("document.querySelector('#nl-picks button').click();true")
 assert.equal(await ev("document.querySelector('#nl-cut').value"),'5')
 assert.equal(await ev("document.querySelector('#nl-role').value"),'在場的旅人')
 assert(!await ev("document.querySelector('#nl-preview').textContent.includes('後文')"))
 assert.equal(provider.length,2)
 check('ENTRY39_LOCAL_CUT')
 await ev("document.querySelector('#nl-back').click();true")
 await waitPage("!location.search&&document.querySelector('#game')?.hidden===false",'return')
 assert.equal(await ev("document.querySelector('#story').textContent"),original)
 check('ORIGINAL_INTACT')
 console.log('NOVEL38_PASS')
}catch(e){console.log('R50_BROWSER_ERROR',e instanceof Error?e.stack:String(e));process.exitCode=1;}finally{
 try{cdp?.close();}catch{}try{browser?.kill();}catch{}if(server)await new Promise(r=>{server.close(r);server.closeAllConnections?.();});if(profile)try{rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200});}catch{}
}
