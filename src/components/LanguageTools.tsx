import React from 'react';
import { apiPost } from '../api/client';
import type { TranslationResult } from '../types';
import { useSharedNotebook } from '../hooks/useNotebook';
import { LanguageTools as Tools } from './ui';

type SelectionState = {result:TranslationResult|null;x:number;y:number;loading:boolean;error:string;saved:boolean};
type LanguageToolsProps = {token:string|null;page:string;key?:React.Key};
export function LanguageTools({token,page}:LanguageToolsProps) {
  const notebook=useSharedNotebook();
  const [menu,setMenu]=React.useState(false);
  const [panel,setPanel]=React.useState<'translator'|'diary'|null>(null);
  const [mode,setMode]=React.useState<'translate'|'diary'|null>(null);
  const [selection,setSelection]=React.useState<SelectionState|null>(null);
  const [input,setInput]=React.useState('');
  const [source,setSource]=React.useState<'fr'|'en'>('fr');
  const [result,setResult]=React.useState<TranslationResult|null>(null);
  const [recents,setRecents]=React.useState<TranslationResult[]>([]);
  const [loading,setLoading]=React.useState(false);
  const [error,setError]=React.useState('');
  const [status,setStatus]=React.useState('');
  const generation=React.useRef(0);
  const lastSelection=React.useRef('');
  const panelGeneration=React.useRef(0);
  React.useEffect(()=>{generation.current++;setSelection(null);lastSelection.current='';},[page,mode]);
  React.useEffect(()=>()=>{generation.current++;panelGeneration.current++;window.speechSynthesis?.cancel();},[]);
  function remember(value:TranslationResult) {setRecents(rows=>[value,...rows.filter(row=>row.text!==value.text || row.source!==value.source)].slice(0,6));}
  // FRA-263: saving goes to the server, so the confirmation waits for it.
  function markSaved(value:TranslationResult) {setSelection(current=>current && current.result===value ? {...current,saved:true} : current);}
  async function save(value:TranslationResult) {
    setStatus('Saving…');
    const saved=await notebook.save(value);setStatus(saved ? 'Saved to notebook' : 'Your notebook could not be saved.');
    if(saved) markSaved(value);
  }
  function translateAt(text:string,x:number,y:number) {
    if(!text || text.length>240 || text===lastSelection.current) return;
    lastSelection.current=text;const request=++generation.current;
    setMenu(false);setSelection({result:null,x,y:y+8,loading:true,error:'',saved:false});
    apiPost<TranslationResult>('/api/me/translate',{text,source:'auto'},token).then(value=>{
      if(request!==generation.current) return;
      remember(value);setSelection({result:value,x,y:y+8,loading:false,error:'',saved:false});
      if(mode==='diary') void notebook.save(value).then(saved=>{if(saved) markSaved(value);});
    }).catch(error=>{if(request===generation.current) setSelection({result:null,x,y:y+8,loading:false,error:error instanceof Error ? error.message : 'Could not translate this selection.',saved:false});});
  }
  function wordAt(x:number,y:number) {
    if (typeof document.caretRangeFromPoint !== 'function') return null;
    const caret=document.caretRangeFromPoint(x,y);
    if(!caret || caret.startContainer.nodeType!==Node.TEXT_NODE || !caret.startContainer.textContent) return null;
    const text=caret.startContainer.textContent;let start=caret.startOffset;let end=caret.startOffset;
    const isWord=(char:string)=>/[\p{L}\p{M}'’]/u.test(char);
    while(start>0 && isWord(text[start-1]||'')) start--;
    while(end<text.length && isWord(text[end]||'')) end++;
    if(start===end) return null;
    const range=document.createRange();range.setStart(caret.startContainer,start);range.setEnd(caret.startContainer,end);
    return {word:text.slice(start,end),rect:range.getBoundingClientRect()};
  }
  React.useEffect(()=>{
    if(!mode) return;
    function selected(event:MouseEvent|KeyboardEvent|Event) {
      if(event instanceof KeyboardEvent && !['Shift','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
      if(event.target instanceof Element && event.target.closest('button,input,textarea,select,a,audio,video,.language-tools,[contenteditable="true"]')) return;
      const chosen=window.getSelection();const text=chosen?.toString().trim() || '';
      if(!text || text.length>240 || !chosen?.rangeCount || text===lastSelection.current) return;
      const container=chosen.getRangeAt(0).commonAncestorContainer;
      const element=container instanceof Element ? container : container.parentElement;
      if(element?.closest('button,input,textarea,select,a,audio,video,.language-tools,[contenteditable="true"]')) return;
      const rect=chosen.getRangeAt(0).getBoundingClientRect();
      translateAt(text,rect.left,rect.bottom);
    }
    // FRA-196: a tap creates no selection on touch, and iOS long-press
    // selection fires selectionchange/touchend, not mouseup — so the old
    // mouseup+keyup pair left iPad with nothing. A tap on a word in mode
    // now translates that word (caretRangeFromPoint, WebKit/Blink); a
    // drag/long-press selection still goes through the selection path,
    // and a tap never overrides an existing selection.
    function tapped(event:MouseEvent) {
      if(event.target instanceof Element && event.target.closest('button,input,textarea,select,a,audio,video,.language-tools,[contenteditable="true"]')) return;
      const chosen=window.getSelection();if(chosen && chosen.toString().trim()) return;
      const found=wordAt(event.clientX,event.clientY);
      if(!found) return;
      translateAt(found.word,found.rect.left,found.rect.bottom);
    }
    document.addEventListener('mouseup',selected);document.addEventListener('keyup',selected);
    document.addEventListener('touchend',selected);document.addEventListener('selectionchange',selected);
    document.addEventListener('click',tapped);
    return()=>{document.removeEventListener('mouseup',selected);document.removeEventListener('keyup',selected);document.removeEventListener('touchend',selected);document.removeEventListener('selectionchange',selected);document.removeEventListener('click',tapped);};
  },[mode,token]);
  async function translate() {
    if(loading || !input.trim()) return;
    const request=++panelGeneration.current;setLoading(true);setError('');setStatus('');setResult(null);
    try {const value=await apiPost<TranslationResult>('/api/me/translate',{text:input,source},token);if(request===panelGeneration.current) {setResult(value);remember(value);}}
    catch(error) {if(request===panelGeneration.current) setError(error instanceof Error ? error.message : 'Could not translate this phrase.');}
    finally {if(request===panelGeneration.current) setLoading(false);}
  }
  function changeInput(value:string) {panelGeneration.current++;setLoading(false);setInput(value);setResult(null);setError('');setStatus('');}
  function swap() {const next=result?.translation || '';changeInput(next);setSource(value=>value==='fr'?'en':'fr');}
  function close() {generation.current++;panelGeneration.current++;setLoading(false);setMenu(false);setPanel(null);setSelection(null);lastSelection.current='';}
  function speak(text:string,language:'fr'|'en') {
    if(!window.speechSynthesis || typeof SpeechSynthesisUtterance==='undefined') {setStatus('Pronunciation is unavailable on this browser.');return;}
    const utterance=new SpeechSynthesisUtterance(text);utterance.lang=language==='fr' ? 'fr-FR' : 'en-US';utterance.onerror=()=>setStatus('Pronunciation is unavailable on this device.');window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);
  }
  return <Tools menu={menu} panel={panel} mode={mode} selection={selection} input={input} source={source} result={result} loading={loading} error={error || notebook.error} status={status} diary={notebook.entries} recents={recents}
    onMenu={()=>{generation.current++;panelGeneration.current++;setLoading(false);setSelection(null);setMenu(value=>!value);setPanel(null);}} onClose={close}
    onMode={next=>{generation.current++;lastSelection.current='';setSelection(null);setMode(value=>value===next ? null : next);setStatus('');}}
    onPanel={next=>{generation.current++;setMenu(false);setSelection(null);setPanel(next);setStatus('');setError('');if(next==='diary') void notebook.refresh();}}
    onInput={changeInput} onSwap={swap} onTranslate={translate} onSave={value=>void save(value)} onSpeak={speak} onRemove={id=>void notebook.remove(id)}
    onRecent={value=>{changeInput(value.text);setSource(value.source);setResult(value);}}/>
  ;
}
