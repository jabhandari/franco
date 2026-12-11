import React from 'react';
import type { ExamRecordingChunk } from '../../types';
import { Button } from './Button';
import { Text } from './Text';
import { Box } from './Box';

type Props = {
  disabled:boolean;
  // Called for every segment as soon as it is captured, in capture order. It
  // keeps the segment safe (cache, queue) and must not wait on the network:
  // a stalled upload would otherwise hold later segments in memory only.
  onChunk:(chunk:ExamRecordingChunk)=>Promise<void>;
  onRecording:(active:boolean)=>void;
};
async function encode(blob:Blob):Promise<string>{
  const buffer=await blob.arrayBuffer();
  let binary='';for(const byte of new Uint8Array(buffer))binary+=String.fromCharCode(byte);
  return btoa(binary);
}
/** Capture only: no transcription, synthesis or grading provider is called. */
export function ExamRecorder({disabled,onChunk,onRecording}:Props) {
  const recorder=React.useRef<MediaRecorder|null>(null);
  const stream=React.useRef<MediaStream|null>(null);
  const deliver=React.useRef(onChunk);
  deliver.current=onChunk;
  const mounted=React.useRef(true);
  const [starting,setStarting]=React.useState(false);
  const [active,setActive]=React.useState(false);
  const [message,setMessage]=React.useState('');
  const captured=React.useRef<Promise<void>>(Promise.resolve());
  function stop(){if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());}
  React.useEffect(()=>{if(disabled && recorder.current?.state==='recording')stop();},[disabled]);
  React.useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;if(recorder.current?.state==='recording')recorder.current.stop();stream.current?.getTracks().forEach(track=>track.stop());};},[]);
  async function start(){
    setStarting(true);
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){media.getTracks().forEach(track=>track.stop());return;}
      stream.current=media;
      const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mimeType)throw new Error('Format audio indisponible');
      const capture=new MediaRecorder(media,{mimeType,audioBitsPerSecond:32000});
      recorder.current=capture;
      // One take: its segments decode only together, in sequence order.
      const recordingId=crypto.randomUUID();
      let sequence=0;
      capture.ondataavailable=event=>{
        if(!event.data.size)return;
        const blob=event.data;
        const meta={chunkId:crypto.randomUUID(),recordingId,sequence:sequence++,capturedAt:Date.now(),mimeType:capture.mimeType};
        captured.current=captured.current.then(async()=>{await deliver.current({...meta,audio:await encode(blob)});})
          .catch(()=>setMessage('Enregistrement non sauvegardé. Vérifiez votre connexion.'));
      };
      capture.onstop=()=>{void captured.current.finally(()=>{setActive(false);onRecording(false);});};
      capture.start(5000);setActive(true);onRecording(true);setMessage('Votre voix est enregistrée et sauvegardée par segments.');
    }catch{stream.current?.getTracks().forEach(track=>track.stop());setMessage('Le microphone est indisponible. Autorisez son accès puis réessayez.');}
    finally{setStarting(false);}
  }
  return <Box direction="column" gap="sm"><Button disabled={starting || (disabled && !active)} onClick={active?stop:start}>{active?'Arrêter et enregistrer':'Enregistrer ma réponse orale'}</Button>{message && <Text>{message}</Text>}</Box>;
}
