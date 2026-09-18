import Dexie, { type Table } from 'dexie';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { emptyState, stateSchema, waNumber, type AppState } from './domain';
const db = new Dexie('cepa-control-escolar-preview') as Dexie & {snapshots:Table<{id:number;payload:AppState},number>};
db.version(1).stores({snapshots:'id'});
export const native=isTauri();
export async function loadState():Promise<AppState>{const raw=native?await invoke<string|null>('load_state'):(await db.snapshots.get(1))?.payload;return raw?stateSchema.parse(typeof raw==='string'?JSON.parse(raw):raw):emptyState();}
export async function saveState(s:AppState){stateSchema.parse(s);if(native)await invoke('save_state',{payload:JSON.stringify(s)});else await db.snapshots.put({id:1,payload:s});}
export async function saveFile(bytes:Uint8Array,name:string,mime:string){
 if(native){const {save}=await import('@tauri-apps/plugin-dialog');const {writeFile}=await import('@tauri-apps/plugin-fs');const path=await save({defaultPath:name,filters:[{name:name.split('.').pop()!.toUpperCase(),extensions:[name.split('.').pop()!]}]});if(!path)return false;await writeFile(path,bytes);return true;}
 const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);return true;
}
export function fileData(file:File):Promise<string>{return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve((r.result as string).split(',')[1]);r.onerror=()=>reject(Error('No se pudo leer el archivo.'));r.readAsDataURL(file);});}
export function base64Bytes(data:string){return Uint8Array.from(atob(data),c=>c.charCodeAt(0));}
export function safeName(name:string){return name.replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,90)||'archivo';}
export function waUrl(phone:string,name:string):string|null{const num=waNumber(phone);if(!num)return null;const first=(name||'').trim().split(/\s+/)[0]||'le';return `https://wa.me/${num}?text=${encodeURIComponent(`Hola ${first}, le escribe CEPA Tuxpan (Preparatoria Abierta).`)}`;}
export async function openExternal(url:string){if(native){const {openUrl}=await import('@tauri-apps/plugin-opener');await openUrl(url);return;}window.open(url,'_blank','noopener');}
