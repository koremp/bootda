import {localRecordsKey} from './local-records.mjs';
import {preview,key} from './core.mjs';
const $=id=>document.getElementById(id);let pending=[];let pendingPreserveStatus=false;let pendingStorageKey;
const message=s=>$('message').textContent=s;
document.querySelector('h2').append(document.createTextNode(' · v'+chrome.runtime.getManifest().version));
async function currentStorageKey(){const saved=await chrome.storage.local.get('syncConnection');return localRecordsKey(saved?.syncConnection);}
async function existing(storageKey){const saved=await chrome.storage.local.get(storageKey);const rows=saved?.[storageKey]??[];if(!Array.isArray(rows))throw Error('저장 기록 형식이 올바르지 않습니다. 기존 데이터를 보존하고 중단합니다.');return rows;}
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
$('export').onclick=async()=>{try{const records=await existing(await currentStorageKey());const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,records},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='applications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message);}};
$('clear').onclick=()=>{$('clearDialog').showModal();$('cancelClear').focus();};
$('cancelClear').onclick=()=>$('clearDialog').close();
$('confirmClear').onclick=async()=>{try{await chrome.storage.local.remove(await currentStorageKey());pending=[];$('preview').replaceChildren();$('confirm').disabled=true;$('clearDialog').close();message('삭제했습니다. 웹앱 기록은 별도로 관리됩니다.');}catch(error){message(error.message||String(error));}};

async function showPayload(payload){pendingPreserveStatus=payload.statusUnavailable===true;pendingStorageKey=await currentStorageKey();const saved=await existing(pendingStorageKey);const statuses=new Map(saved.map(row=>[key(row),row.status]));const incoming=payload.statusUnavailable?payload.records.map(row=>({...row,status:statuses.get(key(row))||row.status})):payload.records;pending=preview(saved,incoming);for(const c of pending){const label=document.createElement('label');label.className='item';const check=document.createElement('input');check.type='checkbox';check.disabled=!['new','changed'].includes(c.kind);check.checked=!check.disabled;check.dataset.id=c.id;label.append(check,document.createTextNode(`${c.kind}: ${c.row.company} · ${c.row.position} / ${c.old?.status||''}${c.kind==='changed'?' → ':''}${c.row.status}`));$('preview').append(label);}message(`${pending.length}개 · ${(payload.limit||'화면에 보이는 항목만 표시합니다.')}`);$('confirm').disabled=!pending.some(c=>['new','changed'].includes(c.kind));}

let renderedJob='';
const platformButtons=[['collectWanted','wanted'],['collectJobkorea','jobkorea'],['collectSaramin','saramin']];
let startingPlatform=false;
for(const [id,platform] of platformButtons)$(id).onclick=async()=>{
 if(startingPlatform||saving)return;
 startingPlatform=true;
 for(const [button] of platformButtons)$(button).disabled=true;
 try{
  $('confirm').disabled=true;pending=[];$('preview').replaceChildren();
  message('지원내역 페이지를 열고 수집을 시작합니다.');
  const response=await navigationMessage({type:'startPlatformNavigation',platform});
  if(response.error)throw Error(response.error);
  message('수집이 끝나면 저장할 항목을 확인하세요. 로그인 오류가 나면 해당 사이트에 로그인한 뒤 다시 실행하세요.');
 }catch(error){message('수집을 시작하지 못했습니다: '+(error.message||String(error)));}
 finally{startingPlatform=false;await refreshNavigation();}
};
async function refreshNavigation(){
 if(!chrome.storage.session)return;
 const {navigationJob:job}=await chrome.storage.session.get('navigationJob');
 for(const [id] of platformButtons)$(id).disabled=startingPlatform||saving||['running','awaitingOverlapDecision','uploading'].includes(job?.status);
 if(!job){$('navigate').disabled=saving;$('stopNavigation').disabled=true;return;}
 const waiting=job.status==='awaitingOverlapDecision';
 const collecting=waiting||job.status==='running';
 $('navigate').disabled=saving||collecting||job.status==='uploading';
 $('scan').disabled=saving||collecting||job.status==='uploading';
 $('stopNavigation').disabled=!collecting;
 if(waiting){
  $('navigationStatus').textContent='기존 지원이력을 발견했습니다. 붙다 웹앱에서 계속하거나 여기에서 수집을 중지하세요.';
  return;
 }
 $('navigationStatus').textContent=job.status==='uploading'?'수집한 지원이력 자동 업로드 중…':job.uploaded?'지원이력 자동 업로드 완료':job.status==='running'?`${job.visited.length}페이지 · ${job.records.length}건 수집 중.${job.detailProgress?' '+job.detailProgress.page+'페이지 공고 링크 '+job.detailProgress.index+'/'+job.detailProgress.total+' 확인 중.':''} 팝업을 닫아도 계속됩니다.`:job.status==='done'?(job.stopReason||`${job.visited.length}페이지 이동 수집 완료`):job.error||'이동 수집을 중지했습니다.';
 if(!saving&&!job.webapp?.autoUpload&&job.status==='done'&&renderedJob!==String(job.updatedAt)){
  if(job.collectionStorageKey&&job.collectionStorageKey!==await currentStorageKey())throw Error('수집을 시작한 계정으로 다시 연결한 뒤 결과를 확인하세요.');
  renderedJob=String(job.updatedAt);pending=[];$('preview').replaceChildren();await showPayload({records:job.records,limit:job.stopReason||job.visited.length+'페이지 이동 수집 완료 · 선택 후 저장하세요.'});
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
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&changes.navigationJob)refreshNavigation().catch(error=>message(error.message));});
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
