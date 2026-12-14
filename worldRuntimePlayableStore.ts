/** R24 local single-process save store. No production storage access. */
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {newGame,uncertain,type Game} from './worldRuntimePlayableLab.js';
export function openGameStore(file:string){
 const lockPath=file+'.lock';
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const lock=fs.openSync(lockPath,'wx');
 let closed=false;
 const close=()=>{if(closed)return;closed=true;fs.closeSync(lock);fs.unlinkSync(lockPath);};
 try{
  const save=(g:Game)=>{
   if(closed)throw Error('STORE_CLOSED');
   const tmp=file+'.'+randomUUID()+'.tmp';
   const fd=fs.openSync(tmp,'wx');
   try{fs.writeFileSync(fd,JSON.stringify(g),'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   try{fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch{}throw e;}
  };
  let game:Game;
  if(fs.existsSync(file)){
   game=JSON.parse(fs.readFileSync(file,'utf8')) as Game;
   if(game.schema!==1||game.world?.worldId!=='r23-harbor'||!Array.isArray(game.turns)||game.world.revision!==game.turns.length||typeof game.fixed!=='string'||![game.spentUSD,game.spentDiem,game.unknownCharges,game.requests].every(n=>Number.isFinite(n)&&n>=0))throw Error('INVALID_LOCAL_SAVE');
   if(game.pending?.status==='generating'){
    game=uncertain(game,game.pending.input.id,'上次生成在程式停止時未有確定結果；可能已收費。唔會自動重試。');save(game);
   }
  }else{game=newGame();save(game);}
  return {get:()=>game,put:(next:Game)=>{save(next);game=next;},close};
 }catch(e){close();throw e;}
}
