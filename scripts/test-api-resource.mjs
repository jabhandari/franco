import assert from 'node:assert/strict';
import React,{act} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';
const built=await build({entryPoints:['src/hooks/useApi.ts'],bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env':'{}'},plugins:[{name:'react',setup(builder){builder.onResolve({filter:/^react(?:\/.*)?$/},args=>({path:import.meta.resolve(args.path),external:true}));}}]});
const {useApiResource}=await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);
const dom=new JSDOM('<div id="root"></div>');
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const root=createRoot(document.getElementById('root'));
const originalFetch=globalThis.fetch;
const requests=[];
globalThis.fetch=(path)=>new Promise(resolve=>requests.push({path,resolve}));
let resource;
function Probe({path='/api/me/test',token='one',initialData=null}){resource=useApiResource(path,token,initialData);return null;}
const render=async props=>act(async()=>root.render(React.createElement(Probe,props)));
const respond=async(index,body,status=200)=>act(async()=>requests[index].resolve(new Response(JSON.stringify(body),{status})));
try {
 await render({token:null});assert.equal(resource.status,'idle');assert.equal(requests.length,0);
 await render({});assert.equal(resource.status,'loading');
 await respond(0,{items:[{id:1}]});assert.equal(resource.status,'success-data');
 await act(async()=>resource.refetch());assert.equal(resource.status,'refreshing');assert.equal(resource.loading,false);assert.equal(resource.data.items[0].id,1);
 await respond(1,{error:'Offline'},503);assert.equal(resource.status,'error');assert.equal(resource.data.items[0].id,1);
 await act(async()=>resource.retry());assert.equal(resource.status,'refreshing');
 await respond(2,{items:[]});assert.equal(resource.status,'success-empty');
 await render({path:'/api/me/next'});assert.equal(resource.status,'refreshing');
 await render({path:'/api/me/latest'});
 await respond(4,{items:[{id:5}]});await respond(3,{items:[{id:4}]});assert.equal(resource.data.items[0].id,5,'Stale path response ignored');
 await render({token:'two'});assert.equal(resource.status,'loading');assert.equal(resource.data,null,'Never expose another token’s data');
 await respond(5,{error:'Unavailable'},503);assert.equal(resource.status,'error');assert.equal(resource.data,null);
 await act(async()=>resource.retry());await respond(6,{items:[{id:7}]});assert.equal(resource.status,'success-data');
 // Control only the hook's slow/timeout clocks; React retains real timers.
 const originalSetTimeout=globalThis.setTimeout;
 const originalClearTimeout=globalThis.clearTimeout;
 const timers=new Map();let timerId=100000;
 globalThis.setTimeout=(fn,ms,...args)=>{if(ms===10000||ms===30000){const id=++timerId;timers.set(id,{fn,ms});return id;}return originalSetTimeout(fn,ms,...args);};
 globalThis.clearTimeout=id=>{if(timers.has(id))timers.delete(id);else originalClearTimeout(id);};
 try {
  await act(async()=>resource.refetch());
  await act(async()=>[...timers.values()].find(t=>t.ms===10000).fn());assert.equal(resource.slow,true);
  await act(async()=>[...timers.values()].find(t=>t.ms===30000).fn());assert.equal(resource.status,'error');assert.equal(resource.data.items[0].id,7);
  await respond(7,{items:[{id:'late'}]});assert.equal(resource.data.items[0].id,7,'Response after timeout is ignored');
  await act(async()=>resource.retry());await respond(8,{items:[{id:9}]});assert.equal(resource.status,'success-data');assert.equal(resource.slow,false);
 } finally {globalThis.setTimeout=originalSetTimeout;globalThis.clearTimeout=originalClearTimeout;}
 await render({path:'/api/me/late',token:'two'});await act(async()=>root.unmount());await respond(9,{items:[]});
 console.log('API resource: idle, cold, empty, refresh, retained errors, retry, token isolation, stale responses and unmount passed');
} finally {globalThis.fetch=originalFetch;dom.window.close();}

const ui=await build({stdin:{contents:"export {PageSkeleton,RequestStatus} from './src/components/ui/LoadingState';export {TopicRow} from './src/components/ui/TopicRow';export {topicMeta,topicLessons} from './src/presenters/path.presenter';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',mainFields:['module','main'],plugins:[{name:'react',setup(builder){builder.onResolve({filter:/^react(?:\/.*)?$/},args=>({path:import.meta.resolve(args.path),external:true}));}}]});
const {PageSkeleton,RequestStatus,TopicRow,topicMeta,topicLessons}=await import(`data:text/javascript;base64,${Buffer.from(ui.outputFiles[0].text).toString('base64')}`);
for(const Component of [PageSkeleton]){
 const markup=renderToStaticMarkup(React.createElement(Component,{label:'Loading your progress'}));
 assert.match(markup,/aria-busy="true"/);assert.match(markup,/aria-hidden="true"/);assert.match(markup,/role="status"/);assert.match(markup,/aria-label="Loading your progress"/);
}
const errorMarkup=renderToStaticMarkup(React.createElement(RequestStatus,{error:'Offline',label:'Progress',onRetry:()=>{}}));
assert.match(errorMarkup,/role="alert"/);assert.match(errorMarkup,/<button type="button"/);assert.match(errorMarkup,/Retry/);
// My path (FRA-252): a topic row whose progress failed shows lesson counts, never "0 of 3 done".
const card={slug:'topic',topicId:'topic',title:'Greetings',description:'',examTags:[],subtopicCount:3,doneCount:0,state:'not_started',subtopics:[{subtopicId:'topic-1',title:'Hello',state:'not_started'}]};
const topicMarkup=renderToStaticMarkup(React.createElement(TopicRow,{slug:card.slug,number:1,title:card.title,mark:'todo',meta:topicMeta(card,'unavailable'),expanded:true,onToggle:()=>{},lessons:topicLessons(card,'A1',null,'unavailable')}));
assert.match(topicMarkup,/3 lessons/);assert.doesNotMatch(topicMarkup,/0 of 3 done|Done|Up next/);
console.log('Loading semantics: labeled busy regions, hidden shapes, announced errors, focusable Retry and no invented progress passed');
