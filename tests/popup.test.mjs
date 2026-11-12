import {localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey} from '../extension/local-records.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {preview,merge,key,toCSV} from '../shared/core.mjs';
const popupCode=readFileSync(new URL('../extension/popup.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,'');
const extractCode=readFileSync(new URL('../extension/extract.js',import.meta.url),'utf8');
function setup(results,{storage={},tabs=[{id:1}]}={}){
 const w=new JSDOM(readFileSync(new URL('../extension/popup.html',import.meta.url),'utf8'),{url:'https://extension.test',runScripts:'outside-only'}).window;
 w.localRecordsKey=localRecordsKey;w.collectedRecordsKey=collectedRecordsKey;w.partialCollectedRecordsKey=partialCollectedRecordsKey;w.preview=preview;w.merge=merge;w.key=key;w.toCSV=toCSV;w.eval(extractCode);let writes=0;
 w.chrome={runtime:{getManifest:()=>({version:'1.1.1'})},tabs:{query:async()=>tabs},scripting:{executeScript:async params=>typeof results==='function'?results(params):results},storage:{local:{get:async()=>storage,set:async()=>{writes++;}}}};
 w.eval(popupCode);return {w,writes:()=>writes};
}
test('checkbox selection starts only the selected platforms and disables controls during collection',async()=>{
 for(const [id,platform] of [['collectWanted','wanted'],['collectJobkorea','jobkorea'],['collectSaramin','saramin']]){
  const {w}=setup([]);const requests=[];let job;
  w.chrome.runtime.getManifest=()=>({version:'1.11.31',background:{service_worker:'background.js'}});
  w.chrome.storage.session={get:async()=>({navigationJob:job})};
  w.chrome.runtime.sendMessage=async request=>{
   requests.push(request);
   if(request.type==='navigationPing')return {ok:true,version:'1.11.31'};
   job={status:'running',visited:[],records:[]};return {ok:true};
  };
  for(const input of w.document.querySelectorAll('#platformChoices input'))input.checked=input.id===id;
  await w.document.getElementById('collectSelected').onclick();
  assert.ok(requests.some(request=>request.type==='startPlatformBatch'&&JSON.stringify(request.platforms)===JSON.stringify([platform])));
  for(const button of ['collectWanted','collectJobkorea','collectSaramin'])assert.equal(w.document.getElementById(button).disabled,true);
  assert.equal(w.document.getElementById('stopNavigation').disabled,false);w.close();
 }
});
test('checkboxes require a selection and progress shows accurate known and unknown totals',async()=>{
 const {w}=setup([]);
 for(const input of w.document.querySelectorAll('#platformChoices input'))input.checked=false;
 w.document.getElementById('collectWanted').onchange();
 assert.equal(w.document.getElementById('collectSelected').disabled,true);
 let job={status:'running',platform:'wanted',records:Array(12).fill({}),visited:[],detailProgress:{index:3},plannedTotal:100};
 w.chrome.storage.session={get:async()=>({navigationJob:job})};
 await w.eval('refreshNavigation()');
 assert.equal(w.document.getElementById('collectionCount').textContent,'15 / 100건');
 assert.equal(w.document.getElementById('collectionBar').value,15);assert.equal(w.document.getElementById('collectionBar').max,100);
 job={...job,plannedTotal:null};await w.eval('refreshNavigation()');
 assert.match(w.document.getElementById('collectionCount').textContent,/15건 수집/);
 assert.equal(w.document.getElementById('collectionBar').hasAttribute('value'),false);w.close();
});
test('completed batch shows a combined preview and retains an early-stop progress fraction',async()=>{
 const {w}=setup([]);
 const first={source:'saramin',applicationId:'same',company:'사람인회사',position:'개발'};
 const second={...first,source:'jobkorea',company:'잡코리아회사'};
 const batch={id:'batch',platforms:['saramin','jobkorea'],index:2,status:'done',collectionStorageKey:'records',stages:[{platform:'saramin',status:'done',records:[first],plannedTotal:10,stopReason:'기존 지원이력'},{platform:'jobkorea',status:'done',records:[second],plannedTotal:20}]};
 w.chrome.storage.session={get:async()=>({platformBatch:batch,navigationJob:{batchId:'batch',batchIndex:1,platform:'jobkorea',status:'done',records:[second],visited:[]}})};
 await w.eval('refreshNavigation()');
 assert.equal(w.document.querySelectorAll('#preview input').length,2);
 assert.equal(w.document.getElementById('collectionBar').value,2);assert.equal(w.document.getElementById('collectionBar').max,30);
 assert.match(w.document.getElementById('collectionSummary').textContent,/기존 이력에서 종료/);w.close();
});
test('previous unapproved records remain reviewable after a repeat collection finds no new rows',async()=>{
 const row={source:'saramin',applicationId:'a',company:'이전수집회사',position:'개발'};
 const {w}=setup([],{storage:{[collectedRecordsKey('records')]:[row]}});
 const batch={id:'repeat',platforms:['saramin'],index:1,status:'done',collectionStorageKey:'records',stages:[{platform:'saramin',status:'done',records:[],stopReason:'기존 지원이력'}]};
 w.chrome.storage.session={get:async()=>({platformBatch:batch,navigationJob:{batchId:'repeat',batchIndex:0,platform:'saramin',status:'done',records:[],visited:[]}})};
 await w.eval('refreshNavigation()');
 assert.match(w.document.getElementById('preview').textContent,/이전수집회사/);
 assert.equal(w.document.getElementById('confirm').disabled,false);w.close();
});
test('collected records can be restored for approval after session progress is gone',async()=>{
 const {w}=setup([],{storage:{[collectedRecordsKey('records')]:[{source:'wanted',applicationId:'1',company:'복원회사',position:'개발'}]}});
 w.chrome.storage.session={get:async()=>({})};
 await w.eval('refreshNavigation()');
 assert.match(w.document.getElementById('preview').textContent,/복원회사/);
 assert.equal(w.document.getElementById('confirm').disabled,false);w.close();
});
test('simultaneous progress updates render each collected row only once',async()=>{
 const row={source:'saramin',applicationId:'a',company:'동시완료회사',position:'개발'};
 const {w}=setup([],{storage:{[collectedRecordsKey('records')]:[row]}});
 const batch={id:'simultaneous',platforms:['saramin'],index:1,status:'done',collectionStorageKey:'records',stages:[{platform:'saramin',status:'done',records:[row]}]};
 w.chrome.storage.session={get:async()=>({platformBatch:batch,navigationJob:{batchId:batch.id,batchIndex:0,platform:'saramin',status:'done',records:[row],visited:[]}})};
 await Promise.all([w.eval('refreshNavigation()'),w.eval('refreshNavigation()')]);
 assert.equal(w.document.querySelectorAll('#preview input').length,1);w.close();
});
test('CSV download includes stopped results, preserves saved edits, and excludes other accounts',async()=>{
 const row={source:'saramin',applicationId:'a',company:'=회사',position:'개발',notes:'기존 메모'};
 const stopped={...row,applicationId:'b',company:'중지 전 수집',notes:'미저장'};
 const {w}=setup([],{storage:{records:[row],[collectedRecordsKey('records')]:[{...row,notes:'수집 원본'},stopped],[collectedRecordsKey('records:other-account')]:[{...row,company:'다른 계정 회사'}]}});
 let blob,filename;
 w.Blob=Blob;w.URL.createObjectURL=value=>{blob=value;return 'blob:csv-test';};w.URL.revokeObjectURL=()=>{};
 w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
 await w.document.getElementById('exportCsv').onclick();
 assert.equal(filename,'applications.csv');assert.equal(blob.type,'text/csv;charset=utf-8');
 assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())].slice(0,3),[239,187,191]);
 const csv=await blob.text();assert.match(csv,/중지 전 수집/);assert.match(csv,/기존 메모/);assert.match(csv,/'=회사/);
 assert.doesNotMatch(csv,/수집 원본|다른 계정 회사/);assert.match(w.document.getElementById('message').textContent,/2건/);w.close();
});
test('null, missing and malformed injection results show useful error without saving',async()=>{
 for(const result of [[{result:null}],[],[{result:{records:null}}]]){const {w,writes}=setup(result);await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/수집 결과를 받지 못했습니다/);assert.ok(w.document.getElementById('confirm').disabled);assert.equal(writes(),0);w.close();}
});
test('injected serialized function reports original missing-list error instead of null records crash',async()=>{
 const page=new JSDOM('<html></html>',{url:'https://www.saramin.co.kr/',runScripts:'outside-only'}).window;
 const {w}=setup(({func})=>[{result:page.eval(`(${func.toString()})()`)}]);await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/목록 구조를 찾지 못했습니다/);assert.ok(w.document.getElementById('confirm').disabled);w.close();page.close();
});
test('valid empty results and null storage remain safe; corrupt storage stops preview',async()=>{
 const empty=setup([{result:{records:[]}}],{storage:null});await empty.w.document.getElementById('scan').onclick();assert.match(empty.w.document.getElementById('message').textContent,/0개/);empty.w.close();
 const corrupt=setup([{result:{records:[]}}],{storage:{records:'broken'}});await corrupt.w.document.getElementById('scan').onclick();assert.match(corrupt.w.document.getElementById('message').textContent,/저장 기록 형식/);corrupt.w.close();
});
test('missing current tab is handled before injection',async()=>{const {w}=setup([],{tabs:[]});await w.document.getElementById('scan').onclick();assert.match(w.document.getElementById('message').textContent,/현재 탭/);w.close();});


test('certificate preview preserves existing interview status and adds new applications',async()=>{
 const row={source:'saramin',applicationId:'10001',company:'샘플',position:'개발',appliedAt:'2026-10-30',status:'지원완료',url:'',notes:''};
 const {w}=setup([{result:{statusUnavailable:true,records:[row,{...row,applicationId:'10002'}]}}],{storage:{records:[{...row,status:'면접예정',notes:'기존 메모'}]}});
 await w.document.getElementById('scan').onclick();
 const items=w.document.querySelectorAll('label.item');assert.equal(items.length,2);
 assert.match(items[0].textContent,/same:.*면접예정/);assert.ok(items[0].querySelector('input').disabled);
 assert.match(items[1].textContent,/new:.*지원완료/);assert.ok(items[1].querySelector('input').checked);w.close();
});

test('navigation explains outdated manifest and unavailable worker',async()=>{
 const {w}=setup([]);await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('message').textContent,/manifest.json/);
 w.chrome.runtime.getManifest=()=>({version:'1.4.1',background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=async()=>{throw Error('Could not establish connection. Receiving end does not exist.');};
 await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('message').textContent,/백그라운드 수집기에 연결하지 못했습니다/);assert.match(w.document.getElementById('message').textContent,/기존 확장은 삭제하지/);w.close();
});

test('popup can stop a collection waiting for an overlap decision',async()=>{
 const {w}=setup([]);
 const button=id=>w.document.getElementById(id);
 let job={status:'awaitingOverlapDecision'};
 const requests=[];
 w.chrome.storage.session={get:async()=>({navigationJob:job})};
 w.chrome.runtime.getManifest=()=>({background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=async request=>{
  if(request.type==='navigationPing')return {ok:true};
  requests.push(request.type);
  job=request.type==='stopNavigation'?{status:'stopped'}:job;
  return {ok:true};
 };
 await w.eval('refreshNavigation()');
 assert.equal(button('scan').disabled,true);
 assert.equal(button('navigate').disabled,true);
 assert.equal(button('stopNavigation').disabled,false);
 assert.match(button('navigationStatus').textContent,/기존 지원이력/);
 await button('stopNavigation').onclick();
 assert.deepEqual(requests,['stopNavigation']);
 assert.equal(button('stopNavigation').disabled,true);
 w.close();
});

test('approval sends only checked records to the worker and retains queued-save success',async()=>{
 const row={source:'saramin',applicationId:'1',company:'샘플',position:'개발',status:'지원완료'};
 const {w,writes}=setup([{result:{records:[row,{...row,applicationId:'2'}]}}]);
 w.chrome.runtime.getManifest=()=>({version:'1.7.3',background:{service_worker:'background.js',type:'module'}});
 const requests=[];
 w.chrome.runtime.sendMessage=async request=>{
  if(request.type==='navigationPing')return {ok:true,version:'1.7.3'};
  requests.push(request);return {saved:true,queued:true,error:'오프라인'};
 };
 await w.document.getElementById('scan').onclick();
 w.document.querySelectorAll('#preview input')[1].checked=false;
 await w.document.getElementById('confirm').onclick();
 assert.equal(requests.length,1);assert.equal(requests[0].type,'saveApproved');
 assert.equal(requests[0].records.length,1);assert.equal(requests[0].records[0].applicationId,'1');
 assert.equal(writes(),0);assert.match(w.document.getElementById('message').textContent,/로컬 저장 완료.*전송 대기/);
 assert.equal(w.document.getElementById('confirm').disabled,true);w.close();
});

test('popup provides onboarding and button help without a login button',async()=>{
 const {w}=setup([]);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(w.document.getElementById('googleLogin'),null);
 assert.equal(w.document.getElementById('usageGuide').open,true);
 assert.equal(w.document.querySelectorAll('#usageGuide li').length,4);
 w.document.getElementById('manageConnection').onclick();
 assert.equal(w.document.getElementById('connectionPanel').hidden,false);
 assert.equal(w.document.getElementById('manageConnection').getAttribute('aria-expanded'),'true');
 for(const id of ['scan','navigate','stopNavigation','confirm','export','clear','retrySync','syncSaved','disconnectSync']){
  const button=w.document.getElementById(id);
  assert.ok(button.title);assert.ok(w.document.getElementById(button.getAttribute('aria-describedby'))?.textContent);
 }
 w.close();
 const returning=setup([],{storage:{usageGuideCollapsed:true}});
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(returning.w.document.getElementById('usageGuide').open,false);
 returning.w.close();
});

test('local-only approval exposes account setup and explains how to upload saved records',async()=>{
 const row={source:'saramin',applicationId:'1',company:'샘플',position:'개발',status:'지원완료'};
 const {w}=setup([{result:{records:[row]}}]);let opened=0;
 w.chrome.runtime.getManifest=()=>({version:'1.8.3',background:{service_worker:'background.js'}});
 w.chrome.runtime.openOptionsPage=async()=>{opened++;};
 w.chrome.runtime.sendMessage=async request=>request.type==='navigationPing'?{ok:true,version:'1.8.3'}:{ok:true,localOnly:true};
 await w.document.getElementById('scan').onclick();
 await w.document.getElementById('confirm').onclick();
 assert.match(w.document.getElementById('message').textContent,/확장에만 저장.*JSON을 내보낸 뒤/);
 assert.equal(w.document.getElementById('connectionPanel').hidden,false);
 await w.document.getElementById('openConnection').onclick();assert.equal(opened,1);w.close();
});

test('missing save acknowledgement never reports successful DB synchronization',async()=>{
 const row={source:'saramin',applicationId:'1',company:'샘플',position:'개발',status:'지원완료'};
 const {w}=setup([{result:{records:[row]}}]);
 w.chrome.runtime.getManifest=()=>({version:'1.8.3',background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=async request=>request.type==='navigationPing'?{ok:true,version:'1.8.3'}:{ok:true};
 await w.document.getElementById('scan').onclick();await w.document.getElementById('confirm').onclick();
 assert.match(w.document.getElementById('message').textContent,/저장 완료 응답을 받지 못했습니다/);
 assert.equal(w.document.getElementById('confirm').disabled,false);w.close();
});


test('navigation startup error replaces the starting status rather than leaving it stuck',async()=>{
 const {w}=setup([]);
 w.chrome.runtime.getManifest=()=>({version:'1.11.1',background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=async request=>request.type==='navigationPing'?{ok:true,version:'1.11.1'}:{error:'원티드 사이트 접근 권한이 필요합니다.'};
 await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('navigationStatus').textContent,/시작하지 못했습니다.*접근 권한/);w.close();
});

test('unresponsive background handshake times out and replaces startup status',async()=>{
 const {w}=setup([]);w.chrome.runtime.getManifest=()=>({version:'1.11.1',background:{service_worker:'background.js'}});
 w.chrome.runtime.sendMessage=()=>new Promise(()=>{});
 const native=w.setTimeout.bind(w);w.setTimeout=fn=>native(fn,0);
 await w.document.getElementById('navigate').onclick();assert.match(w.document.getElementById('navigationStatus').textContent,/응답 시간이 초과/);w.close();
});
