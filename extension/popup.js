import {preview,merge,key} from './core.mjs';
const $=id=>document.getElementById(id);let pending=[];let pendingPreserveStatus=false;
const message=s=>$('message').textContent=s;
document.querySelector('h2').append(document.createTextNode(' · v'+chrome.runtime.getManifest().version));
async function existing(){const saved=await chrome.storage.local.get('records');const rows=saved?.records??[];if(!Array.isArray(rows))throw Error('저장 기록 형식이 올바르지 않습니다. 기존 데이터를 보존하고 중단합니다.');return rows;}
$('scan').onclick=async()=>{try{$('confirm').disabled=true;pending=[];$('preview').replaceChildren();$('scan').disabled=true;message('지원 기록 수집 중입니다. 완료될 때까지 팝업을 열어두세요.');const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!Number.isInteger(tab?.id))throw Error('현재 탭을 찾지 못했습니다. 지원내역 목록을 열고 다시 눌러주세요.');const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:extractVisibleApplications,args:[true]});if(result?.error)throw Error(result.error.message||String(result.error));const payload=result?.result;if(payload?.error)throw Error(payload.error);if(!payload||!Array.isArray(payload.records))throw Error('페이지에서 수집 결과를 받지 못했습니다. 확장 버전을 확인하고 사람인 지원내역 목록을 새로고침한 뒤 다시 눌러주세요.');await showPayload(payload);}catch(e){message(e.message||String(e));}finally{$('scan').disabled=false;}};
$('confirm').onclick=async()=>{try{const ids=[...document.querySelectorAll('input:checked')].map(e=>e.dataset.id);const old=await existing();const fresh=preview(old,pending.filter(c=>ids.includes(c.id)&&c.kind!=='duplicate').map(c=>c.row));await chrome.storage.local.set({records:merge(old,fresh)});$('confirm').disabled=true;message('선택한 기록을 로컬 저장했습니다. DB에 동기화 중…');const response=await navigationMessage({type:'syncApproved',records:fresh.filter(c=>c.kind!=='duplicate').map(c=>c.row),preserveStatus:pendingPreserveStatus});if(response?.error)message(response.error);else message('로컬 저장 및 계정 DB 동기화 완료');await refreshSync();}catch(e){message('저장/동기화 확인 필요: '+e.message);}};
$('export').onclick=async()=>{try{const records=await existing();const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,records},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='applications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message);}};
$('clear').onclick=async()=>{if(confirm('확장 프로그램에 저장된 전체 기록을 삭제할까요?')){await chrome.storage.local.remove('records');pending=[];$('preview').replaceChildren();$('confirm').disabled=true;message('삭제했습니다. 웹앱 기록은 별도로 관리됩니다.');}};

async function showPayload(payload){pendingPreserveStatus=payload.statusUnavailable===true;const saved=await existing();const statuses=new Map(saved.map(row=>[key(row),row.status]));const incoming=payload.statusUnavailable?payload.records.map(row=>({...row,status:statuses.get(key(row))||row.status})):payload.records;pending=preview(saved,incoming);for(const c of pending){const label=document.createElement('label');label.className='item';const check=document.createElement('input');check.type='checkbox';check.disabled=!['new','changed'].includes(c.kind);check.checked=!check.disabled;check.dataset.id=c.id;label.append(check,document.createTextNode(`${c.kind}: ${c.row.company} · ${c.row.position} / ${c.old?.status||''}${c.kind==='changed'?' → ':''}${c.row.status}`));$('preview').append(label);}message(`${pending.length}개 · ${(payload.limit||'화면에 보이는 항목만 표시합니다.')}`);$('confirm').disabled=!pending.some(c=>['new','changed'].includes(c.kind));}

let renderedJob='';
async function refreshNavigation(){
 if(!chrome.storage.session)return;
 const {navigationJob:job}=await chrome.storage.session.get('navigationJob');if(!job)return;
 $('navigate').disabled=job.status==='running';$('stopNavigation').disabled=job.status!=='running';
 $('navigationStatus').textContent=job.status==='running'?`${job.visited.length}페이지 · ${job.records.length}건 수집 중. 팝업을 닫아도 계속됩니다.`:job.status==='done'?`${job.visited.length}페이지 이동 수집 완료`:job.error||'이동 수집을 중지했습니다.';
 if(job.status==='done'&&renderedJob!==String(job.updatedAt)){renderedJob=String(job.updatedAt);pending=[];$('preview').replaceChildren();await showPayload({records:job.records,limit:job.visited.length+'페이지 이동 수집 완료 · 선택 후 저장하세요.'});}
}
$('navigate').onclick=async()=>{try{
 $('confirm').disabled=true;pending=[];$('preview').replaceChildren();
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
 if(!Number.isInteger(tab?.id))throw Error('현재 탭을 찾지 못했습니다.');
 $('navigationStatus').textContent='페이지 이동 수집 시작 중…';
 const response=await navigationMessage({type:'startNavigation',tabId:tab.id});
 if(response?.error)throw Error(response.error);await refreshNavigation();
}catch(error){message(error.message||String(error));}};
$('stopNavigation').onclick=async()=>{try{await navigationMessage({type:'stopNavigation'});await refreshNavigation();}catch(error){message(error.message||String(error));}};
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='session'&&changes.navigationJob)refreshNavigation().catch(error=>message(error.message));});
refreshNavigation().catch(error=>message(error.message));

async function navigationMessage(request){
 const manifest=chrome.runtime.getManifest();
 const recovery='chrome://extensions에서 이 확장의 새로고침(↻)을 누르고 팝업을 다시 여세요. 계속 실패하면 확장 상세 정보의 설치 경로가 현재 프로젝트의 extension 폴더인지 확인하고, 오류 항목의 Service worker 등록 오류를 확인해주세요. 기존 확장은 삭제하지 마세요.';
 if(manifest.background?.service_worker!=='background.js')throw Error('현재 설치된 확장에 페이지 이동 수집기가 등록되지 않았습니다. manifest.json을 포함한 전체 파일을 교체해야 합니다. '+recovery);
 try{
   const health=await chrome.runtime.sendMessage({type:'navigationPing'});
   if(!health?.ok||health.version!==manifest.version)throw Error('Receiving end does not exist');
   const response=await chrome.runtime.sendMessage(request);
   if(!response)throw Error('Receiving end does not exist');
   return response;
 }catch(error){
   if(/Receiving end does not exist|Could not establish connection|message port closed|message channel closed|Extension context invalidated/i.test(error.message||String(error)))throw Error('백그라운드 수집기에 연결하지 못했습니다. '+recovery);
   throw error;
 }
}

async function refreshSync(){
 const {syncConnection:connection,syncOutbox:outbox=[],syncState:state}=await chrome.storage.local.get(['syncConnection','syncOutbox','syncState']);
 $('syncStatus').textContent=connection?`${connection.email} · ${connection.origin} · 대기 ${outbox.length}건(배치) · ${state?.message||''}`:'웹앱 로그인 후 계정을 연결하면 승인 저장 시 자동 동기화됩니다.';
}
$('connectSync').onclick=async()=>{try{const response=await navigationMessage({type:'connectSync',origin:$('syncOrigin').value});if(response?.error)throw Error(response.error);await refreshSync();}catch(error){message(error.message||String(error));}};
for(const [id,type] of [['retrySync','retrySync'],['syncSaved','syncSaved']])$(id).onclick=async()=>{try{const response=await navigationMessage({type});if(response?.error)throw Error(response.error);await refreshSync();}catch(error){message(error.message||String(error));}};
if(chrome.storage.onChanged)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&(changes.syncState||changes.syncConnection||changes.syncOutbox))refreshSync().catch(()=>{});});
refreshSync().catch(()=>{});
