import React from 'react';
import { cacheExamRecording, pendingExamRecordings, queueRecording, removeExamRecording, unsentRecordings } from '../api/exam-recordings';
import { apiGet, apiPost } from '../api/client.js';
import type { CefrLevel, ExamSession, ExamVariant, PendingExamRecording } from '../types';
import { AppMain, Box, Button, ChipGroup, Text, Panel, PageHeader, Textarea, OptionList, AudioPlayer, ErrorMessage, ExamRecorder } from '../components/ui/index.js';
import { readMockLevel } from '../presenters/exam-hub.presenter';

const LEVELS: CefrLevel[] = ['A1','A2','B1','B2','C1','C2'];
const VARIANTS: {id:ExamVariant;label:string}[] = [{id:'france',label:'France'},{id:'quebec',label:'Québec'},{id:'mixed',label:'Mixte'}];
export function MockExam({token,onExit}:{token:string;onExit:()=>void}) {
  // Opens on the level the hub advertised (?level=), so "Start full mock" creates that mock.
  const [level,setLevel] = React.useState<CefrLevel>(() => readMockLevel(window.location.search));
  const [variant,setVariant] = React.useState<ExamVariant>('france');
  const [exam,setExam] = React.useState<ExamSession|null>(null);
  const [recording,setRecording] = React.useState(0);
  const [busy,setBusy] = React.useState(true);
  const [error,setError] = React.useState('');
  const [offline,setOffline] = React.useState(false);
  const [now,setNow] = React.useState(0);
  const anchor = React.useRef({server:0,local:0});
  const [drafts,setDrafts] = React.useState<Record<string,string>>({});
  const failures=React.useRef(new Set<string>());
  const timers=React.useRef<Record<string,ReturnType<typeof setTimeout>>>({});
  const writes = React.useRef<Promise<void>>(Promise.resolve());
  const currentSection=React.useRef<string|null>(null);
  // Oral segments the server doesn't have yet. Memory covers a browser
  // without IndexedDB; the cache covers a reload. Uploads run in order.
  const unsentMemory=React.useRef(new Map<string,PendingExamRecording>());
  const uploads=React.useRef<Promise<void>>(Promise.resolve());
  const apply = React.useCallback((value:ExamSession|null) => {
    if(value && value.serverNow<anchor.current.server)return;
    const key=value?`${value.id}:${value.sectionIndex}`:null;
    if(currentSection.current!==key){
      for(const timer of Object.keys(timers.current))clearTimeout(timers.current[timer]);
      failures.current.clear();setDrafts({});currentSection.current=key;
    }
    setExam(value);
    if(value){anchor.current={server:value.serverNow,local:performance.now()};setNow(value.serverNow);}
  },[]);
  React.useEffect(()=>{
    let cancelled=false;
    apiGet<ExamSession|null>('/api/exam/sessions/latest',token).then(value=>{if(!cancelled)apply(value);}).catch(()=>{if(!cancelled)setError('Impossible de retrouver votre session. Réessayez en rechargeant la page.');}).finally(()=>{if(!cancelled)setBusy(false);});
    return ()=>{cancelled=true;};
  },[token,apply]);
  React.useEffect(()=>{
    if(!exam || exam.status==='completed')return;
    const id=exam.id;
    try{const stored=sessionStorage.getItem(`franco-exam-drafts:${id}:${exam.sectionIndex}`);if(stored){const parsed=JSON.parse(stored);if(parsed && typeof parsed==='object' && !Array.isArray(parsed)){const restored:Record<string,string>={};for(const key of Object.keys(parsed)){if(typeof parsed[key]==='string')restored[key]=parsed[key];}setDrafts(restored);}}}catch{/* Draft persistence is best-effort; server saves remain authoritative. */}
    let cancelled=false;
    const refresh=()=>apiGet<ExamSession>(`/api/exam/sessions/${id}`,token).then(value=>{if(!cancelled){setOffline(false);apply(value);}}).catch(()=>{if(!cancelled)setOffline(true);});
    const poll=setInterval(refresh,3000);
    const tick=setInterval(()=>setNow(anchor.current.server+performance.now()-anchor.current.local),250);
    window.addEventListener('online',refresh);
    return ()=>{cancelled=true;clearInterval(poll);clearInterval(tick);window.removeEventListener('online',refresh);};
  },[exam?.id,exam?.sectionIndex,exam?.status,token,apply]);
  async function create() {
    setBusy(true);setError('');
    try{apply(await apiPost<ExamSession>('/api/exam/sessions',{level,variant},token));}
    catch{setError('Le sujet complet en français est indisponible. Veuillez réessayer ultérieurement.');}
    finally{setBusy(false);}
  }
  async function action(name:'start'|'finish'|'next-task') {
    if(!exam)return;
    setBusy(true);setError('');
    try{
      if(name==='finish')for(const taskId of Object.keys(drafts)){clearTimeout(timers.current[taskId]);save(taskId,drafts[taskId]);}
      await writes.current;
      await uploads.current;
      if(name!=='start' && exam.sections[exam.sectionIndex].key==='PO' && (await unsent(exam.id)).length)throw new Error('Enregistrements non sauvegardés');
      if(failures.current.size)throw new Error('Réponses non enregistrées');
      apply(await apiPost<ExamSession>(`/api/exam/sessions/${exam.id}/${name}`,{},token));setDrafts({});try{sessionStorage.removeItem(`franco-exam-drafts:${exam.id}:${exam.sectionIndex}`);}catch{/* Server response was saved. */}}
    catch{setError('Action impossible. Vérifiez votre connexion puis réessayez.');}
    finally{setBusy(false);}
  }
  function save(taskId:string,answer:string) {
    if(!exam)return;
    const id=exam.id;
    // A save settling after its section ended (the deadline moved the exam
    // on) must not mark the new section's answers as failed.
    const sectionKey=currentSection.current;
    setDrafts(previous=>({...previous,[taskId]:answer}));
    writes.current=writes.current.then(async()=>{
      try{await apiPost<ExamSession>(`/api/exam/sessions/${id}/answer`,{taskId,answer},token);if(currentSection.current!==sectionKey)return;failures.current.delete(taskId);if(!failures.current.size)setError('');}
      catch{if(currentSection.current!==sectionKey)return;failures.current.add(taskId);setError('Réponse non enregistrée. Vérifiez votre connexion et utilisez « Enregistrer » avant la fin de l’épreuve.');}
    });
  }
  function edit(taskId:string,answer:string){
    setDrafts(previous=>({...previous,[taskId]:answer}));
    clearTimeout(timers.current[taskId]);
    timers.current[taskId]=setTimeout(()=>save(taskId,answer),750);
  }
  React.useEffect(()=>{if(exam){try{sessionStorage.setItem(`franco-exam-drafts:${exam.id}:${exam.sectionIndex}`,JSON.stringify(drafts));}catch{/* Server autosave remains available. */}}},[drafts,exam?.id,exam?.sectionIndex]);
  React.useEffect(()=>()=>{for(const key of Object.keys(timers.current))clearTimeout(timers.current[key]);},[]);
  async function unsent(examId:string):Promise<PendingExamRecording[]>{
    // An unavailable cache holds nothing; memory still has this page's segments.
    const cached=await pendingExamRecordings(examId).catch(()=>[]);
    return unsentRecordings(cached,[...unsentMemory.current.values()].filter(chunk=>chunk.examId===examId));
  }
  async function sendRecording(chunk:PendingExamRecording){
    const {taskId,audio,mimeType,chunkId,recordingId,sequence,capturedAt}=chunk;
    await apiPost<ExamSession>(`/api/exam/sessions/${chunk.examId}/recording`,{taskId,audio,mimeType,chunkId,recordingId,sequence,capturedAt},token);
    unsentMemory.current.delete(chunk.id);
    await removeExamRecording(chunk.id).catch(()=>{/* Sent; a retry re-posts and the server de-duplicates by chunk_id. */});
  }
  async function retryRecordings(){
    if(!exam)return;
    setBusy(true);
    try{
      await uploads.current;
      for(const chunk of await unsent(exam.id))await sendRecording(chunk);
      setError('');
    }catch{setError('Enregistrement non sauvegardé. Réessayez avant la fin de l’épreuve.');}
    finally{setBusy(false);}
  }
  const section=exam?.sections[exam.sectionIndex];
  const remaining=exam?.deadline ? Math.max(0,Math.ceil((exam.deadline-now)/1000)) : 0;
  const clock=`${Math.floor(remaining/60).toString().padStart(2,'0')}:${(remaining%60).toString().padStart(2,'0')}`;
  return <AppMain><Box direction="column" gap="lg">
    <PageHeader title="Examen blanc" lede="Entraînement uniquement : aucun résultat officiel DELF ou DALF." />
    {error && <ErrorMessage message={error}/>}
    {offline && <ErrorMessage message="Connexion interrompue. Le chronomètre continue. Vos réponses non enregistrées restent affichées."/>}
    {!exam && <Panel><Box direction="column" gap="md">
      <Text as="h2">Préparer votre examen</Text>
      <ChipGroup label="Niveau" showLabel options={LEVELS.map(id=>({value:id,label:id}))} value={level} onChange={setLevel}/>
      <ChipGroup label="Accent et contexte" showLabel options={VARIANTS.map(item=>({value:item.id,label:item.label}))} value={variant} onChange={setVariant}/>
      <Text>La variante choisit l’accent et le contexte, sans modifier l’identité de l’examen.</Text>
      <Text>Aucune pause pendant une épreuve. Le chronomètre continue en cas de déconnexion. Les pauses sont possibles entre les épreuves.</Text>
      <Button disabled={busy} onClick={create}>Créer ma session</Button>
    </Box></Panel>}
    {exam && <>
      <Text>{exam.identity} · {exam.level} · {VARIANTS.find(item=>item.id===exam.variant)?.label}</Text>
      {exam.status==='completed' ? <Panel><Text as="h2">Examen terminé</Text><Text>Vos réponses sont conservées. La correction et le bilan ne sont pas encore disponibles.</Text><Button onClick={onExit}>Quitter l’examen</Button></Panel> : <Panel><Box direction="column" gap="md">
        <Text as="h2">{section?.label}</Text>
        {section?.key==='PO' && <Text>Tâche {exam.oralTaskIndex+1} sur {exam.oralTaskCount}</Text>}
        {exam.status!=='active' ? <><Text>Durée : {Math.round((section?.seconds || 0)/60)} minutes. Vous pouvez faire une pause avant de commencer.</Text><Button disabled={busy} onClick={()=>action('start')}>Commencer l’épreuve</Button></> : <>
          <Text as="h3" aria-label="Temps restant">Temps restant : {clock}</Text>
          {(exam.tasks[section.key] || []).map(task=><Panel key={task.id} tone="tinted"><Box direction="column" gap="md">
            {task.instructions && <Text>{task.instructions}</Text>}
            {task.context && <Text>{task.context}</Text>}
            <Text>{task.prompt}</Text>
            {task.audioUrl && <AudioPlayer src={task.audioUrl} examMode onExamPlay={async()=>{await apiPost<ExamSession>(`/api/exam/sessions/${exam.id}/playback`,{taskId:task.id},token);}}/>}
            {section.key==='PO' ? <ExamRecorder disabled={remaining===0 || busy} onRecording={active=>setRecording(count=>Math.max(0,count+(active?1:-1)))} onChunk={async captured=>{
              const chunk:PendingExamRecording={...captured,id:`${exam.id}:${captured.chunkId}`,examId:exam.id,taskId:task.id};
              unsentMemory.current.set(chunk.id,chunk);
              const queued=queueRecording(uploads.current,()=>cacheExamRecording(chunk),()=>sendRecording(chunk),
                ()=>setError('Enregistrement non sauvegardé. Vérifiez votre connexion puis utilisez « Renvoyer les enregistrements en attente ».'));
              uploads.current=queued.tail;
              await queued.cached;
            }}/> : section.key==='PREP' ? <Text>Préparez votre intervention. La production orale disposera de son propre chronomètre.</Text> : task.choices.length ? <OptionList options={task.choices} selectedKey={drafts[task.id] ?? exam.answers[task.id]} disabled={remaining===0 || busy} onSelect={answer=>save(task.id,answer)}/> : <>
              <Textarea aria-label="Votre réponse" value={drafts[task.id] ?? exam.answers[task.id] ?? ''} disabled={remaining===0 || busy} maxLength={50000} rows={10} onChange={event=>edit(task.id,event.target.value)} />
              <Button variant="secondary" disabled={remaining===0 || busy} onClick={()=>save(task.id,drafts[task.id] ?? exam.answers[task.id] ?? '')}>Enregistrer</Button>
            </>}
          </Box></Panel>)}
          {section.key==='PO' && <Button variant="secondary" disabled={busy || recording>0 || remaining===0} onClick={retryRecordings}>Renvoyer les enregistrements en attente</Button>}
          {section.key==='PO' && exam.oralTaskIndex<exam.oralTaskCount-1 && <Button disabled={busy || recording>0 || remaining===0} onClick={()=>action('next-task')}>Passer définitivement à la tâche orale suivante</Button>}
          {(section.key!=='PO' || exam.oralTaskIndex===exam.oralTaskCount-1) && <Button disabled={busy || recording>0 || remaining===0} onClick={()=>action('finish')}>{section.key==='PREP'?'Terminer la préparation':'Terminer définitivement cette épreuve'}</Button>}
        </>}
      </Box></Panel>}
    </>}
    {!exam && <Button variant="link" onClick={onExit}>Retour</Button>}
  </Box></AppMain>;
}
