import {localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey} from './local-records.mjs';
import {preview,key,toCSV} from './core.mjs';
const $=id=>document.getElementById(id);let pending=[];let pendingPreserveStatus=false;let pendingStorageKey;
const message=s=>$('message').textContent=s;
document.querySelector('h2').append(document.createTextNode(' · v'+chrome.runtime.getManifest().version));
async function currentStorageKey(){const saved=await chrome.storage.local.get('syncConnection');return localRecordsKey(saved?.syncConnection);}
async function existing(storageKey){const saved=await chrome.storage.local.get(storageKey);const rows=saved?.[storageKey]??[];if(!Array.isArray(rows))throw Error('저장 기록 형식이 올바르지 않습니다. 기존 데이터를 보존하고 중단합니다.');return rows;}
async function collectedPreview(records,storageKey){
 const cacheKey=collectedRecordsKey(storageKey);
 const cached=(await chrome.storage.local.get(cacheKey))?.[cacheKey]??[];
 if(!Array.isArray(cached))throw Error('이전 수집 결과를 확인할 수 없습니다. 기존 데이터를 보존합니다.');
 return [...new Map([...cached,...records].map(row=>[key(row),row])).values()];
}
$('scan').onclick=async()=>{try{$('confirm').disabled=true;pending=[];$('preview').replaceChildren();$('scan').disabled=true;message('지원 기록 수집 중입니다. 완료될 때까지 팝업을 열어두세요.');const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id))throw Error('현재 탭을 찾지 못했습니다. 지원내역 목록을 열고 다시 눌러주세요.');if(/^https:\/\/(www\.)?wanted\.co\.kr\/status\/applications\/applied(?:[/?]|$)/.test(tab.url||'')){await $('navigate').onclick();return;}const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:extractVisibleApplications,args:[true]});if(result?.error)throw Error(result.error.message||String(result.error));const payload=result?.result;if(payload?.error)throw Error(payload.error);if(!payload||!Array.isArray(payload.records))throw Error('페이지에서 수집 결과를 받지 못했습니다. 확장 버전을 확인하고 지원내역 목록을 새로고침한 뒤 다시 눌러주세요.');await showPayload(payload);}catch(e){message(e.message||String(e));}finally{$('scan').disabled=false;await refreshNavigation();}};
let saving=false;
$('confirm').onclick=async()=>{
 if(saving)return;
 const ids=new Set([...document.querySelectorAll('#preview input:checked')].map(e=>e.dataset.id));
 const records=pending.filter(c=>ids.has(c.id)&&['new','changed'].includes(c.kind)).map(c=>c.row);
 if(!records.length){message('저장할 항목을 선택하세요.');return;}
 saving=true;$('confirm').disabled=true;$('scan').disabled=true;$('navigate').disabled=true;
 try{
  message('선택한 기록을 저장하고 동기화 중입니다…');
  const response=await navigationMessage({type:'saveApproved',records,preserveStatus:pendingPreserveStatus,storageKey:pendingStorageKey});
  if(response.error&&!response.saved)throw Error(response.error);
  if(!response.saved&&!response.localOnly)throw Error('저장 완료 응답을 받지 못했습니다. 저장 기록과 전송 대기 상태를 확인한 뒤 다시 시도해주세요.');
  pending=[];message(response.queued?'로컬 저장 완료 · 웹사이트 미반영 · 전송 대기 중: '+response.error:response.localOnly?'확장에만 저장되었습니다. 웹사이트에 반영하려면 JSON을 내보낸 뒤 원하는 계정에서 가져오세요.':'로컬 저장 및 계정 DB 동기화 완료');
  if(response.localOnly){$('connectionPanel').hidden=false;$('manageConnection').setAttribute('aria-expanded','true');}
  for(const check of document.querySelectorAll('#preview input'))check.disabled=true;
  await refreshSync();
 }catch(e){message('저장/동기화 확인 필요: '+e.message);$('confirm').disabled=false;}
 finally{saving=false;$('scan').disabled=false;await refreshNavigation();}
};
$('export').onclick=async()=>{try{const storageKey=await currentStorageKey();const records=await collectedPreview(await existing(storageKey),storageKey);const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,records},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='applications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message);}};
$('exportCsv').onclick=async()=>{try{
 const storageKey=await currentStorageKey();
 const records=await collectedPreview(await existing(storageKey),storageKey);
 if(!records.length){message('CSV로 내려받을 수집 기록이 없습니다. 먼저 수집해주세요.');return;}
 const url=URL.createObjectURL(new Blob([toCSV(records)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='applications.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
 message(records.length+'건을 CSV로 내려받았습니다.');
}catch(error){message(error.message||String(error));}};
$('clear').onclick=()=>{$('clearDialog').showModal();$('cancelClear').focus();};
$('cancelClear').onclick=()=>$('clearDialog').close();
$('confirmClear').onclick=async()=>{try{
 const storageKey=await currentStorageKey();
 const progress=await chrome.storage.session?.get(['navigationJob','platformBatch']);
 if(['running','stopping'].includes(progress?.platformBatch?.status)||['running','stopping','awaitingOverlapDecision','uploading'].includes(progress?.navigationJob?.status))throw Error('수집을 중지한 뒤 삭제해주세요.');
 await chrome.storage.local.remove([storageKey,collectedRecordsKey(storageKey),partialCollectedRecordsKey(storageKey)]);
 const sessionKeys=[];
 if(progress?.navigationJob?.collectionStorageKey===storageKey)sessionKeys.push('navigationJob');
 if(progress?.platformBatch?.collectionStorageKey===storageKey)sessionKeys.push('platformBatch');
 if(sessionKeys.length)await chrome.storage.session.remove(sessionKeys);
 pending=[];renderedJob='';$('preview').replaceChildren();$('confirm').disabled=true;$('clearDialog').close();message('삭제했습니다. 웹앱 기록은 별도로 관리됩니다.');
}catch(error){message(error.message||String(error));}};

async function showPayload(payload){pendingPreserveStatus=payload.statusUnavailable===true;pendingStorageKey=await currentStorageKey();const saved=await existing(pendingStorageKey);const statuses=new Map(saved.map(row=>[key(row),row.status]));const incoming=payload.statusUnavailable?payload.records.map(row=>({...row,status:statuses.get(key(row))||row.status})):payload.records;pending=preview(saved,incoming);for(const c of pending){const label=document.createElement('label');label.className='item';const check=document.createElement('input');check.type='checkbox';check.disabled=!['new','changed'].includes(c.kind);check.checked=!check.disabled;check.dataset.id=c.id;label.append(check,document.createTextNode(`${c.kind}: ${c.row.company} · ${c.row.position} / ${c.old?.status||''}${c.kind==='changed'?' → ':''}${c.row.status}`));$('preview').append(label);}message(`${pending.length}개 · ${(payload.limit||'화면에 보이는 항목만 표시합니다.')}`);$('confirm').disabled=!pending.some(c=>['new','changed'].includes(c.kind));}

let renderedJob='';
const platformButtons=[['collectWanted','wanted'],['collectJobkorea','jobkorea'],['collectSaramin','saramin']];
const platformNames={wanted:'원티드',saramin:'사람인',jobkorea:'잡코리아'};
let startingPlatform=false;
function selectedPlatforms(){return [...document.querySelectorAll('#platformChoices input:checked')].map(input=>input.value);}
for(const [id] of platformButtons)$(id).onchange=()=>{$('collectSelected').disabled=!selectedPlatforms().length;};
$('collectSelected').onclick=async()=>{
 if(startingPlatform||saving)return;
 const platforms=selectedPlatforms();
 if(!platforms.length){message('수집할 사이트를 하나 이상 선택하세요.');return;}
 startingPlatform=true;
 $('collectSelected').disabled=true;
 for(const [button] of platformButtons)$(button).disabled=true;
 try{
  $('confirm').disabled=true;pending=[];$('preview').replaceChildren();
  message('지원내역 페이지를 열고 수집을 시작합니다.');
  const response=await navigationMessage({type:'startPlatformBatch',platforms});
  if(response.error)throw Error(response.error);
  message('수집이 끝나면 저장할 항목을 확인하세요. 로그인 오류가 나면 해당 사이트에 로그인한 뒤 다시 실행하세요.');
 }catch(error){message('수집을 시작하지 못했습니다: '+(error.message||String(error)));}
 finally{startingPlatform=false;await refreshNavigation();}
};
function renderCollectionProgress(job,batch){
 const activeJob=batch?(job?.batchId===batch.id&&job.batchIndex===batch.index?job:null):job;
 $('collectionProgress').hidden=!job&&!batch;
 if(!job&&!batch)return;
 const stage=batch?Math.min(batch.index+1,batch.platforms.length):1;
 const platform=activeJob?.platform||(batch?.platforms[Math.min(batch.index,batch.platforms.length-1)]);
 $('collectionStage').textContent=batch?.status==='done'?'선택한 사이트 수집 완료':batch?.status==='stopped'?'수집 중지':batch?.status==='error'?'수집 확인 필요':`${platformNames[platform]||'지원이력'} 수집 중${batch?' · '+stage+'/'+batch.platforms.length+'개 사이트':''}`;
 const count=(activeJob?.records?.length||0)+(activeJob?.detailProgress?.index||0);
 const total=activeJob?.plannedTotal;
 const known=Number.isSafeInteger(total)&&total>=count&&total>=0;
 const bar=$('collectionBar');
 if(known){bar.max=Math.max(1,total);bar.value=count;}else bar.removeAttribute('value');
 $('collectionCount').textContent=known?`${count} / ${total}건`:`${count}건 수집 · 전체 건수 확인 불가`;
 const stages=batch?.stages||[];
 if(batch&&batch.status!=='running'){
  const rows=stages.flatMap(stage=>stage.records);
  $('collectionCount').textContent=`새 기록 ${rows.length}건 수집`;
  const allKnown=stages.length===batch.platforms.length&&stages.every(stage=>Number.isSafeInteger(stage.plannedTotal)&&stage.plannedTotal>=stage.records.length&&stage.plannedTotal>=0);
  if(allKnown){const sum=stages.reduce((sum,stage)=>sum+stage.plannedTotal,0);bar.max=Math.max(1,sum);bar.value=rows.length;$('collectionCount').textContent=`${rows.length} / ${sum}건 · 새 기록 수집`;}else {bar.max=batch.platforms.length;bar.value=stages.length;}
 }
 $('collectionSummary').textContent=stages.map(stage=>`${platformNames[stage.platform]} ${stage.status==='done'?stage.records.length+'건'+(stage.stopReason?' · 기존 이력에서 종료':''):stage.status==='error'?'실패: '+stage.error:stage.records.length+'건 보관 · 중지'}`).join(' / ')||(known?'기존 이력을 만나면 전체 건수에 도달하기 전에 종료될 수 있습니다.':'사이트에서 전체 건수를 제공하지 않으면 수집 건수만 표시합니다.');
}
let navigationRefresh=Promise.resolve();
function refreshNavigation(){
 const next=navigationRefresh.then(updateNavigation);
 navigationRefresh=next.catch(()=>{});
 return next;
}
async function updateNavigation(){
 if(!chrome.storage.session)return;
 const {navigationJob:job,platformBatch:batch}=await chrome.storage.session.get(['navigationJob','platformBatch']);
 const relevantBatch=batch&&(!job||job.batchId===batch.id||batch.status==='running'||batch.updatedAt>=job.updatedAt)?batch:null;
 const busy=startingPlatform||saving||['running','stopping'].includes(relevantBatch?.status)||['running','stopping','awaitingOverlapDecision','uploading'].includes(job?.status);
 $('clear').disabled=busy;
 for(const [id] of platformButtons)$(id).disabled=busy;
 $('collectSelected').disabled=busy||!selectedPlatforms().length;
 renderCollectionProgress(job,relevantBatch);
 if(!job){
  $('navigate').disabled=busy;$('stopNavigation').disabled=relevantBatch?.status!=='running';$('navigationStatus').textContent=relevantBatch?.error|| (relevantBatch?.status==='running'?'수집 준비 중입니다.':'');
  if(!busy){const storageKey=await currentStorageKey();const resultId='collected:'+storageKey;if(renderedJob!==resultId){const records=await collectedPreview([],storageKey);renderedJob=resultId;if(records.length){pending=[];$('preview').replaceChildren();await showPayload({records,limit:'이전에 수집한 기록입니다. 확인 후 웹앱에 저장할 수 있습니다.'});}}}
  return;
 }
 const waiting=job.status==='awaitingOverlapDecision';
 const collecting=waiting||job.status==='running';
 $('navigate').disabled=busy;
 $('scan').disabled=busy;
 $('stopNavigation').disabled=!collecting&&relevantBatch?.status!=='running';
 if(relevantBatch){
  if(['running','stopping'].includes(relevantBatch.status)){$('navigationStatus').textContent=relevantBatch.status==='stopping'?'중지 전까지 수집한 기록을 보관하고 있습니다.':'선택한 사이트를 순서대로 수집하고 있습니다. 팝업을 닫아도 계속됩니다.';return;}
  $('navigationStatus').textContent=relevantBatch.error|| (relevantBatch.status==='stopped'?'수집을 중지했습니다. 그때까지 읽은 기록은 확장에 보관했습니다.':'선택한 사이트의 수집을 마쳤습니다. 결과를 확장에 보관했습니다.');
  const resultId=relevantBatch.id+':'+relevantBatch.status;
  if(!saving&&renderedJob!==resultId){
   if(relevantBatch.collectionStorageKey!==await currentStorageKey())throw Error('수집을 시작한 계정으로 다시 연결한 뒤 결과를 확인하세요.');
   const records=relevantBatch.stages.flatMap(stage=>stage.records);
   if(job.batchId===relevantBatch.id&&job.status==='done'&&!relevantBatch.stages.some(stage=>stage.platform===job.platform))records.push(...job.records);
   const review=await collectedPreview(records,relevantBatch.collectionStorageKey);
   pending=[];$('preview').replaceChildren();renderedJob=resultId;await showPayload({records:review,limit:'수집 결과는 확장에 보관했습니다. 이전 미저장 기록을 포함해 확인 후 웹앱에 저장하세요.'});
  }
  return;
 }
 if(waiting){
  $('navigationStatus').textContent='기존 지원이력을 발견했습니다. 붙다 웹앱에서 계속하거나 여기에서 수집을 중지하세요.';
  return;
 }
 $('navigationStatus').textContent=job.status==='uploading'?'수집한 지원이력 자동 업로드 중…':job.uploaded?'지원이력 자동 업로드 완료':job.status==='running'?`${job.visited.length}페이지 · ${job.records.length}건 수집 중.${job.detailProgress?' '+job.detailProgress.page+'페이지 공고 링크 '+job.detailProgress.index+'/'+job.detailProgress.total+' 확인 중.':''} 팝업을 닫아도 계속됩니다.`:job.status==='done'?(job.stopReason||`${job.visited.length}페이지 이동 수집 완료`):job.error||'이동 수집을 중지했습니다.';
 if(!saving&&!job.webapp?.autoUpload&&['done','stopped'].includes(job.status)&&renderedJob!==String(job.updatedAt)){
  if(job.collectionStorageKey&&job.collectionStorageKey!==await currentStorageKey())throw Error('수집을 시작한 계정으로 다시 연결한 뒤 결과를 확인하세요.');
  const records=job.stopAtOverlap?await collectedPreview(job.records,job.collectionStorageKey):job.records;
  renderedJob=String(job.updatedAt);pending=[];$('preview').replaceChildren();await showPayload({records,limit:job.stopReason||(job.status==='stopped'?'중지 전까지 수집한 기록을 보관했습니다. 확인 후 저장하세요.':job.visited.length+'페이지 이동 수집 완료 · 선택 후 저장하세요.')});
 }
}
$('navigate').onclick=async()=>{try{
 $('confirm').disabled=true;pending=[];$('preview').replaceChildren();
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 if(!Number.isInteger(tab?.id))throw Error('현재 탭을 찾지 못했습니다.');
 $('navigationStatus').textContent='페이지 이동 수집 시작 중…';
 const response=await navigationMessage({type:'startNavigation',tabId:tab.id});
 if(response?.error)throw Error(response.error);await refreshNavigation();
}catch(error){$('navigationStatus').textContent='수집을 시작하지 못했습니다: '+(error.message||String(error));message(error.message||String(error));}};
$('stopNavigation').onclick=async()=>{try{await navigationMessage({type:'stopNavigation'});await refreshNavigation();}catch(error){message(error.message||String(error));}};
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&(changes.navigationJob||changes.platformBatch))refreshNavigation().catch(error=>message(error.message));});
refreshNavigation().catch(error=>message(error.message));
setInterval(()=>refreshNavigation().catch(error=>message(error.message)),1000);

async function navigationReply(request,timeoutMs){
 let timer;
 try{return await Promise.race([
  chrome.runtime.sendMessage(request),
  new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('확장 수집기 응답 시간이 초과되었습니다. 확장을 새로고침하고 다시 실행해주세요.')),timeoutMs);})
 ]);}finally{clearTimeout(timer);}
}
async function navigationMessage(request){
 const manifest=chrome.runtime.getManifest();
 const recovery='chrome://extensions에서 이 확장의 새로고침(↻)을 누르고 팝업을 다시 여세요. 계속 실패하면 확장 상세 정보의 설치 경로가 현재 프로젝트의 extension 폴더인지 확인하고, 오류 항목의 Service worker 등록 오류를 확인해주세요. 기존 확장은 삭제하지 마세요.';
 if(manifest.background?.service_worker!=='background.js')throw Error('현재 설치된 확장에 페이지 이동 수집기가 등록되지 않았습니다. manifest.json을 포함한 전체 파일을 교체해야 합니다. '+recovery);
 try{
   const health=await navigationReply({type:'navigationPing'},5000);
   if(!health?.ok||health.version!==manifest.version)throw Error('Receiving end does not exist');
   const response=await navigationReply(request,request.type==='startNavigation'?15000:60000);
   if(!response)throw Error('Receiving end does not exist');
   return response;
 }catch(error){
   if(/Receiving end does not exist|Could not establish connection|message port closed|message channel closed|Extension context invalidated/i.test(error.message||String(error)))throw Error('백그라운드 수집기에 연결하지 못했습니다. '+recovery);
   throw error;
 }
}

async function refreshSync(){
 const {syncConnection:connection,syncOutbox:outbox=[],syncState:state}=await chrome.storage.local.get(['syncConnection','syncOutbox','syncState']);
 $('syncStatus').textContent=connection?`${connection.email} · ${connection.origin} · 현재 계정 대기 ${outbox.filter(job=>job.userId===connection.userId&&job.origin===connection.origin).length}건(배치) · ${state?.message||''}`:'계정 미연결 · 기록은 확장에만 저장됩니다. JSON으로 내보내 웹앱에 가져올 수 있습니다.';
 for(const id of ['retrySync','syncSaved','disconnectSync'])$(id).disabled=!connection;
}
$('manageConnection').onclick=()=>{const expanded=$('connectionPanel').hidden;$('connectionPanel').hidden=!expanded;$('manageConnection').setAttribute('aria-expanded',String(expanded));};
$('openConnection').onclick=async()=>{try{await chrome.runtime.openOptionsPage();}catch(error){message(error.message||String(error));}};
async function restoreGuide(){
 const saved=await chrome.storage.local.get('usageGuideCollapsed');
 const guide=$('usageGuide');
 guide.open=saved?.usageGuideCollapsed!==true;
 let collapsed=!guide.open;
 guide.ontoggle=()=>{const next=!guide.open;if(next===collapsed)return;collapsed=next;chrome.storage.local.set({usageGuideCollapsed:next}).catch(()=>{});};
}
restoreGuide().catch(()=>{});
$('retrySync').onclick=async()=>{try{const result=await navigationMessage({type:'retrySync'});if(result.error)throw Error(result.error);await refreshSync();}catch(error){message(error.message||String(error));}};
$('disconnectSync').onclick=async()=>{try{const result=await navigationMessage({type:'disconnectSync'});if(result.error)throw Error(result.error);await refreshSync();}catch(error){message(error.message||String(error));}};
let syncTarget;
$('syncSaved').onclick=async()=>{try{const {syncConnection}=await chrome.storage.local.get('syncConnection');if(!syncConnection)throw Error('먼저 로그인해주세요.');syncTarget=syncConnection;$('syncDescription').textContent=`대상 계정: ${syncTarget.email} · ${syncTarget.origin}`;$('syncDialog').showModal();}catch(error){message(error.message||String(error));}};
$('cancelSync').onclick=()=>$('syncDialog').close();
$('confirmSync').onclick=async()=>{
 $('confirmSync').disabled=true;
 try{const result=await navigationMessage({type:'syncSaved',expectedUserId:syncTarget?.userId,expectedOrigin:syncTarget?.origin});if(result.error)throw Error(result.error);$('syncDialog').close();message('저장 기록 동기화 완료');await refreshSync();}
 catch(error){message(error.message||String(error));}
 finally{$('confirmSync').disabled=false;}
};
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.syncState||changes.syncConnection||changes.syncOutbox))refreshSync().catch(()=>{});});
refreshSync().catch(()=>{});
