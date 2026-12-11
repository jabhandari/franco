import type { PendingExamRecording } from '../types';

/**
 * Caches a segment at once and queues its upload behind earlier uploads.
 * Caching never waits on the network, so a stalled upload can't leave later
 * segments in memory only; a failed cache or upload doesn't stop later ones.
 * Returns the cache write and the new upload queue tail.
 */
export function queueRecording(tail:Promise<void>,cache:()=>Promise<void>,send:()=>Promise<void>,onError:()=>void):{cached:Promise<void>;tail:Promise<void>}{
  const cached=cache().catch(()=>{/* Memory keeps the segment while the page is open. */});
  return {cached,tail:tail.then(()=>cached).then(send).catch(onError)};
}

/** Unsent segments from the local cache and from memory, once each, in capture order. */
export function unsentRecordings(cached:PendingExamRecording[],memory:Iterable<PendingExamRecording>):PendingExamRecording[]{
  const byId=new Map<string,PendingExamRecording>();
  for(const chunk of [...cached,...memory])byId.set(chunk.id,chunk);
  return [...byId.values()].sort((a,b)=>a.capturedAt-b.capturedAt || a.sequence-b.sequence);
}

function openRecordings():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('franco-exam-recordings',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('chunks',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
export async function cacheExamRecording(chunk:PendingExamRecording):Promise<void>{
  const db=await openRecordings();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('chunks','readwrite');tx.objectStore('chunks').put(chunk);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  });}finally{db.close();}
}
export async function removeExamRecording(id:string):Promise<void>{
  const db=await openRecordings();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('chunks','readwrite');tx.objectStore('chunks').delete(id);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
  });}finally{db.close();}
}
export async function pendingExamRecordings(examId:string):Promise<PendingExamRecording[]>{
  const db=await openRecordings();
  try{return await new Promise<PendingExamRecording[]>((resolve,reject)=>{
    const request:IDBRequest<PendingExamRecording[]>=db.transaction('chunks').objectStore('chunks').getAll();
    request.onsuccess=()=>resolve(request.result.filter(chunk=>chunk.examId===examId));
    request.onerror=()=>reject(request.error);
  });}finally{db.close();}
}
