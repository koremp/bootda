import {localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey} from './local-records.mjs';
import {preview, merge, key, clean} from './core.mjs';
import {jobplanetCompanyUrl,readJobplanetPage,readJobplanetSearchSelection,readJobplanetReviewCount,jobplanetQueries} from './jobplanet-lookup.js';

// Revoke obsolete grants left by earlier installations without touching records.
async function revokeLegacyHostAccess(){
 if(!chrome.permissions?.getAll||!chrome.permissions?.remove)return;
 const {origins=[]}=await chrome.permissions.getAll();
 const legacy=origins.filter(origin=>/^(?:https?|\*):\/\/(?:job-ledger-psi|jobledger-psi)\.vercel\.app(?:\/|$)/i.test(origin));
 for(const origin of legacy)await chrome.permissions.remove({origins:[origin]});
}
revokeLegacyHostAccess().catch(()=>{});

const jobKey='navigationJob';
const activeCollectionStates=['running','awaitingOverlapDecision','uploading','stopping'];
const collectedCompanyNames=rows=>[...new Set(rows.map(row=>String(row.company||'').normalize('NFKC').trim().toLowerCase()).filter(Boolean))];
const collectedCompanyCount=rows=>collectedCompanyNames(rows).length;
const allowed=url=>{try{const u=new URL(url);return u.protocol==='https:'&&((['www.saramin.co.kr','saramin.co.kr'].includes(u.hostname)&&/^\/zf_user\/persons\/apply-status-list(?:\/page\/\d+)?\/?$/.test(u.pathname))||(['www.wanted.co.kr','wanted.co.kr'].includes(u.hostname)&&/^\/status\/applications\/applied\/?$/.test(u.pathname))||(['www.jobkorea.co.kr','jobkorea.co.kr'].includes(u.hostname)&&/^\/User\/ApplyMng\/?$/i.test(u.pathname)));}catch{return false;}};
const pageId=url=>{const u=new URL(url);return u.pathname.match(/\/page\/(\d+)/)?.[1]||u.searchParams.get('Page')||u.searchParams.get('page')||'1';};
let queue=Promise.resolve();
function serial(work){const result=queue.then(work);queue=result.catch(()=>{});return result;}
async function save(job){
 if(job.stopAtOverlap&&['done','stopped'].includes(job.status))await syncSerial(()=>rememberCollectedRecords(job));
 await chrome.storage.session.set({[jobKey]:job});
 if(job.ownsTab&&['done','stopped'].includes(job.status)){
  try{await chrome.tabs.remove(job.tabId);}catch{}
 }
 if(job.batchId&&['done','error','stopped'].includes(job.status))
  serial(()=>advancePlatformBatch(job)).catch(error=>finishPlatformBatch(error));
}
function distinctRecords(records){return [...new Map(records.map(row=>[key(row),row])).values()];}
async function rememberCollectedRecords(job){
 const storageKey=job.collectionStorageKey;
 const cacheKey=collectedRecordsKey(storageKey);
 const partialKey=partialCollectedRecordsKey(storageKey);
 const saved=await chrome.storage.local.get([cacheKey,partialKey]);
 const cached=saved[cacheKey]??[];
 if(!Array.isArray(cached))throw Error('이전 수집 결과를 확인할 수 없습니다. 기존 데이터를 보존합니다.');
 const partial={...(saved[partialKey]??{})};
 if(job.status==='done')delete partial[job.platform];
 else partial[job.platform]=[...new Set([...(partial[job.platform]||[]),...job.records.map(row=>key(row))])];
 await chrome.storage.local.set({[cacheKey]:distinctRecords([...cached,...job.records]),[partialKey]:partial});
}
async function finishPlatformBatch(error){
 const {platformBatch:batch}=await chrome.storage.session.get('platformBatch');
 if(batch?.status==='running')await chrome.storage.session.set({platformBatch:{...batch,status:'error',error:error.message||String(error),updatedAt:Date.now()}});
}
async function advancePlatformBatch(job){
 const {platformBatch:batch}=await chrome.storage.session.get('platformBatch');
 if(batch?.status!=='running'||batch.id!==job.batchId||batch.index!==job.batchIndex)return;
 const {navigationJob:current}=await chrome.storage.session.get(jobKey);
 if(current?.batchId!==batch.id||current.batchIndex!==batch.index||!['done','error','stopped'].includes(current.status))return;
 const stages=[...batch.stages,{platform:job.platform,status:job.status,records:['done','stopped'].includes(job.status)?job.records:[],plannedTotal:job.plannedTotal??null,stopReason:job.stopReason,error:job.error}];
 const next={...batch,stages,index:batch.index+1,updatedAt:Date.now()};
 if(job.status==='stopped'||next.index===batch.platforms.length){
  await chrome.storage.session.set({platformBatch:{...next,status:job.status==='stopped'?'stopped':'done'}});return;
 }
 await chrome.storage.session.set({platformBatch:next});
 await startNextBatchPlatform(next);
}
async function startNextBatchPlatform(batch){
 try{
  const result=await startPopupPlatform(batch.platforms[batch.index],batch);
  if(result.kick)serial(()=>kickNavigation(result.kick)).catch(error=>serial(()=>fail(error)));
 }catch(error){await finishPlatformBatch(error);}
}
async function kickNavigation(kick){
 const {navigationJob:active}=await chrome.storage.session.get(jobKey);
 if(active?.status!=='running'||active.tabId!==kick.tabId)return;
 if(kick.url===kick.currentUrl){await collect(kick.tabId);return;}
 const tab=await chrome.tabs.update(kick.tabId,{url:kick.url});
 if(tab?.status==='complete'&&tab.url===kick.url)await collect(kick.tabId);
}
async function createCollectionTab(options){
 const tab=await chrome.tabs.create(options);
 try{
  const groupId=await chrome.tabs.group({tabIds:[tab.id]});
  await chrome.tabGroups.update(groupId,{title:'붙다 채용공고 수집중...',color:'green',collapsed:false});
  return {...tab,groupId};
 }catch(error){
  try{await chrome.tabs.remove(tab.id);}catch{}
  throw Error('수집 탭 그룹을 만들지 못했습니다. 확장을 새로고침하고 권한을 확인해주세요. '+(error.message||String(error)));
 }
}
async function fail(error){const {navigationJob:job}=await chrome.storage.session.get(jobKey);if(activeCollectionStates.includes(job?.status))await save({...job,status:'error',error:error.message||String(error),records:[],detailProgress:null});}
async function stopCollection(job){
 const stopReason=job.status==='awaitingOverlapDecision'?'기존 지원이력과 겹치는 항목을 발견해 사용자가 수집을 중지했습니다. 이 플랫폼에서 이번에 확인한 새 이력은 업로드하지 않았습니다.':undefined;
 const records=job.stopAtOverlap?distinctRecords([...job.records,...(job.partialRecords||[])]):[];
 await chrome.storage.session.set({[jobKey]:{...job,status:'stopping'}});
 await save({...job,status:'stopped',stopReason,records,partialRecords:[],detailProgress:null,updatedAt:Date.now()});
 if(job.webapp?.autoUpload&&!job.ownsTab){try{await chrome.tabs.remove(job.tabId);}catch{}}
 if(stopReason&&job.webapp){
  try{
   const tab=await chrome.tabs.update(job.webapp.tabId,{active:true});
   if(Number.isInteger(tab?.windowId))await chrome.windows?.update(tab.windowId,{focused:true});
  }catch{}
 }
 return {ok:true,status:'stopped',stopReason};
}
async function collect(tabId){
 const {navigationJob:job}=await chrome.storage.session.get(jobKey);
 if(job?.status!=='running'||job.tabId!==tabId)return;
 const tab=await chrome.tabs.get(tabId);
 if(tab.status!=='complete')return;
 if(!allowed(tab.url)||new URL(tab.url).origin!==job.origin)throw Error('지원내역 외 페이지로 이동해 수집을 중단했습니다.');
 if(pageId(tab.url)!==pageId(job.expected))throw Error('예상한 페이지와 달라 수집을 중단했습니다.');
 if(job.visited.includes(pageId(tab.url)))return;
 await chrome.scripting.executeScript({target:{tabId},files:['extract.js']});
 const [injection]=await chrome.scripting.executeScript({target:{tabId},func:async()=>waitForApplicationList()});
 const result=injection?.result;
 if(result?.payload?.error)throw Error(result.payload.error);
 const currentPage=result?.actualPage||pageId(tab.url);
 if(Number.isSafeInteger(result?.payload?.plannedTotal)&&result.payload.plannedTotal>=0)job.plannedTotal=result.payload.plannedTotal;
 if(Number.isSafeInteger(result?.payload?.totalApplications)&&result.payload.totalApplications>=0)job.totalApplications=result.payload.totalApplications;
 const {navigationJob:stillRunning}=await chrome.storage.session.get(jobKey);
 if(stillRunning?.status!=='running'||stillRunning.tabId!==tabId)return;
 await save({...job,updatedAt:Date.now()});
 if(job.visited.length&&currentPage!==pageId(tab.url))throw Error('요청한 페이지와 다른 페이지 목록이 반환되었습니다.');
 if(result?.payload?.skipped)throw Error('불완전한 지원 기록 '+result.payload.skipped+'건을 발견했습니다. 현재 페이지를 확인하세요.');
 const wanted=['www.wanted.co.kr','wanted.co.kr'].includes(new URL(tab.url).hostname);
 let rows=result?.payload?.records;
 if(!rows?.length&&!(wanted&&job.visited.length&&Array.isArray(rows)))throw Error('지원 기록을 읽지 못했습니다.');
 let stopAtOverlap=false;
 if(job.stopAtOverlap){
  if(localRecordsKey((await chrome.storage.local.get('syncConnection')).syncConnection)!==job.collectionStorageKey)throw Error('연결 계정이 변경되어 수집을 중단했습니다. 다시 실행해주세요.');
  const ids=new Set(job.existingIds),fallbacks=new Set(job.existingFallbackKeys);
  const index=rows.findIndex(row=>ids.has(clean(row.applicationId))||fallbacks.has(key({...row,applicationId:''})));
  if(index>=0){
   rows=rows.slice(0,index);stopAtOverlap=true;
   job.stopReason='기존 지원이력을 만나 수집을 마쳤습니다. 새 기록만 확인 후 저장하세요.';
  }
  const seenIds=new Set(job.seenIds),seenFallbacks=new Set(job.seenFallbackKeys);
  rows=rows.filter(row=>!seenIds.has(clean(row.applicationId))&&!seenFallbacks.has(key({...row,applicationId:''})));
 }else if(job.existingIds){
  rows=[...rows].sort((a,b)=>(b.appliedAt||'').localeCompare(a.appliedAt||''));
  if(rows[0]?.appliedAt&&job.oldestDate&&rows[0].appliedAt>job.oldestDate)
   throw Error('지원일 최신순으로 페이지가 이어지지 않아 수집을 중단했습니다. 플랫폼 지원내역의 정렬을 확인해주세요.');
  const existing=new Set(job.existingIds);
  const overlap=new Set(job.overlapIds);
  rows=rows.filter(row=>{
   const id=clean(row.applicationId);
   if(!id||!existing.has(id))return true;
   overlap.add(id);
   return false;
  });
  job.overlapIds=[...overlap];
  if(overlap.size&&!job.skipOverlap){
   await save({...job,status:'awaitingOverlapDecision',updatedAt:Date.now()});
   return;
  }
  job.oldestDate=result.payload.records.reduce((oldest,row)=>row.appliedAt&&(!oldest||row.appliedAt<oldest)?row.appliedAt:oldest,job.oldestDate);
 }
 if(wanted&&result?.payload?.records?.length){
  const fingerprint=JSON.stringify(result.payload.records.map(row=>row.applicationId).sort());
  if((job.fingerprints||[]).includes(fingerprint))throw Error('이전과 같은 원티드 페이지가 반환되어 수집을 중단했습니다.');
  job.fingerprints=[...(job.fingerprints||[]),fingerprint];
 }
 if(wanted&&result.payload.source==='wanted'){
  for(let index=0;index<rows.length;index++){
   const row=rows[index];
   const current=await chrome.storage.session.get(jobKey);
   if(current.navigationJob?.status!=='running')return;
   await save({...job,partialRecords:rows.slice(0,index),updatedAt:Date.now(),detailProgress:{page:currentPage,index,total:rows.length,companies:collectedCompanyCount([...job.records,...rows]),companyNames:collectedCompanyNames([...job.records,...rows])}});
   const [detail]=await chrome.scripting.executeScript({target:{tabId},func:async id=>enrichWantedApplication(id),args:[row.applicationId]});
   const latest=await chrome.storage.session.get(jobKey);
   if(latest.navigationJob?.status!=='running')return;
   if(detail?.result?.error)throw Error(row.company+': '+detail.result.error);
   if(detail?.result?.applicationId!==row.applicationId)throw Error('공고 링크 수집 결과의 지원 기록이 일치하지 않습니다.');
   let posting;try{posting=new URL(detail.result.url);}catch{throw Error('공고 링크 수집 결과가 없습니다.');}
   if(posting.protocol!=='https:'||!['www.wanted.co.kr','wanted.co.kr'].includes(posting.hostname)||posting.port||posting.username||posting.password||!/^\/wd\/\d+\/?$/.test(posting.pathname))throw Error('허용되지 않은 원티드 공고 링크입니다.');
   row.url='https://www.wanted.co.kr'+posting.pathname.replace(/\/$/,'');
   await save({...job,partialRecords:rows.slice(0,index+1),updatedAt:Date.now(),detailProgress:{page:currentPage,index:index+1,total:rows.length,companies:collectedCompanyCount([...job.records,...rows]),companyNames:collectedCompanyNames([...job.records,...rows])}});
  }
 }
 const records=new Map(job.records.map(row=>[row.applicationId,row]));
 for(const row of rows)if(!records.has(row.applicationId))records.set(row.applicationId,row);
 const visited=[...job.visited,currentPage],pending=stopAtOverlap?[]:[...job.pending];
 for(const link of stopAtOverlap?[]:result.links||[])if(allowed(link)&&new URL(link).origin===job.origin&&!visited.includes(pageId(link))&&!pending.some(url=>pageId(url)===pageId(link)))pending.push(link);
 if(job.existingIds)pending.sort((a,b)=>Number(pageId(a))-Number(pageId(b)));
 const next=pending.shift();
 if(next&&visited.length>=100)throw Error('100페이지 제한입니다. 조회 기간을 나눠주세요.');
 const updated={...job,detailProgress:null,partialRecords:[],records:[...records.values()],visited,pending,expected:next||tab.url,status:next?'running':job.webapp?.autoUpload?'uploading':'done',updatedAt:Date.now()};
 const {navigationJob:latestJob}=await chrome.storage.session.get(jobKey);
 if(latestJob?.status!=='running'||latestJob.tabId!==tabId)return;
 await save(updated);
 if(!next&&job.webapp?.autoUpload)await uploadCollectedApplications(updated);
 if(next)await chrome.tabs.update(tabId,{url:next});
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(sender.id!==chrome.runtime.id)return;
 if(message.type==='applicationCollectionPing'){const origin=new URL(sender.tab?.url||'about:blank').origin;respond(syncOrigins.includes(origin)?{ok:true,autoUpload:true,incremental:true,version:chrome.runtime.getManifest().version}:{error:'붙다 웹앱에서 시작해주세요.'});return;}
 if(['startApplicationCollection','applicationCollectionStatus','stopApplicationCollection','continueApplicationCollection'].includes(message.type)){
  const work=()=>handleApplicationCollection(message,sender);
  (['startApplicationCollection','continueApplicationCollection'].includes(message.type)?serial(work):work()).then(respond,error=>respond({error:error.message||String(error)}));return true;
 }
 if(message.type==='jobplanetBridgePing'){
  const origin=new URL(sender.tab?.url||'about:blank').origin;respond(syncOrigins.includes(origin)?{ok:true,version:chrome.runtime.getManifest().version}:{error:'허용되지 않은 페이지입니다.'});return;
 }
 if(message.type==='lookupJobplanet'){
  lookupWithSession(message,sender).then(respond,error=>respond({error:error.message||String(error)}));return true;
 }
 if(message.type==='extensionLogin'){
  if(sender.tab){respond({error:'확장 팝업에서 로그인해주세요.'});return;}
  extensionLogin(message.origin).then(respond,error=>respond({error:error.message||String(error)}));return true;
 }
 if(['saveApproved','connectSync','checkSyncAccount','disconnectSync','syncApproved','retrySync','syncSaved'].includes(message.type)){syncSerial(()=>handleSyncMessage(message)).then(respond,error=>respond({error:error.message||String(error)}));return true;}
 if(['startJobplanetLink','jobplanetLinkContext','revealJobplanetSelection','linkJobplanetCompany','confirmJobplanetMissing','cancelJobplanetSelection','selectJobplanetSearchCompany'].includes(message.type)){syncSerial(()=>handleCompanyLink(message,sender)).then(respond,error=>respond({error:error.message||String(error)}));return true;}
 if(message.type==='navigationPing'){respond({ok:true,version:chrome.runtime.getManifest().version});return;}
 if(message.type==='stopNavigation'){
  (async()=>{
   const {platformBatch:batch}=await chrome.storage.session.get('platformBatch');
   if(batch?.status==='running')await chrome.storage.session.set({platformBatch:{...batch,status:'stopping',updatedAt:Date.now()}});
   const {navigationJob:job}=await chrome.storage.session.get(jobKey);
   const result=['running','awaitingOverlapDecision'].includes(job?.status)?await stopCollection(job):{ok:true};
   const {platformBatch:latestBatch,navigationJob:latestJob}=await chrome.storage.session.get(['platformBatch',jobKey]);
   if(latestBatch?.status==='stopping'){
    const stages=[...latestBatch.stages];
    if(latestJob?.batchId===latestBatch.id&&latestJob.batchIndex===stages.length&&['done','stopped'].includes(latestJob.status))stages.push({platform:latestJob.platform,status:latestJob.status,records:latestJob.records,plannedTotal:latestJob.plannedTotal??null,stopReason:latestJob.stopReason});
    await chrome.storage.session.set({platformBatch:{...latestBatch,stages,status:'stopped',updatedAt:Date.now()}});
   }
   return result;
  })().then(respond,error=>respond({error:error.message||String(error)}));return true;
 }
 if(message.type!=='startNavigation'&&message.type!=='startPlatformNavigation'&&message.type!=='startPlatformBatch')return;
 serial(async()=>{
   const {navigationJob:old}=await chrome.storage.session.get(jobKey);
   if(activeCollectionStates.includes(old?.status))throw Error('이미 수집 중입니다. 먼저 중지하세요.');
   const {platformBatch:activeBatch}=await chrome.storage.session.get('platformBatch');
   if(activeBatch?.status==='running')throw Error('선택한 사이트를 수집 중입니다. 먼저 중지하세요.');
   if(message.type==='startPlatformBatch'){
    if(sender.tab)throw Error('확장 팝업에서 시작해주세요.');
    if(!Array.isArray(message.platforms)||!message.platforms.length||message.platforms.length>3||message.platforms.some(platform=>!Object.hasOwn(applicationPages,platform)))throw Error('수집할 사이트를 선택해주세요.');
    const connection=(await chrome.storage.local.get('syncConnection')).syncConnection;
    const batch={id:crypto.randomUUID(),platforms:[...new Set(message.platforms)],index:0,stages:[],status:'running',collectionStorageKey:localRecordsKey(connection),updatedAt:Date.now()};
    await chrome.storage.session.set({platformBatch:batch});
    await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
    await startNextBatchPlatform(batch);
    return {ok:true};
   }
   if(message.type==='startPlatformNavigation'){
    if(sender.tab)throw Error('확장 팝업에서 시작해주세요.');
    return startPopupPlatform(message.platform);
   }
   const tab=await chrome.tabs.get(message.tabId);
   if(!allowed(tab.url))throw Error('사람인·잡코리아·원티드 지원 현황에서 실행하세요.');
   if(['www.wanted.co.kr','wanted.co.kr'].includes(new URL(tab.url).hostname)){
    const first=new URL(tab.url);first.searchParams.set('page','1');first.searchParams.set('offset','0');first.searchParams.set('limit',first.searchParams.get('limit')||'10');
    await save({status:'running',tabId:tab.id,origin:first.origin,expected:first.href,records:[],visited:[],pending:[],updatedAt:Date.now()});
    await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
    return {ok:true,kick:{tabId:tab.id,url:first.href,currentUrl:tab.url}};
   }
   await save({status:'running',tabId:tab.id,origin:new URL(tab.url).origin,expected:tab.url,records:[],visited:[],pending:[],updatedAt:Date.now()});
   await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
   await collect(tab.id);return {ok:true};
 }).then(result=>{
  const {kick,...response}=result;respond(response);
  if(kick)serial(()=>kickNavigation(kick)).catch(error=>serial(()=>fail(error)));
 },error=>serial(()=>fail(error)).then(()=>respond({error:error.message||String(error)})));
 return true;
});
chrome.tabs.onUpdated.addListener((tabId,change)=>{if(change.status==='complete')syncSerial(()=>processOutbox()).catch(()=>{});if(change.status==='complete')serial(()=>collect(tabId)).catch(error=>serial(()=>fail(error)));});
chrome.tabs.onRemoved.addListener(tabId=>serial(async()=>{const {navigationJob:job}=await chrome.storage.session.get(jobKey);if(job?.webapp?.tabId===tabId&&job.status==='awaitingOverlapDecision'){await save({...job,status:'stopped',records:[],detailProgress:null});try{await chrome.tabs.remove(job.tabId);}catch{}return;}if(['running','awaitingOverlapDecision'].includes(job?.status)&&job.tabId===tabId)await fail(Error('수집 탭이 닫혔습니다.'));}));
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name==='syncRetry')syncSerial(()=>processOutbox()).catch(()=>{});if(alarm.name==='navigationWatchdog')serial(async()=>{
 const {navigationJob:job,platformBatch:batch}=await chrome.storage.session.get([jobKey,'platformBatch']);
 if(batch?.status==='running'){
  if(job?.batchId!==batch.id||job.batchIndex!==batch.index){await startNextBatchPlatform(batch);return;}
  if(['done','error','stopped'].includes(job.status)){await advancePlatformBatch(job);return;}
 }
 if(job?.status==='uploading'&&job.webapp?.autoUpload){await uploadCollectedApplications(job);return;}
 if(job?.status!=='running'){await chrome.alarms.clear(alarm.name);return;}
 if(Date.now()-job.updatedAt>90000)throw Error('페이지 이동 시간이 초과되었습니다. 다시 실행하세요.');
 const tab=await chrome.tabs.get(job.tabId);if(tab.status==='complete')await collect(job.tabId);
}).catch(error=>serial(()=>fail(error)));});

// Auth tokens stay in app cookies. New connections use host-permitted requests;
// legacy connections retain their same-origin web-app tab transport.
const syncOrigins=['https://bootda.my','http://127.0.0.1:3000','http://localhost:3000'];
// Manifest scripts do not reconnect tabs that were open before an update.
chrome.runtime.onInstalled?.addListener(async () => {
 const tabs=await chrome.tabs.query({url:syncOrigins.map(origin=>origin+'/*')});
 await Promise.allSettled(tabs.filter(tab=>{
  try{return Number.isInteger(tab.id)&&syncOrigins.includes(new URL(tab.url).origin);}catch{return false;}
 }).map(tab=>chrome.scripting.executeScript({target:{tabId:tab.id},files:['jobplanet-webapp.js']})));
});
const applicationPages={wanted:'https://www.wanted.co.kr/status/applications/applied?page=1&offset=0&limit=10',jobkorea:'https://www.jobkorea.co.kr/User/ApplyMng',saramin:'https://www.saramin.co.kr/zf_user/persons/apply-status-list?order_type=apply_reg'};
async function startPopupPlatform(platform,batch){
 if(!Object.hasOwn(applicationPages,platform))throw Error('지원하지 않는 플랫폼입니다.');
 const {syncConnection:connection}=await chrome.storage.local.get('syncConnection');
 const collectionStorageKey=localRecordsKey(connection);
 if(batch&&batch.collectionStorageKey!==collectionStorageKey)throw Error('연결 계정이 변경되어 수집을 중단했습니다.');
 const saved=await chrome.storage.local.get(collectionStorageKey);
 let existing=saved[collectionStorageKey]??[];
 if(!Array.isArray(existing))throw Error('저장 기록 형식을 확인해주세요. 기존 기록은 유지됩니다.');
 const cacheKey=collectedRecordsKey(collectionStorageKey);
 const cached=(await chrome.storage.local.get(cacheKey))[cacheKey]??[];
 if(!Array.isArray(cached))throw Error('이전 수집 결과를 확인할 수 없습니다. 기존 데이터를 보존합니다.');
 existing=[...existing,...cached];
 if(connection){
  const account=await appRequest(connection,'/api/applications');
  if(account.userId!==connection.userId||!Array.isArray(account.records))throw Error('연결 계정을 확인하지 못했습니다. 계정을 다시 연결해주세요.');
  existing=[...existing,...account.records];
 }
 if(localRecordsKey((await chrome.storage.local.get('syncConnection')).syncConnection)!==collectionStorageKey)throw Error('연결 계정이 변경되었습니다. 다시 실행해주세요.');
 if(batch){
  const {platformBatch:current}=await chrome.storage.session.get('platformBatch');
  if(current?.id!==batch.id||current.status!=='running'||current.index!==batch.index)return {ok:true};
 }
 const platformRecords=existing.filter(row=>row.source===platform);
 const partialKey=partialCollectedRecordsKey(collectionStorageKey);
 const partial=(await chrome.storage.local.get(partialKey))[partialKey]??{};
 const partialKeys=new Set(partial[platform]||[]);
 const completedRecords=platformRecords.filter(row=>!partialKeys.has(key(row)));
 const existingIds=completedRecords.map(row=>clean(row.applicationId)).filter(Boolean);
 const existingFallbackKeys=completedRecords.filter(row=>!clean(row.applicationId)).map(row=>key({...row,applicationId:''}));
 const seenIds=platformRecords.map(row=>clean(row.applicationId)).filter(Boolean);
 const seenFallbackKeys=platformRecords.filter(row=>!clean(row.applicationId)).map(row=>key({...row,applicationId:''}));
 const url=applicationPages[platform];
 const tab=await createCollectionTab({url,active:false});
 if(batch){
  const {platformBatch:current}=await chrome.storage.session.get('platformBatch');
  if(current?.id!==batch.id||current.status!=='running'){try{await chrome.tabs.remove(tab.id);}catch{}return {ok:true};}
 }
 await save({status:'running',platform,tabId:tab.id,ownsTab:true,origin:new URL(url).origin,expected:url,records:[],visited:[],pending:[],stopAtOverlap:true,collectionStorageKey,existingIds,existingFallbackKeys,seenIds,seenFallbackKeys,...(batch?{batchId:batch.id,batchIndex:batch.index}:{}),updatedAt:Date.now()});
 await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
 return {ok:true,kick:{tabId:tab.id,url,currentUrl:tab.status==='complete'?url:''}};
}
async function handleApplicationCollection(message,sender){
 const origin=new URL(sender.tab?.url||'about:blank').origin;
 if(!syncOrigins.includes(origin)||!Number.isInteger(sender.tab?.id))throw Error('붙다 웹앱에서 시작해주세요.');
 const {navigationJob:job}=await chrome.storage.session.get(jobKey);
 if(message.type==='startApplicationCollection'){
  if(!Object.hasOwn(applicationPages,message.platform))throw Error('지원하지 않는 플랫폼입니다.');
  const {platformBatch:batch}=await chrome.storage.session.get('platformBatch');
  if(batch?.status==='running')throw Error('확장에서 선택한 사이트를 수집 중입니다. 먼저 중지해주세요.');
  if(activeCollectionStates.includes(job?.status))throw Error('이미 수집 중입니다. 기존 수집을 완료하거나 확장에서 중지해주세요.');
  const incremental=message.incremental===true;
  const account=await appRequest({origin,tabId:sender.tab.id},incremental?'/api/applications':'/api/account');
  if(!account.userId||account.userId!==message.userId)throw Error('로그인 계정이 변경되었습니다. 새로고침해주세요.');
  const autoUpload=message.autoUpload===true;
  if(typeof message.requestId!=='string'||!message.requestId||(autoUpload&&!/^[0-9a-f-]{36}$/i.test(message.requestId)))throw Error('웹앱을 새로고침해주세요.');
  const existingIds=incremental?[...new Set(account.records.filter(row=>row.source===message.platform).map(row=>clean(row.applicationId)).filter(Boolean))]:null;
  const url=applicationPages[message.platform];
  const tab=await createCollectionTab({url,active:!autoUpload});
  await save({status:'running',tabId:tab.id,ownsTab:true,origin:new URL(url).origin,expected:url,records:[],visited:[],pending:[],existingIds,overlapIds:[],updatedAt:Date.now(),webapp:{origin,tabId:sender.tab.id,userId:account.userId,requestId:message.requestId,autoUpload}});
  await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
  if(tab.status==='complete')serial(()=>collect(tab.id)).catch(error=>serial(()=>fail(error)));
  return {ok:true,autoUpload};
 }
 if(!job?.webapp||job.webapp.origin!==origin||job.webapp.tabId!==sender.tab.id||job.webapp.userId!==message.userId||job.webapp.requestId!==message.requestId)throw Error('현재 계정에서 시작한 수집을 찾지 못했습니다. 다시 시작해주세요.');
 if(message.type==='continueApplicationCollection'){
  if(job.status!=='awaitingOverlapDecision')throw Error('중복 확인 대기 중인 수집이 없습니다.');
  await save({...job,status:'running',skipOverlap:true,updatedAt:Date.now()});
  await chrome.alarms.create('navigationWatchdog',{periodInMinutes:1});
  serial(()=>collect(job.tabId)).catch(error=>serial(()=>fail(error)));
  return {ok:true,status:'running'};
 }
 if(message.type==='stopApplicationCollection'&&['running','awaitingOverlapDecision'].includes(job.status)){
  return stopCollection(job);
 }
 const overlapCount=job.overlapIds?.length??0;
 return {ok:true,status:job.status,pages:job.visited.length,count:job.records.length,overlapCount,stopReason:job.stopReason,plannedTotal:job.plannedTotal??null,totalApplications:job.totalApplications??null,processed:job.records.length+(job.detailProgress?.index??0)+overlapCount,companies:job.detailProgress?.companies??collectedCompanyCount(job.records),companyNames:job.detailProgress?.companyNames??collectedCompanyNames(job.records),updatedAt:job.updatedAt,records:job.status==='done'&&!job.webapp.autoUpload?job.records:undefined,uploaded:job.uploaded===true,detailProgress:job.detailProgress,error:job.error};
}
async function uploadCollectedApplications(job){
 await save({...job,status:'uploading',updatedAt:Date.now()});
 try{
  if((!job.records.length&&!job.overlapIds?.length)||job.records.length>5000)throw Error('업로드할 지원이력은 1~5,000건이어야 합니다.');
  if(job.records.length){
   const result=await appRequest({origin:job.webapp.origin,tabId:job.webapp.tabId},'/api/applications',{mode:'import',records:job.records,expectedUserId:job.webapp.userId,fromExtension:true,preserveStatus:false,batchId:job.webapp.requestId});
   if(result.userId!==job.webapp.userId)throw Error('업로드 계정을 확인하지 못했습니다.');
  }
  await save({...job,status:'done',uploaded:true,updatedAt:Date.now()});
  if(!job.ownsTab){try{await chrome.tabs.remove(job.tabId);}catch{}}
 }catch(error){
  const uploadFailures=(job.uploadFailures||0)+1;
  const retry=error.retryable===true&&uploadFailures<3;
  await save({...job,uploadFailures,status:retry?'uploading':'error',uploaded:false,error:retry?undefined:'자동 업로드 실패: '+(error.message||String(error)),updatedAt:Date.now()});
 }
}
let syncQueue=Promise.resolve();
function syncSerial(work){const next=syncQueue.then(work);syncQueue=next.catch(()=>{});return next;}
async function appRequest(connection,path,body){
 if(connection.transport==='direct'){
  if(!syncOrigins.includes(connection.origin)||!['/api/account','/api/applications'].includes(path))throw Error('허용되지 않은 확장 요청입니다.');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch(connection.origin+(body&&path==='/api/applications'?'/api/extension/applications':path),{
    method:body?'POST':'GET',credentials:'include',cache:'no-store',redirect:'error',signal:controller.signal,
    headers:body?{'Content-Type':'application/json','X-Boot-Da':'1'}:{},body:body?JSON.stringify(body):undefined,
   });
   const data=await response.json();
   if(!response.ok)throw Error(response.status===401?'로그인이 만료되었습니다. 확장에서 다시 로그인하세요.':data.error||'확장 동기화 요청 실패');
   return data;
  }finally{clearTimeout(timer);}
 }
 const tabs=await chrome.tabs.query({url:connection.origin+'/*'});
 const tab=tabs.find(tab=>{try{return (connection.tabId===undefined||tab.id===connection.tabId)&&new URL(tab.url).origin===connection.origin;}catch{return false;}});
 if(!tab)throw Error('연결한 웹앱 탭을 열고 로그인하세요. 저장한 내역은 전송 대기 중입니다.');
 const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:async(path,body)=>{
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json','X-Boot-Da':'1'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});
   const data=await response.json();
   if(!response.ok)return {error:data.error||'웹앱 요청 실패',status:response.status};
   if(body)window.dispatchEvent(new Event('boot-da-synced'));
   return data;
  }catch(error){return {error:'웹앱 연결 실패: '+(error.message||String(error)),status:0};}finally{clearTimeout(timer);}
 },args:[path,body||null]});
 if(!result?.result)throw Error('웹앱 응답이 없습니다. 확장과 웹앱을 새로고침하세요.');
 if(result.result.error){
  const {status}=result.result;
  throw Object.assign(Error(result.result.error),{retryable:status===0||status===429||status>=500});
 }
 return result.result;
}
let loginRunning=false;
async function extensionLogin(origin){
 if(!syncOrigins.includes(origin))throw Error('허용되지 않은 웹앱 주소입니다.');
 if(loginRunning)throw Error('이미 로그인 중입니다. 구글 인증 창을 확인해주세요.');
 if(!chrome.identity?.launchWebAuthFlow)throw Error('확장을 새로고침하고 identity 권한을 확인해주세요.');
 loginRunning=true;
 try{
  await chrome.storage.local.set({extensionAuthState:{status:'running',at:Date.now(),message:'구글 인증 창에서 로그인해주세요.'}});
  const state=crypto.randomUUID();
  const returnUrl=chrome.identity.getRedirectURL('callback');
  const start=new URL('/auth/extension',origin);
  start.searchParams.set('return_url',returnUrl);start.searchParams.set('state',state);
  const result=await chrome.identity.launchWebAuthFlow({url:start.href,interactive:true});
  if(!result)throw Error('로그인이 취소되었습니다.');
  const callback=new URL(result),expected=new URL(returnUrl);
  if(callback.origin!==expected.origin||callback.pathname!==expected.pathname||callback.searchParams.get('state')!==state)throw Error('로그인 응답을 확인할 수 없습니다. 다시 시도해주세요.');
  if(callback.searchParams.get('ok')!=='1')throw Error('로그인을 완료하지 못했습니다. 잠시 후 다시 시도해주세요.');
  const account=await appRequest({origin,transport:'direct'},'/api/account');
  if(!account.userId)throw Error('로그인 계정을 확인하지 못했습니다. 쿠키 허용 설정을 확인해주세요.');
  const response=await syncSerial(()=>handleSyncMessage({type:'connectSync',origin,transport:'direct',expectedUserId:account.userId}));
  await chrome.storage.local.set({extensionAuthState:{status:'done',at:Date.now(),message:'로그인 및 계정 연결 완료'}});
  return response;
 }catch(error){
  await chrome.storage.local.set({extensionAuthState:{status:'error',at:Date.now(),message:error.message||String(error)}});throw error;
 }finally{loginRunning=false;}
}
async function processOutbox(){
 const {syncConnection:connection,syncOutbox:outbox=[]}=await chrome.storage.local.get(['syncConnection','syncOutbox']);
 if(!connection||!Array.isArray(outbox)||!outbox.length)return {ok:true};
 if(!syncOrigins.includes(connection.origin))throw Error('허용되지 않은 웹앱 주소입니다.');
 let remaining=[...outbox],lastResult;
 for(const job of outbox){
  if(job.userId!==connection.userId||job.origin!==connection.origin)continue;
  try{
   // The server independently checks expectedUserId against its verified cookie.
   const response=await appRequest(connection,'/api/applications',{mode:'import',records:job.records,expectedUserId:job.userId,fromExtension:true,batchId:job.id,preserveStatus:job.preserveStatus});
   if(response.userId!==job.userId)throw Error('계정 확인에 실패했습니다. 전송 내역은 대기 상태로 유지합니다.');
   lastResult=response.result;
   remaining=remaining.filter(item=>item.id!==job.id);
   await chrome.storage.local.set({syncOutbox:remaining,syncState:{message:'DB 동기화 완료'+(lastResult?.conflicts?' · 직접 수정한 상태 '+lastResult.conflicts+'건 유지':''),at:Date.now()}});
  }catch(error){await chrome.storage.local.set({syncState:{message:error.message||String(error),at:Date.now()}});return {error:error.message||String(error),queued:true};}
 }
 return {ok:true,result:lastResult};
}
async function handleSyncMessage(message){
 if(message.type==='saveApproved'){
  const {syncConnection:connection,syncOutbox:outbox=[]}=await chrome.storage.local.get(['syncConnection','syncOutbox']);
   const storageKey=localRecordsKey(connection);
   if(message.storageKey!==undefined && message.storageKey!==storageKey)throw Error('연결 계정이 변경되었습니다. 다시 수집해주세요.');
   const {[storageKey]:saved=[]}=await chrome.storage.local.get(storageKey);
  if(!Array.isArray(saved))throw Error('저장 기록 형식이 올바르지 않습니다. 기존 데이터를 보존하고 중단합니다.');
  if(!Array.isArray(message.records)||!message.records.length||message.records.length>5000)throw Error('저장할 기록은 1~5,000건이어야 합니다.');
  const statuses=new Map(saved.map(row=>[key(row),row.status]));
  const incoming=message.preserveStatus?message.records.map(row=>({...row,status:statuses.get(key(row))||row.status})):message.records;
  const changes=preview(saved,incoming);
  const records=changes.filter(c=>c.kind!=='duplicate').map(c=>c.row);
  const cacheKey=collectedRecordsKey(storageKey);
  const cached=(await chrome.storage.local.get(cacheKey))[cacheKey]??[];
  if(!Array.isArray(cached))throw Error('이전 수집 결과를 확인할 수 없습니다. 기존 데이터를 보존합니다.');
  const approvedKeys=new Set(records.map(row=>key(row)));
  const updates={[storageKey]:merge(saved,changes),[cacheKey]:cached.filter(row=>!approvedKeys.has(key(row)))};
  if(connection){
   if(!syncOrigins.includes(connection.origin)||!connection.userId)throw Error('연결 계정을 다시 확인해주세요.');
   if(!Array.isArray(outbox)||outbox.length>=100)throw Error('전송 대기 목록을 확인하고 재시도하세요.');
   if(new TextEncoder().encode(JSON.stringify(records)).byteLength>1800000)throw Error('전송 데이터가 너무 큽니다. 나눠 저장하세요.');
   updates.syncOutbox=[...outbox,{id:crypto.randomUUID(),userId:connection.userId,origin:connection.origin,records,preserveStatus:message.preserveStatus===true}];
   updates.syncState={message:'로컬 저장 완료 · DB 전송 대기 중',at:Date.now()};
  }
  // Commit local records and their approved delivery together before network I/O.
  await chrome.storage.local.set(updates);
  if(!connection)return {ok:true,localOnly:true};
  try{await chrome.alarms.create('syncRetry',{periodInMinutes:1});return {...await processOutbox(),saved:true};}
  catch(error){return {error:error.message||String(error),saved:true,queued:true};}
 }
 if(message.type==='checkSyncAccount'){
  if(!syncOrigins.includes(message.origin))throw Error('허용되지 않은 웹앱 주소입니다.');
  const account=await appRequest({origin:message.origin,transport:message.transport==='direct'?'direct':undefined},'/api/account');
  if(!account.userId)throw Error('웹앱에 로그인하세요.');
  return {ok:true,userId:account.userId,email:account.email};
 }
 if(message.type==='disconnectSync'){
  await chrome.storage.local.remove('syncConnection');
  await chrome.storage.local.set({syncState:{message:'계정 연결 해제됨 · 저장 기록과 전송 대기 내역은 보존됩니다.',at:Date.now()}});
  return {ok:true};
 }

 if(message.type==='connectSync'){
  if(!syncOrigins.includes(message.origin))throw Error('허용되지 않은 웹앱 주소입니다.');
  const account=await appRequest({origin:message.origin,transport:message.transport==='direct'?'direct':undefined},'/api/account');
  if(!account.userId)throw Error('웹앱에 로그인하세요.');
  if(message.expectedUserId&&message.expectedUserId!==account.userId)throw Error('로그인 계정이 변경되었습니다. 다시 확인해주세요.');
  // Only an explicit connection to the same verified production DB may rebind
  // previously approved batches. Keep batch IDs for server-side idempotency.
  let migrated=0;
  if(message.origin==='https://bootda.my'&&account.databaseUrl==='https://rqsibkflmxdsynxwqdvi.supabase.co'){
   const destinationKey=localRecordsKey({origin:message.origin,userId:account.userId});
   const legacyKeys=['https://boot-da.vercel.app','https://job-ledger-psi.vercel.app'].map(origin=>localRecordsKey({origin,userId:account.userId}));
   const stored=await chrome.storage.local.get([destinationKey,...legacyKeys]);
   const currentRecords=stored[destinationKey]||[];
   if(!Array.isArray(currentRecords)||legacyKeys.some(key=>stored[key]!==undefined&&!Array.isArray(stored[key])))throw Error('Invalid local records; reconnect after restoring the data.');
   // Keep destination edits on conflicts and retain the old copies as a backup.
   const combined=new Map(currentRecords.map(row=>[key(row),row]));
   for(const legacyKey of legacyKeys)for(const row of stored[legacyKey]||[])if(!combined.has(key(row)))combined.set(key(row),row);
   await chrome.storage.local.set({[destinationKey]:[...combined.values()]});
   const {syncOutbox:jobs=[]}=await chrome.storage.local.get('syncOutbox');
   if(!Array.isArray(jobs))throw Error('전송 대기 목록을 확인해주세요.');
   const updated=jobs.map(job=>{
    if(!['https://boot-da.vercel.app','https://job-ledger-psi.vercel.app'].includes(job.origin)||job.userId!==account.userId)return job;
    migrated++;return {...job,origin:message.origin};
   });
   if(migrated)await chrome.storage.local.set({syncOutbox:updated});
  }
  await chrome.storage.local.set({syncConnection:{origin:message.origin,userId:account.userId,email:account.email,...(message.transport==='direct'?{transport:'direct'}:{})},syncState:{message:'계정 연결됨 · 다음 승인 저장부터 자동 동기화됩니다.',at:Date.now()}});
  await chrome.alarms.create('syncRetry',{periodInMinutes:1});
  await processOutbox();return {ok:true,migrated};
 }
 if(message.type==='retrySync')return processOutbox();
 const {syncConnection:connection,syncOutbox:outbox=[]}=await chrome.storage.local.get(['syncConnection','syncOutbox']);
 if(message.expectedOrigin&&connection?.origin!==message.expectedOrigin)throw Error('연결 주소가 변경되었습니다. 다시 확인해주세요.');
 if(message.expectedUserId&&connection?.userId!==message.expectedUserId)throw Error('연결 계정이 변경되었습니다. 다시 확인해주세요.');
 if(!connection)throw Error('로컬 저장됨. 자동 동기화를 사용하려면 웹앱 계정을 먼저 연결하세요.');
 const storageKey=localRecordsKey(connection);
 const records=message.type==='syncSaved'?(await chrome.storage.local.get(storageKey))[storageKey]:message.records;
 if(!Array.isArray(records)||!records.length||records.length>5000)throw Error('동기화할 기록은 1~5,000건이어야 합니다.');
 if(!Array.isArray(outbox)||outbox.length>=100)throw Error('전송 대기 목록을 확인하고 재시도하세요.');
 if(new TextEncoder().encode(JSON.stringify(records)).byteLength>1800000)throw Error('전송 데이터가 너무 큽니다. JSON으로 나눠 가져오세요.');
 const job={id:crypto.randomUUID(),userId:connection.userId,origin:connection.origin,records,preserveStatus:message.type==='syncSaved'||message.preserveStatus===true};
 await chrome.storage.local.set({syncOutbox:[...outbox,job],syncState:{message:'DB 전송 대기 중',at:Date.now()}});
 await chrome.alarms.create('syncRetry',{periodInMinutes:1});
 return processOutbox();
}

if(chrome.runtime.onStartup)chrome.runtime.onStartup.addListener(()=>syncSerial(async()=>{const {syncOutbox:jobs=[]}=await chrome.storage.local.get('syncOutbox');if(jobs.length)await chrome.alarms.create('syncRetry',{periodInMinutes:1});return processOutbox();}).catch(()=>{}));

function cleanPostingLinks(postings){
 const seen=new Set();
 return (Array.isArray(postings)?postings:[]).slice(0,100).flatMap(posting=>{
  try{
   const url=new URL(posting.url);
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||seen.has(url.href))return [];
   seen.add(url.href);
   return [{title:String(posting.title||'채용공고 원문').slice(0,200),url:url.href}];
  }catch{return [];}
 });
}

// Bind a Jobplanet tab to the verified account and company that initiated it.
async function handleCompanyLink(message,sender){
 const senderUrl=new URL(sender.tab?.url||'about:blank');
 if(message.type==='startJobplanetLink'){
  if(!syncOrigins.includes(senderUrl.origin))throw Error('붙다 웹앱에서 시작해주세요.');
  const company=String(message.company||'').normalize('NFKC').trim();if(!company||company.length>100)throw Error('회사명을 확인해주세요.');
  const account=await appRequest({origin:senderUrl.origin},'/api/account');if(!account.userId)throw Error('웹앱에 로그인하세요.');
  const query=jobplanetQueries(company)[0];
  // Older web clients may omit mode. Batch requests must still stay hidden.
  const requestedMode=message.mode||message.progress?.phase;
  if(requestedMode==='manual'&&Number.isSafeInteger(message.progress?.automaticChecked)&&message.progress.automaticChecked<message.progress.total)throw Error('전체 자동 검색을 마친 뒤 직접 선택할 수 있습니다.');
  const mode=requestedMode==='direct'?'direct':requestedMode==='manual'?'manual':requestedMode==='automatic'||message.progress?.total>0?'automatic':undefined;
  const {jobplanetLinks={},jobplanetSearchTab:searchTab}=await chrome.storage.session.get(['jobplanetLinks','jobplanetSearchTab']);
  let tab;
  if(searchTab&&searchTab.origin===senderUrl.origin&&searchTab.userId===account.userId&&searchTab.sourceTabId===sender.tab.id){
   try{const existing=await chrome.tabs.get(searchTab.tabId);if(new URL(existing.url).origin==='https://www.jobplanet.co.kr'&&!jobplanetLinks[String(existing.id)])tab=existing;}catch{}
  }
  if(!tab)tab=await chrome.tabs.create({url:'about:blank',active:!message.requestId});
  const previous=jobplanetLinks[String(tab.id)];
  if(previous?.requestId&&previous.requestId!==message.requestId){try{await chrome.tabs.sendMessage(previous.sourceTabId,{type:'jobplanetSelectionResult',id:previous.requestId,error:'다른 회사 검색으로 변경되었습니다.'});}catch{}}

  for(const [id,context] of Object.entries(jobplanetLinks))if(Date.now()-context.at>86400000)delete jobplanetLinks[id];
  jobplanetLinks[String(tab.id)]={company,mode,origin:senderUrl.origin,userId:account.userId,at:Date.now(),sourceTabId:sender.tab.id,linkTabId:tab.id,progress:message.progress,postings:cleanPostingLinks(message.postings),...(message.requestId?{requestId:message.requestId}:{} )};
  await chrome.storage.session.set({jobplanetLinks,jobplanetSearchTab:{tabId:tab.id,origin:senderUrl.origin,userId:account.userId,sourceTabId:sender.tab.id}});
  await chrome.tabs.update(tab.id,{url:'https://www.jobplanet.co.kr/search/companies?query='+encodeURIComponent(query),active:!message.requestId||mode==='direct'||mode==='manual'});return {ok:true,...(message.requestId?{pending:true}:{})};
 }
 if(senderUrl.origin!=='https://www.jobplanet.co.kr')throw Error('잡플래닛 페이지에서만 연결할 수 있습니다.');
 const {jobplanetLinks={}}=await chrome.storage.session.get('jobplanetLinks');
 const context=jobplanetLinks[String(sender.tab?.id)]||jobplanetLinks[String(sender.tab?.openerTabId)];
 if(!context||!Number.isFinite(context.at)||!syncOrigins.includes(context.origin)||Date.now()-context.at>86400000)throw Error('붙다에서 회사명을 우클릭해 검색을 시작해주세요.');
 if(!jobplanetLinks[String(sender.tab.id)]){jobplanetLinks[String(sender.tab.id)]={...context};await chrome.storage.session.set({jobplanetLinks});}
 if(message.type==='jobplanetLinkContext')return {ok:true,company:context.company,mode:context.mode,requestId:context.requestId,selection:!!context.requestId,progress:context.progress,postings:cleanPostingLinks(context.postings),searchQueries:jobplanetQueries(context.company)};
 if(message.type==='revealJobplanetSelection'){
  if(!context.requestId)throw Error('진행 중인 평점 검색이 없습니다.');
  if(message.expectedRequestId&&message.expectedRequestId!==context.requestId)throw Error('검색 요청이 변경되었습니다.');
  if(message.expectedQuery!==undefined&&message.expectedQuery!==senderUrl.searchParams.get('query'))throw Error('검색 결과가 변경되었습니다.');
  if(context.mode==='automatic'){
   const source=await chrome.tabs.get(context.sourceTabId);
   if(new URL(source.url).origin!==context.origin)throw Error('검색을 시작한 사이트가 변경되었습니다.');
   const account=await appRequest(context,'/api/account');
   if(account.userId!==context.userId)throw Error('로그인 계정이 변경되었습니다.');
   const delivery=await chrome.tabs.sendMessage(context.sourceTabId,{type:'jobplanetSelectionResult',id:context.requestId,result:{state:'deferred'}});
   if(!delivery?.received)throw Error('검색 결과를 전달하지 못했습니다.');
   for(const [id,entry] of Object.entries(jobplanetLinks))if(entry.requestId===context.requestId)delete jobplanetLinks[id];
   await chrome.storage.session.set({jobplanetLinks,jobplanetSearchTab:{tabId:sender.tab.id,origin:context.origin,userId:context.userId,sourceTabId:context.sourceTabId,awaitingNext:true}});
   return {ok:true};
  }
  if(context.manualSelection)return {ok:true};
  context.manualSelection=true;
  await chrome.storage.session.set({jobplanetLinks});
  const tab=await chrome.tabs.update(sender.tab.id,{active:true});
  try{await chrome.windows.update(tab.windowId,{focused:true});}catch{}
  return {ok:true};
 }
 if(context.requestId){
  if(message.type==='cancelJobplanetSelection'){
   try{await chrome.tabs.sendMessage(context.sourceTabId,{type:'jobplanetSelectionResult',id:context.requestId,error:'회사 선택을 취소했습니다.'});}catch{}
   for(const [id,entry] of Object.entries(jobplanetLinks))if(entry.requestId===context.requestId)delete jobplanetLinks[id];
   await chrome.storage.session.set({jobplanetLinks});return {ok:true};
  }
  if(Date.now()-context.at>20*60*1000)throw Error('회사 선택 시간이 만료되었습니다. 사이트에서 검색을 다시 시작해주세요.');
  const account=await appRequest(context,'/api/account');
  if(account.userId!==context.userId)throw Error('로그인 계정이 변경되었습니다. 사이트에서 다시 검색해주세요.');
  const source=await chrome.tabs.get(context.sourceTabId);
  if(new URL(source.url).origin!==context.origin)throw Error('검색을 시작한 사이트가 변경되었습니다.');
  let result;
  if(message.type==='confirmJobplanetMissing'){
   if(!/^\/search(?:\/companies)?$/.test(senderUrl.pathname))throw Error('검색 결과 화면에서 확인해주세요.');
   result={state:'missing',checkedAt:new Date().toISOString()};
  }else if(message.type==='selectJobplanetSearchCompany'){
   if(senderUrl.pathname!=='/search/companies'||message.expectedQuery!==senderUrl.searchParams.get('query')||!/^\d+$/.test(message.expectedCompanyId)||typeof message.expectedName!=='string')throw Error('검색 결과가 변경되었습니다. 현재 검색 화면에서 다시 선택해주세요.');
   const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},func:readJobplanetSearchSelection,args:[{companyId:message.expectedCompanyId,name:message.expectedName,query:message.expectedQuery}]});
   result=execution?.result;
   if(result?.state!=='ok')throw Error(result?.error||'선택한 회사의 별점을 확인하지 못했습니다.');
   try{const [count]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},func:readJobplanetReviewCount,args:[message.expectedCompanyId]});if(Number.isSafeInteger(count?.result)&&count.result>=0)result.reviewCount=count.result;}catch{}
   result={...result,matched:true};
  }else{
   const companyId=senderUrl.pathname.match(/^\/companies\/(\d+)(?:\/|$)/)?.[1];
   if(!companyId||companyId!==message.expectedCompanyId)throw Error('기업 페이지가 변경되었습니다. 다시 확인해주세요.');
   const url='https://www.jobplanet.co.kr/companies/'+companyId;
   const [execution]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},func:readJobplanetPage,args:[{companyId,url}]});
   result=execution?.result;
   if(result?.state!=='ok')throw Error(result?.error||'현재 기업의 별점을 확인하지 못했습니다.');
   result={...result,matched:true};
  }
  const delivery=await chrome.tabs.sendMessage(context.sourceTabId,{type:'jobplanetSelectionResult',id:context.requestId,result});
  if(!delivery?.received)throw Error('검색을 시작한 페이지가 새로고침되었습니다. 사이트에서 평점 검색을 다시 눌러주세요.');
  const completedTabs=[];
  for(const [id,entry] of Object.entries(jobplanetLinks))if(entry.requestId===context.requestId){completedTabs.push(Number(id));delete jobplanetLinks[id];}
  await chrome.storage.session.set({jobplanetLinks});
  // A selection always leaves its tab available for the next company,
  // including requests whose caller omitted batch progress.
   await chrome.storage.session.set({jobplanetSearchTab:{tabId:sender.tab.id,origin:context.origin,userId:context.userId,sourceTabId:context.sourceTabId,awaitingNext:true}});
   return {ok:true};
 }
 if(!/^\/companies\/\d+(?:\/|$)/.test(senderUrl.pathname))throw Error('검색 결과에서 정확한 기업 페이지를 먼저 열어주세요.');
 const companyId=senderUrl.pathname.match(/\/companies\/(\d+)/)[1];
 if(message.expectedCompanyId!==companyId)throw Error('기업 페이지가 변경되었습니다. 현재 페이지를 다시 확인하고 연결해주세요.');
 const url='https://www.jobplanet.co.kr/companies/'+companyId;
 const [page]=await chrome.scripting.executeScript({target:{tabId:sender.tab.id},func:readJobplanetPage,args:[{companyId,url}]});
 const detail=page?.result;
 const result=await appRequest(context,'/api/company-link',{expectedUserId:context.userId,company:context.company,url,logoUrl:detail?.logoUrl,...(detail?.state==='ok'?{rating:detail.rating,reviewCount:detail.reviewCount,checkedAt:detail.checkedAt}:{})});
 if(result.userId!==context.userId)throw Error('계정 확인에 실패했습니다. 다시 연결해주세요.');
 // Legacy company-name links also keep the existing search tab available.
 const completedTabs=[];
 for(const [id,entry] of Object.entries(jobplanetLinks))if(entry.linkTabId===context.linkTabId&&context.linkTabId!==undefined){completedTabs.push(Number(id));delete jobplanetLinks[id];}
 await chrome.storage.session.set({jobplanetLinks});
 await chrome.storage.session.set({jobplanetSearchTab:{tabId:sender.tab.id,origin:context.origin,userId:context.userId,sourceTabId:context.sourceTabId,awaitingNext:true}});
 return {ok:true,matchedRows:result.matchedRows,url};
}

chrome.tabs.onRemoved.addListener(tabId=>{syncSerial(async()=>{const {jobplanetLinks={}}=await chrome.storage.session.get('jobplanetLinks');if(jobplanetLinks[String(tabId)]){delete jobplanetLinks[String(tabId)];await chrome.storage.session.set({jobplanetLinks});}}).catch(()=>{});});

async function lookupWithSession(message,sender){
 const origin=new URL(sender.tab?.url||'about:blank').origin;
 if(!syncOrigins.includes(origin))throw Error('붙다에서 검색해주세요.');
 if(message.input?.action==='progress'){
  const {jobplanetSearchTab:tab}=await chrome.storage.session.get('jobplanetSearchTab');
  if(tab?.origin!==origin||tab.sourceTabId!==sender.tab.id)return {result:{state:'unavailable'}};
  try{await chrome.tabs.sendMessage(tab.tabId,{type:'jobplanetProgress',progress:message.input.progress});}catch{}
  return {result:{state:'ok'}};
 }
 if(message.input?.company){
  if(typeof message.requestId!=='string'||message.requestId.length>100)throw Error('검색 요청을 확인해주세요.');
  return syncSerial(()=>handleCompanyLink({type:'startJobplanetLink',company:message.input.company,mode:message.input.mode,requestId:message.requestId,progress:message.input.progress,postings:message.input.postings},sender));
 }
 const url=jobplanetCompanyUrl(message.input?.url);
 const tab=await chrome.tabs.create({url,active:true});
 for(let i=0;i<60;i++){
  const current=await chrome.tabs.get(tab.id);
  if(current.status==='complete'&&new URL(current.url).pathname.match(/^\/companies\/(\d+)/)?.[1]===new URL(url).pathname.split('/')[2])break;
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 const [execution]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readJobplanetPage,args:[{companyId:new URL(url).pathname.split('/')[2],url}]});
 if(execution?.result?.state!=='ok')throw Error(execution?.result?.error||'별점을 확인하지 못했습니다.');
 return {result:execution.result};
}
