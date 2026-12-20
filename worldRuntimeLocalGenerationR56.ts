import {VENICE_CHAT_MODEL} from './venice.js';
import {CHAT_MODEL_SETTINGS_STORAGE_KEY} from './chatModelSettings.js';
export const LOCAL_DEFAULT_MODEL='glm-5-3-flash-uncensored';
export const defaultLocalGeneration=()=>({model:LOCAL_DEFAULT_MODEL,maxTokens:3200,temperature:.82});
export type LocalGenerationSettings={model:string;maxTokens:number;temperature:number};
export const validModel=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_./:-]{0,179}$/.test(v);
export const readPrimary=(raw:unknown):string|undefined=>{try{const x=typeof raw==='string'?JSON.parse(raw):raw;return validModel(x?.primary)?x.primary:undefined;}catch{return undefined;}};
export const getSitePrimary=()=>{try{return readPrimary(localStorage.getItem(CHAT_MODEL_SETTINGS_STORAGE_KEY));}catch{return undefined;}};
export function resolveLocalGeneration(settings?:LocalGenerationSettings,sitePrimary?:string,archivePrimary?:string){
 const v=settings??defaultLocalGeneration();
 if(typeof v.model!=='string'||(v.model!==''&&!validModel(v.model))||!Number.isInteger(v.maxTokens)||v.maxTokens<512||v.maxTokens>8192||!Number.isFinite(v.temperature)||v.temperature<0||v.temperature>1.5)throw Error('LOCAL_GENERATION_SETTINGS_INVALID');
 return {model:v.model||(validModel(sitePrimary)?sitePrimary:validModel(archivePrimary)?archivePrimary:VENICE_CHAT_MODEL),maxTokens:v.maxTokens,temperature:v.temperature};
}
