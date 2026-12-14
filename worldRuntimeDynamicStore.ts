/** Independent R25 save, including one in-flight provider call journal. */
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {newDynamicGame,markUncertain,type Game25} from './worldRuntimeDynamicLab.js';
export function openDynamicStore(file:string){
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const lockPath=file+'.lock',lock=fs.openSync(lockPath,'wx');
 let closed=false;
 const close=()=>{if(closed)return;closed=true;fs.closeSync(lock);fs.unlinkSync(lockPath);};
 try{
  const save=(g:Game25)=>{
   if(closed)throw Error('STORE_CLOSED');
   const tmp=file+'.'+randomUUID()+'.tmp',fd=fs.openSync(tmp,'wx');
   try{fs.writeFileSync(fd,JSON.stringify(g),'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   try{fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
  };
  let game:Game25;
  if(fs.existsSync(file)){
   game=JSON.parse(fs.readFileSync(file,'utf8'));
   if(game.schema!==25||!Array.isArray(game.turns)||typeof game.fixed!=='string'||![game.spentUSD,game.spentDiem,game.unknownCharges,game.requests].every(n=>Number.isFinite(n)&&n>=0)||(!game.current&&game.turns.length!==0)||(game.current&&(!game.current.world.worldId.startsWith('r25-')||game.current.world.revision!==game.turns.length)))throw Error('INVALID_R25_SAVE');
   if(game.pending&&['creating','interpreting','reflecting','expanding','memorizing','narrating'].includes(game.pending.status)){
    game=markUncertain(game,'上次模型請求未有確定結果；可能已收費，不會自動重試。');save(game);
   }
  }else{game=newDynamicGame();save(game);}
  return {get:()=>game,put:(g:Game25)=>{save(g);game=g;},close};
 }catch(e){close();throw e;}
}
