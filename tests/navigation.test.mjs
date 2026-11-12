import {preview,merge,key,clean} from '../extension/core.mjs';
import {localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey} from '../extension/local-records.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
function setup(jobkorea=false,wanted=false){
 const state={},listeners={};let tab={id:1,status:'complete',url:wanted?'https://www.wanted.co.kr/status/applications/applied?q=dev&page=3&offset=20&limit=10':jobkorea?'https://www.jobkorea.co.kr/User/ApplyMng?From_Dt=2026-08-05':'https://www.saramin.co.kr/zf_user/persons/apply-status-list'};const moves=[];
 const row={applicationId:'1',company:'샘플',position:'개발',status:'지원완료'};
 const next=wanted?'https://www.wanted.co.kr/status/applications/applied?q=dev&page=2&offset=10&limit=10':jobkorea?'https://www.jobkorea.co.kr/User/ApplyMng?From_Dt=2026-08-05&Page=2':'https://www.saramin.co.kr/zf_user/persons/apply-status-list/page/2?page=1';
 const chrome={runtime:{id:'test',getManifest:()=>({version:'1.4.1'}),onMessage:{addListener:f=>listeners.message=f}},storage:{session:{get:async()=>structuredClone(state),set:async value=>Object.assign(state,structuredClone(value))}},tabs:{get:async()=>tab,update:async(id,{url})=>{moves.push(url);tab={...tab,url};},onUpdated:{addListener:f=>listeners.updated=f},onRemoved:{addListener:f=>listeners.removed=f}},scripting:{executeScript:async request=>request.files?[]:[{result:{payload:{records:tab.url===next?[row,{...row,applicationId:'2'}]:[row]},links:tab.url===next?[]:[next]}}]},alarms:{create:async()=>{},clear:async()=>{},onAlarm:{addListener:f=>listeners.alarm=f}}};
 chrome.runtime.onInstalled={addListener:f=>listeners.installed=f};
 chrome.tabs.group=async()=>100;
 chrome.tabGroups={update:async()=>({})};
 const localState={};chrome.storage.local={get:async()=>structuredClone(localState),set:async values=>Object.assign(localState,structuredClone(values))};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,''),{localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey,preview,merge,key,clean,structuredClone,chrome,URL,Date,Map,Error,crypto:{randomUUID}});
 return {state,localState,listeners,moves,chrome,send:message=>new Promise(resolve=>listeners.message(message,{id:'test'},resolve))};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
test('completed collections are skipped on the next run without manual approval',async()=>{
 const t=setup();const tabs=new Map();let tabId=10;
 const rows=[{source:'saramin',applicationId:'a',company:'회사A',position:'개발'},{source:'saramin',applicationId:'b',company:'회사B',position:'개발'}];
 t.chrome.tabs.create=async options=>{const tab={id:++tabId,url:options.url,status:'loading'};tabs.set(tab.id,tab);return tab;};
 t.chrome.tabs.update=async()=>({status:'loading'});t.chrome.tabs.get=async id=>({...tabs.get(id),status:'complete'});
 t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{records:rows},links:[]}}];
 await t.send({type:'startPlatformBatch',platforms:['saramin']});t.listeners.updated(tabId,{status:'complete'});await settle();
 assert.equal(t.state.platformBatch.stages[0].records.length,2);
 assert.equal(t.localState[collectedRecordsKey('records')].length,2);
 assert.equal(t.localState.records,undefined);assert.equal(t.localState.syncOutbox,undefined);
 await t.send({type:'startPlatformBatch',platforms:['saramin']});t.listeners.updated(tabId,{status:'complete'});await settle();
 assert.equal(t.state.platformBatch.status,'done');assert.equal(t.state.platformBatch.stages[0].records.length,0);
 assert.match(t.state.platformBatch.stages[0].stopReason,/기존 지원이력/);
 assert.equal(t.localState[collectedRecordsKey('records')].length,2);
});
test('stopped page results are retained and skipped without blocking unfinished pages on the next run',async()=>{
 for(const approved of [false,true]){
  const t=setup();const tabs=new Map();let tabId=20;
  const first={source:'saramin',applicationId:'a',company:'회사A',position:'개발'};
  const second={...first,applicationId:'b',company:'회사B'};
  t.chrome.tabs.create=async options=>{const tab={id:++tabId,url:options.url,status:'loading'};tabs.set(tab.id,tab);return tab;};
  t.chrome.tabs.update=async(id,{url})=>{tabs.get(id).url=url;return {status:'loading'};};
  t.chrome.tabs.get=async id=>({...tabs.get(id),status:'complete'});
  t.chrome.scripting.executeScript=async request=>{
   if(request.files)return [];
   const pageTwo=tabs.get(request.target.tabId).url.includes('/page/2');
   return [{result:{payload:{records:[pageTwo?second:first]},links:pageTwo?[]:['https://www.saramin.co.kr/zf_user/persons/apply-status-list/page/2']}}];
  };
  await t.send({type:'startPlatformBatch',platforms:['saramin']});t.listeners.updated(tabId,{status:'complete'});await settle();
  await t.send({type:'stopNavigation'});await settle();
  assert.equal(t.state.platformBatch.stages[0].records[0].applicationId,'a');
  assert.equal(t.localState[collectedRecordsKey('records')][0].applicationId,'a');
  if(approved){t.localState.records=[first];t.localState[collectedRecordsKey('records')]=[];}
  await t.send({type:'startPlatformBatch',platforms:['saramin']});t.listeners.updated(tabId,{status:'complete'});await settle();
  assert.equal(t.state.navigationJob.status,'running');assert.equal(t.state.navigationJob.records.length,0);
  assert.match(tabs.get(tabId).url,/page\/2/);
  t.listeners.updated(tabId,{status:'complete'});await settle();
  assert.equal(t.state.platformBatch.status,'done');assert.deepEqual(t.state.platformBatch.stages[0].records.map(row=>row.applicationId),['b']);
  assert.equal(t.localState[partialCollectedRecordsKey('records')].saramin,undefined);
 }
});
test('stopping Wanted retains only rows whose posting links finished and excludes the in-flight row',async()=>{
 const t=setup();let release;const postings=[];let tab;
 t.chrome.tabs.create=async options=>(tab={id:9,url:options.url,status:'loading'});
 t.chrome.tabs.update=async()=>({status:'loading'});t.chrome.tabs.get=async()=>({...tab,status:'complete'});
 const rows=['1','2','3'].map(applicationId=>({source:'wanted',applicationId,company:'회사'+applicationId,position:'개발'}));
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args){const id=request.args[0];postings.push(id);if(id==='2')return new Promise(resolve=>{release=()=>resolve([{result:{applicationId:id,url:'https://www.wanted.co.kr/wd/'+id}}]);});return [{result:{applicationId:id,url:'https://www.wanted.co.kr/wd/'+id}}];}
  return [{result:{payload:{source:'wanted',records:rows},links:[]}}];
 };
 await t.send({type:'startPlatformBatch',platforms:['wanted']});t.listeners.updated(9,{status:'complete'});await settle();
 assert.ok(release);await t.send({type:'stopNavigation'});
 assert.deepEqual(t.localState[collectedRecordsKey('records')].map(row=>row.applicationId),['1']);
 assert.equal(t.state.platformBatch.stages[0].records.length,1);
 release();await settle();assert.deepEqual(postings,['1','2']);assert.equal(t.state.navigationJob.status,'stopped');
});
test('checkbox batch runs platforms sequentially and preserves each result after the popup closes',async()=>{
 const t=setup();const tabs=new Map(),created=[],grouped=[],titles=[],closed=[];let tabId=20;
 t.chrome.tabs.group=async options=>{grouped.push([...options.tabIds]);return options.tabIds[0];};
 t.chrome.tabGroups.update=async(id,options)=>{titles.push(options.title);};
 t.chrome.tabs.remove=async id=>{closed.push(id);t.listeners.removed(id);};
 t.chrome.tabs.create=async options=>{const tab={id:++tabId,url:options.url,status:'loading'};tabs.set(tab.id,tab);created.push(tab);return tab;};
 t.chrome.tabs.update=async()=>({status:'loading'});
 t.chrome.tabs.get=async id=>({...tabs.get(id),status:'complete'});
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  const source=t.state.navigationJob.platform;
  return [{result:{payload:{records:[{source,applicationId:'same-id',company:source,position:'개발'}],plannedTotal:10},links:[]}}];
 };
 assert.equal((await t.send({type:'startPlatformBatch',platforms:['saramin','jobkorea']})).ok,true);
 assert.equal(created.length,1);assert.equal(t.state.platformBatch.status,'running');
 t.listeners.updated(created[0].id,{status:'complete'});await settle();
 assert.equal(created.length,2);assert.equal(t.state.platformBatch.stages.length,1);
 t.listeners.updated(created[1].id,{status:'complete'});await settle();
 assert.equal(t.state.platformBatch.status,'done');assert.equal(t.state.platformBatch.stages.length,2);
 assert.deepEqual(t.state.platformBatch.stages.flatMap(stage=>stage.records.map(row=>row.source)),['saramin','jobkorea']);
 assert.equal(t.state.platformBatch.stages[0].plannedTotal,10);
 assert.deepEqual(grouped,created.map(tab=>[tab.id]));
 assert.deepEqual(titles,['붙다 채용공고 수집중...','붙다 채용공고 수집중...']);
 assert.deepEqual(closed,created.map(tab=>tab.id));
});
test('stopping a checkbox batch cancels all queued platforms',async()=>{
 const t=setup();let created=0;const closed=[];
 t.chrome.tabs.remove=async id=>closed.push(id);
 t.chrome.tabs.create=async options=>{created++;return {id:9,url:options.url,status:'loading'};};
 t.chrome.tabs.update=async()=>({status:'loading'});
 await t.send({type:'startPlatformBatch',platforms:['saramin','jobkorea','wanted']});
 await t.send({type:'stopNavigation'});await settle();
 assert.equal(t.state.platformBatch.status,'stopped');assert.equal(t.state.navigationJob.status,'stopped');
 t.listeners.updated(9,{status:'complete'});await settle();assert.equal(created,1);
 assert.deepEqual(closed,[9]);
});
test('a failed site stays visible while the batch proceeds to the next site',async()=>{
 const t=setup();let created=0;
 t.chrome.tabs.create=async options=>({id:++created,url:options.url,status:'loading'});
 t.chrome.tabs.update=async()=>({status:'loading'});
 t.chrome.tabs.get=async id=>({id,url:id===1?'https://www.saramin.co.kr/login':'https://www.jobkorea.co.kr/User/ApplyMng',status:'complete'});
 await t.send({type:'startPlatformBatch',platforms:['saramin','jobkorea']});
 t.listeners.updated(1,{status:'complete'});await settle();
 assert.equal(created,2);assert.equal(t.state.platformBatch.stages[0].status,'error');
 assert.match(t.state.platformBatch.stages[0].error,/지원내역 외/);
});
test('popup stops at a local overlap, keeps only preceding rows and never opens another page',async()=>{
 for(const first of [false,true]){
  const t=setup();let created,moves=0;
  const old={source:'saramin',applicationId:'old',company:'기존',position:'개발',appliedAt:'2026-11-01'};
  t.chrome.storage.local.get=async()=>({records:[old]});
  t.chrome.tabs.create=async options=>{created=options;return {id:9,status:'loading'};};
  t.chrome.tabs.update=async()=>{moves++;return {status:'loading'};};
  t.chrome.tabs.get=async()=>({id:9,status:'complete',url:created.url});
  const fresh={...old,applicationId:'new',company:'신규',appliedAt:'2026-11-12'};
  t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{records:first?[old,fresh]:[fresh,old,{...old,applicationId:'older'}]},links:['https://www.saramin.co.kr/zf_user/persons/apply-status-list/page/2']}}];
  assert.equal((await t.send({type:'startPlatformNavigation',platform:'saramin'})).ok,true);
  await settle();t.listeners.updated(9,{status:'complete'});await settle();
  assert.equal(t.state.navigationJob.status,'done');assert.match(t.state.navigationJob.stopReason,/기존 지원이력/);
  assert.deepEqual(t.state.navigationJob.records.map(row=>row.applicationId),first?[]:['new']);
  assert.equal(moves,1);assert.deepEqual(t.state.navigationJob.pending,[]);
 }
});
test('popup compares cloud history and supports legacy Wanted records without IDs before opening postings',async()=>{
 const t=setup();let created;const postings=[];
 const connection={origin:'https://bootda.my',userId:'account'};
 const old={source:'wanted',company:'기존',position:'개발',appliedAt:'2026-11-01'};
 t.chrome.storage.local.get=async()=>({syncConnection:connection});
 t.chrome.tabs.query=async()=>[{id:7,url:'https://bootda.my/'}];
 t.chrome.tabs.create=async options=>{created=options;return {id:9,status:'loading'};};
 t.chrome.tabs.update=async()=>({status:'loading'});
 t.chrome.tabs.get=async()=>({id:9,status:'complete',url:created.url});
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args?.[0]==='/api/applications')return [{result:{userId:'account',records:[old]}}];
  if(request.args){postings.push(request.args[0]);return [{result:{applicationId:request.args[0],url:'https://www.wanted.co.kr/wd/123'}}];}
  return [{result:{payload:{source:'wanted',records:[{...old,applicationId:'new',company:'신규'},{...old,applicationId:'wanted-dom:old'}]},links:['https://www.wanted.co.kr/status/applications/applied?page=2']}}];
 };
 assert.equal((await t.send({type:'startPlatformNavigation',platform:'wanted'})).ok,true);
 await settle();t.listeners.updated(9,{status:'complete'});await settle();
 assert.equal(t.state.navigationJob.status,'done');assert.deepEqual(postings,['new']);
 assert.equal(t.state.navigationJob.records.length,1);
 assert.equal(t.state.navigationJob.collectionStorageKey,localRecordsKey(connection));
});
test('popup refuses a cloud account mismatch before opening a collection tab',async()=>{
 const t=setup();let created=false;
 t.chrome.storage.local.get=async()=>({syncConnection:{origin:'https://bootda.my',userId:'account'}});
 t.chrome.tabs.query=async()=>[{id:7,url:'https://bootda.my/'}];
 t.chrome.tabs.create=async()=>{created=true;};
 t.chrome.scripting.executeScript=async()=>[{result:{userId:'another',records:[]}}];
 assert.match((await t.send({type:'startPlatformNavigation',platform:'saramin'})).error,/계정/);
 assert.equal(created,false);
});
test('popup platform selection opens the matching application list and collects for approval',async()=>{
 for(const [platform,host] of [['wanted','www.wanted.co.kr'],['jobkorea','www.jobkorea.co.kr'],['saramin','www.saramin.co.kr']]){
  const t=setup();let created;
  t.chrome.tabs.create=async options=>{created=options;return {id:9,status:'loading',url:options.url};};
  t.chrome.tabs.update=async()=>({status:'loading'});
  t.chrome.tabs.get=async()=>({id:9,status:'complete',url:created.url});
  t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{records:[{applicationId:'1',company:'샘플',position:'개발'}]},links:[]}}];
  assert.equal((await t.send({type:'startPlatformNavigation',platform})).ok,true);
  assert.equal(new URL(created.url).hostname,host);assert.equal(created.active,false);
  t.listeners.updated(9,{status:'complete'});await settle();
  assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.records.length,1);
  assert.equal(t.state.navigationJob.webapp,undefined);
 }
});
test('popup platform selection rejects unknown platforms without creating a tab',async()=>{
 const t=setup();let created=false;t.chrome.tabs.create=async()=>{created=true;};
 assert.match((await t.send({type:'startPlatformNavigation',platform:'other'})).error,/지원하지 않는/);
 assert.equal(created,false);
});
test('installation reconnects only approved web-app tabs and tolerates closed tabs',async()=>{
 const t=setup(),injected=[];
 t.chrome.tabs.query=async()=>[{id:7,url:'https://bootda.my/'},{id:8,url:'http://localhost:3000/'},{id:9,url:'https://evil.test/'},{id:10,url:'https://bootda.my.evil.test/'},{id:11,url:'https://www.jobplanet.co.kr/search'}];
 t.chrome.scripting.executeScript=async request=>{injected.push(request);if(request.target.tabId===7)throw Error('tab closed');};
 await t.listeners.installed();
 assert.deepEqual(injected.map(request=>request.target.tabId),[7,8]);
 assert.ok(injected.every(request=>request.files[0]==='jobplanet-webapp.js'));
});
test('navigation continues after page load, deduplicates and leaves records pending approval',async()=>{
 const t=setup();assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);assert.equal(t.moves.length,1);assert.equal(t.state.navigationJob.status,'running');
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.records.length,2);assert.equal(t.state.navigationJob.visited.length,2);
});
test('stopping navigation discards preview and ignores later load events',async()=>{
 const t=setup();const closed=[];t.chrome.tabs.remove=async id=>closed.push(id);await t.send({type:'startNavigation',tabId:1});await t.send({type:'stopNavigation'});t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'stopped');assert.equal(t.state.navigationJob.records.length,0);assert.equal(t.moves.length,1);assert.deepEqual(closed,[]);
});
test('navigation failure clears incomplete preview',async()=>{
 const t=setup();await t.send({type:'startNavigation',tabId:1});t.chrome.scripting.executeScript=async()=>{throw Error('injection failed');};t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'error');assert.equal(t.state.navigationJob.records.length,0);assert.match(t.state.navigationJob.error,/injection failed/);
});

test('module service worker answers version handshake',async()=>{
 const t=setup();const response=await t.send({type:'navigationPing'});assert.equal(response.ok,true);assert.equal(response.version,'1.4.1');assert.equal(t.moves.length,0);
});


test('JobKorea navigation follows uppercase Page and retains approval boundary',async()=>{
 const t=setup(true);assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);
 assert.match(t.moves[0],/From_Dt=2026-08-05&Page=2/);
 t.listeners.updated(1,{status:'complete'});await settle();
 assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.records.length,2);assert.deepEqual(t.state.navigationJob.visited,['1','2']);
});


test('Wanted navigation starts at page one, preserves filters and collects sequential pages',async()=>{
 const t=setup(false,true);assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);
 await settle();const first=new URL(t.moves[0]);assert.equal(first.searchParams.get('page'),'1');assert.equal(first.searchParams.get('offset'),'0');assert.equal(first.searchParams.get('q'),'dev');
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.moves.length,2);
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.records.length,2);
});

test('Wanted navigation accepts an empty last page and rejects repeated page data',async()=>{
 for(const repeat of [false,true]){
  const t=setup(false,true);await t.send({type:'startNavigation',tabId:1});t.listeners.updated(1,{status:'complete'});await settle();
  t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{records:repeat?[{applicationId:'1',company:'샘플',position:'개발',status:'지원완료'}]:[]},links:[]}}];
  t.listeners.updated(1,{status:'complete'});await settle();
  assert.equal(t.state.navigationJob.status,repeat?'error':'done');assert.equal(t.state.navigationJob.records.length,repeat?0:1);
 }
});


test('Wanted enriches every row before advancing the page and leaves results for approval',async()=>{
 const t=setup(false,true);await t.send({type:'startNavigation',tabId:1});const calls=[];
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args){calls.push(request.args[0]);return [{result:{applicationId:request.args[0],url:'https://www.wanted.co.kr/wd/'+request.args[0]+'?tracking=drop'}}];}
  return [{result:{payload:{source:'wanted',records:[{applicationId:'11',company:'A'},{applicationId:'22',company:'B'}]},links:[]}}];
 };
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'done');assert.deepEqual(calls,['11','22']);assert.deepEqual(t.state.navigationJob.records.map(row=>row.url),['https://www.wanted.co.kr/wd/11','https://www.wanted.co.kr/wd/22']);assert.equal(t.moves.length,1);
});

test('Wanted popup failure or mismatched identity discards incomplete results',async()=>{
 for(const detail of [{error:'popup failed'},{applicationId:'wrong',url:'https://www.wanted.co.kr/wd/1'},{applicationId:'1',url:'https://evil.example/wd/1'}]){
  const t=setup(false,true);await t.send({type:'startNavigation',tabId:1});
  t.chrome.scripting.executeScript=async request=>request.files?[]:request.args?[{result:detail}]:[{result:{payload:{source:'wanted',records:[{applicationId:'1',company:'A'}]},links:[]}}];
  t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'error');assert.equal(t.state.navigationJob.records.length,0);
 }
});

test('Wanted can be stopped while a company popup is loading without collecting subsequent rows',async()=>{
 const t=setup(false,true);await t.send({type:'startNavigation',tabId:1});let release;let clicks=0;
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args){clicks++;return new Promise(resolve=>release=()=>resolve([{result:{applicationId:'1',url:'https://www.wanted.co.kr/wd/1'}}]));}
  return [{result:{payload:{source:'wanted',records:[{applicationId:'1',company:'A'},{applicationId:'2',company:'B'}]},links:[]}}];
 };
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(clicks,1);
 await t.send({type:'stopNavigation'});assert.equal(t.state.navigationJob.status,'stopped');release();await settle();assert.equal(clicks,1);assert.equal(t.state.navigationJob.records.length,0);
});


test('Wanted already on page one starts without waiting for a new tab load event',async()=>{
 const t=setup(false,true);
 t.chrome.tabs.get=async()=>({id:1,status:'complete',url:'https://www.wanted.co.kr/status/applications/applied?q=dev&page=1&offset=0&limit=10'});
 t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{records:[{applicationId:'1'}]},links:[]}}];
 assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);
 await settle();assert.equal(t.state.navigationJob.status,'done');assert.equal(t.moves.length,0);
});

test('Wanted acknowledges startup before waiting for tab navigation',async()=>{
 const t=setup(false,true);let release;
 t.chrome.tabs.update=()=>new Promise(resolve=>release=resolve);
 assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);
 await settle();assert.equal(t.state.navigationJob.status,'running');assert.equal(typeof release,'function');release();await settle();
});

test('watchdog resumes a complete tab when its load event was missed',async()=>{
 const t=setup(false,true);await t.send({type:'startNavigation',tabId:1});await settle();
 assert.equal(t.state.navigationJob.visited.length,0);
 t.listeners.alarm({name:'navigationWatchdog'});await settle();assert.equal(t.state.navigationJob.visited.length,1);assert.equal(t.moves.length,2);
});


test('web app collection validates platform and account before opening a tab',async()=>{
 const t=setup();
 const sender={id:'test',tab:{id:9,url:'http://localhost:3000/'}};
 const send=message=>new Promise(resolve=>t.listeners.message(message,sender,resolve));
 const created=[],removedTabs=[];
 t.chrome.tabs.remove=async id=>removedTabs.push(id);
 t.chrome.tabs.query=async()=>[sender.tab];
 t.chrome.tabs.create=async options=>{created.push(options);return {id:1};};
 t.chrome.scripting.executeScript=async()=>[{result:{userId:'account'}}];
 assert.match((await send({type:'startApplicationCollection',platform:'evil',userId:'account'})).error,/플랫폼/);
 assert.match((await send({type:'startApplicationCollection',platform:'wanted',autoUpload:true,userId:'other'})).error,/계정/);
 assert.equal(created.length,0);
 assert.equal((await send({type:'startApplicationCollection',platform:'wanted',autoUpload:true,userId:'account',requestId:'11111111-1111-4111-8111-111111111111'})).ok,true);
 assert.equal(created.length,1);
 assert.match(created[0].url,/^https:\/\/www.wanted.co.kr\/status\/applications\/applied/);
 assert.deepEqual(t.moves,[]);
 assert.equal(t.state.navigationJob.webapp.requestId,'11111111-1111-4111-8111-111111111111');
 assert.match((await send({type:'applicationCollectionStatus',userId:'other',requestId:'11111111-1111-4111-8111-111111111111'})).error,/계정/);
 assert.match((await send({type:'applicationCollectionStatus',userId:'account',requestId:'old'})).error,/계정/);
 const otherTab=await new Promise(resolve=>t.listeners.message({type:'applicationCollectionStatus',userId:'account',requestId:'11111111-1111-4111-8111-111111111111'},{...sender,tab:{...sender.tab,id:10}},resolve));
 assert.match(otherTab.error,/계정/);
 assert.equal((await send({type:'applicationCollectionStatus',userId:'account',requestId:'11111111-1111-4111-8111-111111111111'})).status,'running');
 assert.equal((await send({type:'stopApplicationCollection',userId:'account',requestId:'11111111-1111-4111-8111-111111111111'})).status,'stopped');
 assert.deepEqual(t.state.navigationJob.records,[]);assert.deepEqual(removedTabs,[1]);
});

test('collection status and stop respond while the navigation queue is busy',async()=>{
 const t=setup();
 const sender={id:'test',tab:{id:9,url:'http://localhost:3000/'}};
 let release;
 t.chrome.scripting.executeScript=request=>request.files?Promise.resolve([]):new Promise(resolve=>{release=resolve;});
 const navigating=t.send({type:'startNavigation',tabId:1});
 await settle();
 t.state.navigationJob.webapp={origin:'http://localhost:3000',tabId:9,userId:'account',requestId:'11111111-1111-4111-8111-111111111111'};
 const send=type=>new Promise(resolve=>t.listeners.message({type,userId:'account',requestId:'11111111-1111-4111-8111-111111111111'},sender,resolve));
 assert.equal((await send('applicationCollectionStatus')).status,'running');
 assert.equal((await send('stopApplicationCollection')).status,'stopped');
 release([]);
 await navigating;
 assert.equal(t.state.navigationJob.status,'stopped');
});


test('web app collection uses an inactive tab and acknowledges upload before closing it',async()=>{
 const t=setup();const uploads=[],removed=[],created=[];
 const sender={id:'test',tab:{id:9,url:'http://localhost:3000/'}};
 const send=message=>new Promise(resolve=>t.listeners.message(message,sender,resolve));
 t.chrome.tabs.query=async()=>[sender.tab];
 t.chrome.tabs.create=async options=>{created.push(options);return {id:1};};
 t.chrome.tabs.remove=async id=>removed.push(id);
 let acknowledge;
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args?.[0]==='/api/account')return [{result:{userId:'account'}}];
  if(request.args?.[0]==='/api/applications'){
   uploads.push(request.args[1]);return new Promise(resolve=>{acknowledge=resolve;});
  }
  return [{result:{payload:{records:[{source:'saramin',applicationId:'1',company:'회사',position:'개발',status:'지원완료'}]},links:[]}}];
 };
 assert.equal((await send({type:'applicationCollectionPing'})).autoUpload,true);
 assert.equal((await send({type:'startApplicationCollection',platform:'saramin',autoUpload:true,userId:'account',requestId:'11111111-1111-4111-8111-111111111111'})).ok,true);
 assert.equal(created[0].active,false);
 assert.equal(new URL(created[0].url).searchParams.get('order_type'),'apply_reg');
 t.listeners.updated(1,{status:'complete'});await settle();
 assert.equal(t.state.navigationJob.status,'uploading');assert.equal(removed.length,0);
 assert.equal(uploads[0].expectedUserId,'account');assert.equal(uploads[0].fromExtension,true);
 assert.equal(uploads[0].batchId,'11111111-1111-4111-8111-111111111111');
 acknowledge([{result:{userId:'account',result:{inserted:1}}}]);await settle();
 assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.uploaded,true);assert.deepEqual(removed,[1]);
 const progress=await send({type:'applicationCollectionStatus',userId:'account',requestId:'11111111-1111-4111-8111-111111111111'});
 assert.equal(progress.companies,1);assert.equal(progress.companyNames.length,1);assert.equal(progress.count,1);assert.ok(progress.updatedAt);
 await send({type:'startApplicationCollection',platform:'saramin',autoUpload:true,userId:'account',requestId:'22222222-2222-4222-8222-222222222222'});
 t.listeners.updated(1,{status:'complete'});await settle();
 acknowledge([{result:{error:'일시적인 서버 오류',status:503}}]);await settle();
 assert.equal(t.state.navigationJob.status,'uploading');
 assert.equal(t.state.navigationJob.uploadFailures,1);
 t.listeners.alarm({name:'navigationWatchdog'});await settle();
 assert.equal(JSON.stringify(uploads[2]),JSON.stringify(uploads[1]));
 acknowledge([{result:{error:'로그인 계정이 변경되었습니다.',status:409}}]);await settle();
 assert.equal(t.state.navigationJob.status,'error');assert.equal(t.state.navigationJob.uploaded,false);
 assert.match(t.state.navigationJob.error,/자동 업로드 실패/);assert.deepEqual(removed,[1]);

});


test('Wanted total remains available in worker progress before upload',async()=>{
 const t=setup(false,true);
 t.chrome.scripting.executeScript=async request=>request.files?[]:[{result:{payload:{plannedTotal:88,totalApplications:88,records:[{applicationId:'1',company:'회사',position:'개발'}]},links:[]}}];
 await t.send({type:'startNavigation',tabId:1});
 t.listeners.updated(1,{status:'complete'});await settle();
 assert.equal(t.state.navigationJob.plannedTotal,88);assert.equal(t.state.navigationJob.totalApplications,88);
});


test('older web apps can still review collected records before saving',async()=>{
 const t=setup();const uploads=[],created=[];
 const sender={id:'test',tab:{id:9,url:'http://localhost:3000/'}};
 const send=message=>new Promise(resolve=>t.listeners.message({...message,userId:'account',requestId:'legacy-request'},sender,resolve));
 t.chrome.tabs.query=async()=>[sender.tab];
 t.chrome.tabs.create=async options=>{created.push(options);return {id:1};};
 t.chrome.scripting.executeScript=async request=>{
  if(request.files)return [];
  if(request.args?.[0]==='/api/account')return [{result:{userId:'account'}}];
  if(request.args?.[0]==='/api/applications'){uploads.push(request);return [];}
  return [{result:{payload:{records:[{source:'saramin',applicationId:'1',company:'회사',position:'개발',status:'지원완료'}]},links:[]}}];
 };
 assert.equal((await send({type:'startApplicationCollection',platform:'saramin'})).ok,true);
 assert.equal(created[0].active,true);
 t.listeners.updated(1,{status:'complete'});await settle();
 const result=await send({type:'applicationCollectionStatus'});
 assert.equal(result.status,'done');
 assert.equal(result.records.length,1);
 assert.equal(uploads.length,0);
});

test('incremental collection waits at the first overlap and only opens new Wanted postings',async()=>{
 for(const decision of ['continueApplicationCollection','stopApplicationCollection']){
  const t=setup(false,true),details=[],uploads=[],removed=[],activated=[];
  const sender={id:'test',tab:{id:9,url:'http://localhost:3000/'}};
  const send=(type,input={})=>new Promise(resolve=>t.listeners.message({
   type,userId:'account',requestId:'11111111-1111-4111-8111-111111111111',...input,
  },sender,resolve));
  const saved={source:'wanted',applicationId:'saved',appliedAt:'2026-11-04'};
  const newRow={source:'wanted',applicationId:'11',company:'회사',appliedAt:'2026-11-06'};
  const secondRow={...newRow,applicationId:'22',appliedAt:'2026-11-05'};
  t.chrome.tabs.query=async()=>[sender.tab];
  t.chrome.tabs.create=async({url})=>{
   await t.chrome.tabs.update(1,{url});
   return {id:1,status:'loading'};
  };
  t.chrome.tabs.remove=async id=>removed.push(id);
  const update=t.chrome.tabs.update;
  t.chrome.tabs.update=async(id,options)=>options.active?activated.push(id):update(id,options);
  t.chrome.scripting.executeScript=async request=>{
   if(request.files)return [];
   const [id,body]=request.args??[];
   if(id==='/api/applications'){
    if(body)uploads.push(body);
    return [{result:{userId:'account',records:[saved,{source:'saramin',applicationId:'11'}]}}];
   }
   if(id){
    details.push(id);
    return [{result:{applicationId:id,url:'https://www.wanted.co.kr/wd/'+id}}];
   }
   return [{result:{payload:{source:'wanted',records:[saved,secondRow,newRow]},links:[]}}];
  };
  assert.equal((await send('startApplicationCollection',{platform:'wanted',autoUpload:true,incremental:true})).ok,true);
  t.listeners.updated(1,{status:'complete'});await settle();
  const paused=await send('applicationCollectionStatus');
  assert.equal(paused.status,'awaitingOverlapDecision');
  assert.equal(paused.overlapCount,1);
  assert.deepEqual(details,[]);
  assert.deepEqual(uploads,[]);
  assert.equal((await send(decision)).ok,true);await settle();
  const result=await send('applicationCollectionStatus');
  assert.equal(result.overlapCount,1);
  assert.deepEqual(removed,[1]);
  if(decision==='continueApplicationCollection'){
   assert.equal(result.status,'done');
   assert.deepEqual(details,['11','22']);
   assert.deepEqual(Array.from(uploads[0].records,row=>row.applicationId),['11','22']);
  }else{
   assert.equal(result.status,'stopped');
   assert.match(result.stopReason,/기존 지원이력/);
   assert.deepEqual(activated,[9]);
   assert.deepEqual(details,[]);
   assert.deepEqual(uploads,[]);
  }
 }
});
