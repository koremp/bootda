import {localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey} from '../extension/local-records.mjs';
import {preview,merge,key} from '../extension/core.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
function setup(webOrigin='http://127.0.0.1:3000'){
 const state={},listeners={},sent=[],direct=[];let authFlow;let loggedIn='user-a',offline=false,databaseUrl='https://rqsibkflmxdsynxwqdvi.supabase.co';
 const chrome={runtime:{id:'test',getManifest:()=>({version:'1.5.0'}),onMessage:{addListener:f=>listeners.message=f}},storage:{session:{get:async()=>({})},local:{get:async()=>structuredClone(state),set:async values=>Object.assign(state,structuredClone(values)),remove:async name=>{delete state[name]}}},tabs:{query:async()=>offline?[]:[{id:7,url:webOrigin+'/'}],onUpdated:{addListener:f=>listeners.updated=f},onRemoved:{addListener(){}}},alarms:{create:async()=>{},onAlarm:{addListener:f=>listeners.alarm=f}},scripting:{executeScript:async({args})=>{const [path,body]=args;if(path==='/api/account')return [{result:{userId:loggedIn,email:loggedIn+'@test',databaseUrl}}];if(body.expectedUserId!==loggedIn)return [{result:{error:'로그인 계정이 변경되었습니다.'}}];sent.push(body);return [{result:{result:{inserted:body.records.length},userId:loggedIn}}];}}};
 chrome.identity={getRedirectURL:path=>'https://'+'a'.repeat(32)+'.chromiumapp.org/'+path,launchWebAuthFlow:async options=>authFlow?authFlow(options):chrome.identity.getRedirectURL('callback')+'?ok=1&state='+new URL(options.url).searchParams.get('state')};
 const directFetch=async(url,options)=>{direct.push({url,options});if(offline)throw Error('offline');if(url.endsWith('/api/account'))return {ok:true,json:async()=>({userId:loggedIn,email:loggedIn+'@test',databaseUrl})};const body=JSON.parse(options.body);if(body.expectedUserId!==loggedIn)return {ok:false,status:409,json:async()=>({error:'account changed'})};sent.push(body);return {ok:true,json:async()=>({userId:loggedIn,result:{inserted:body.records.length}})};};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,''),{localRecordsKey,collectedRecordsKey,partialCollectedRecordsKey,preview,merge,key,structuredClone,chrome,URL,Date,Map,Error,TextEncoder,crypto:{randomUUID},AbortController,setTimeout,clearTimeout,fetch:directFetch});
 return {state,sent,listeners,direct,setAuthFlow:value=>authFlow=value,setDatabase:value=>databaseUrl=value,setUser:user=>loggedIn=user,setOffline:value=>offline=value,send:message=>new Promise(resolve=>listeners.message(message,{id:'test'},resolve))};
}
const row={source:'saramin',applicationId:'100',company:'샘플',position:'개발',status:'지원완료'};
const origin='http://127.0.0.1:3000';
test('approval moves only selected collected records into saved history and keeps the others for review',async()=>{
 const t=setup();const other={...row,applicationId:'200',company:'다른회사'};
 t.state[collectedRecordsKey('records')]=[row,other];
 t.state[partialCollectedRecordsKey('records')]={saramin:[key(row)]};
 assert.equal((await t.send({type:'saveApproved',records:[row]})).localOnly,true);
 assert.equal(t.state.records[0].applicationId,'100');
 assert.deepEqual(t.state[collectedRecordsKey('records')].map(row=>row.applicationId),['200']);
 assert.equal(t.state[partialCollectedRecordsKey('records')].saramin[0],key(row));
});
test('extension Google login connects and imports without a web-app tab or auth tokens',async()=>{
 const t=setup();
 const response=await t.send({type:'extensionLogin',origin});
 assert.equal(response.ok,true);assert.equal(t.state.syncConnection.transport,'direct');
 assert.equal(t.state.extensionAuthState.status,'done');
 assert.equal(t.direct[0].options.credentials,'include');
 assert.equal((await t.send({type:'saveApproved',records:[row]})).ok,true);
 assert.ok(t.direct.some(request=>request.url===origin+'/api/extension/applications'));
 assert.equal(t.sent.length,1);assert.equal(t.state.syncOutbox.length,0);
 assert.equal(JSON.stringify(t.state).includes('access_token'),false);
});
test('extension login refuses forged state or callback host and cancellation keeps existing binding',async()=>{
 for(const result of ['https://'+'a'.repeat(32)+'.chromiumapp.org/callback?ok=1&state=forged','https://evil.test/callback?ok=1',undefined]){
  const t=setup();await t.send({type:'connectSync',origin});const old=structuredClone(t.state.syncConnection);
  t.setAuthFlow(async()=>result);
  assert.ok((await t.send({type:'extensionLogin',origin})).error);
  assert.deepEqual(t.state.syncConnection,old);assert.equal(t.state.extensionAuthState.status,'error');
 }
});
test('direct delivery stays pending on expiry and cannot be sent to a changed account',async()=>{
 const t=setup();await t.send({type:'extensionLogin',origin});t.setOffline(true);
 assert.equal((await t.send({type:'saveApproved',records:[row]})).queued,true);
 t.setOffline(false);t.setUser('user-b');
 assert.ok((await t.send({type:'retrySync'})).error);assert.equal(t.sent.length,0);assert.equal(t.state.syncOutbox[0].userId,'user-a');
});
test('approval commits local records and account-bound outbox together before delivery',async()=>{
 const t=setup();await t.send({type:'connectSync',origin});t.setOffline(true);
 const result=await t.send({type:'saveApproved',records:[row]});
 assert.equal(result.saved,true);assert.equal(result.queued,true);
 assert.equal(t.state[localRecordsKey(t.state.syncConnection)].length,1);assert.equal(t.state.syncOutbox.length,1);
 assert.equal(t.state.syncOutbox[0].userId,'user-a');
 t.setOffline(false);await t.send({type:'retrySync'});
 assert.equal(t.sent.length,1);assert.equal(t.state.syncOutbox.length,0);
});
test('unconnected approval saves locally without uploading and invalid input changes nothing',async()=>{
 const t=setup();assert.equal((await t.send({type:'saveApproved',records:[row]})).localOnly,true);
 assert.equal(t.state.records.length,1);assert.equal(t.sent.length,0);assert.equal(t.state.syncOutbox,undefined);
 const before=structuredClone(t.state);
 assert.ok((await t.send({type:'saveApproved',records:[{...row,company:''}]})).error);
 assert.deepEqual(t.state,before);
});
test('approval rechecks certificate status and preserves local notes and history',async()=>{
 const t=setup();await t.send({type:'connectSync',origin});
 const storageKey=localRecordsKey(t.state.syncConnection);
 t.state[storageKey]=[{...row,status:'면접예정',notes:'메모',history:[{from:'지원완료',to:'면접예정'}]}];
 assert.equal((await t.send({type:'saveApproved',records:[row],preserveStatus:true})).ok,true);
 assert.equal(t.state[storageKey][0].status,'면접예정');assert.equal(t.state[storageKey][0].notes,'메모');
 assert.equal(t.state[storageKey][0].history.length,1);assert.equal(t.sent[0].preserveStatus,true);
 assert.equal(t.sent[0].records[0].status,'면접예정');
});
test('full outbox prevents approval from saving only half of the operation',async()=>{
 const t=setup();await t.send({type:'connectSync',origin});
 t.state.syncOutbox=Array.from({length:100},(_,i)=>({id:String(i)}));
 const before=structuredClone(t.state);
 assert.match((await t.send({type:'saveApproved',records:[row]})).error,/대기 목록/);
 assert.deepEqual(t.state,before);
});
test('approved rows sync automatically without copying auth tokens; unknown certificate status preserved',async()=>{
 const t=setup();await t.send({type:'connectSync',origin});const response=await t.send({type:'syncApproved',records:[row],preserveStatus:true});assert.equal(response.ok,true);assert.equal(t.sent.length,1);assert.equal(t.sent[0].expectedUserId,'user-a');assert.equal(t.sent[0].preserveStatus,true);assert.equal(t.state.syncOutbox.length,0);assert.equal(JSON.stringify(t.state).includes('access_token'),false);
});
test('failed sync is durable and never delivered to another account',async()=>{
 const t=setup();await t.send({type:'connectSync',origin});t.setOffline(true);const result=await t.send({type:'syncApproved',records:[row]});assert.equal(result.queued,true);assert.equal(t.state.syncOutbox.length,1);
 t.setOffline(false);t.setUser('user-b');await t.send({type:'retrySync'});assert.equal(t.sent.length,0);assert.equal(t.state.syncOutbox[0].userId,'user-a');
 await t.send({type:'connectSync',origin});await t.send({type:'retrySync'});assert.equal(t.state.syncOutbox.length,1);assert.equal(t.sent.length,0);
 t.setUser('user-a');await t.send({type:'connectSync',origin});assert.equal(t.sent.length,1);assert.equal(t.state.syncOutbox.length,0);
});
test('sync rejects unapproved origins and never uploads unbound old local rows implicitly',async()=>{
 const t=setup();assert.match((await t.send({type:'connectSync',origin:'https://evil.example'})).error,/허용/);
 const response=await t.send({type:'syncApproved',records:[row]});assert.match(response.error,/계정을 먼저 연결/);assert.equal(t.sent.length,0);
});

test('production origin connects and syncs while lookalike domains are rejected',async()=>{
 const productionOrigin='https://bootda.my';
 const t=setup(productionOrigin);
 assert.equal((await t.send({type:'connectSync',origin:productionOrigin})).ok,true);
 assert.equal((await t.send({type:'syncApproved',records:[row]})).ok,true);
 assert.equal(t.sent.length,1);
 for(const deniedOrigin of ['http://bootda.my','https://bootda.my.evil.example','https://other.vercel.app']){
  assert.match((await t.send({type:'connectSync',origin:deniedOrigin})).error,/허용/);
 }
 const manifest=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url),'utf8'));
 assert.ok(manifest.host_permissions.includes(productionOrigin+'/*'));
 const connectionHtml=readFileSync(new URL('../extension/connection.html',import.meta.url),'utf8');
 assert.ok(connectionHtml.includes('href="'+productionOrigin+'"'));
 assert.equal(connectionHtml.includes('<select'),false);
});

test('connection page account checks do not bind or upload, and stale account approval is rejected',async()=>{const t=setup();const result=await t.send({type:'checkSyncAccount',origin});assert.equal(result.userId,'user-a');assert.equal(t.state.syncConnection,undefined);assert.equal(t.sent.length,0);t.setUser('user-b');assert.match((await t.send({type:'connectSync',origin,expectedUserId:'user-a'})).error,/変更|변경/);assert.equal(t.state.syncConnection,undefined);});
test('disconnect preserves local records and per-account queued batches',async()=>{const t=setup();await t.send({type:'connectSync',origin});t.setOffline(true);await t.send({type:'syncApproved',records:[row]});await t.send({type:'disconnectSync'});assert.equal(t.state.syncConnection,undefined);assert.equal(t.state.syncOutbox.length,1);});

test('explicit production connection migrates only same-user legacy batches in the verified database',async()=>{
 const t=setup('https://bootda.my');
 const old={id:randomUUID(),userId:'user-a',origin:'https://job-ledger-psi.vercel.app',records:[row],preserveStatus:true};
 const other={...old,id:randomUUID(),userId:'user-b'};
 t.state.syncOutbox=[old,other];
 await t.send({type:'checkSyncAccount',origin:'https://bootda.my'});
 assert.equal(t.state.syncOutbox[0].origin,old.origin);assert.equal(t.sent.length,0);
 const result=await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'});
 assert.equal(result.migrated,1);assert.equal(t.sent.length,1);assert.equal(t.sent[0].batchId,old.id);assert.equal(t.sent[0].preserveStatus,true);
 assert.deepEqual(t.state.syncOutbox,[other]);
});
test('legacy batches stay queued if database identity is missing or different, or account approval is stale',async()=>{
 for(const database of [undefined,'https://other.supabase.co']){
  const t=setup('https://bootda.my');t.setDatabase(database);
  const old={id:randomUUID(),userId:'user-a',origin:'https://job-ledger-psi.vercel.app',records:[row]};t.state.syncOutbox=[old];
  await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'});
  assert.deepEqual(t.state.syncOutbox,[old]);assert.equal(t.sent.length,0);
 }
 const t=setup('https://bootda.my');const old={id:randomUUID(),userId:'user-a',origin:'https://job-ledger-psi.vercel.app',records:[row]};t.state.syncOutbox=[old];t.setUser('user-b');
 assert.match((await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'})).error,/변경/);
 assert.deepEqual(t.state.syncOutbox,[old]);assert.equal(t.sent.length,0);
});

test('account switching isolates approved records and leaves unowned records local',async()=>{
 const t=setup();
 assert.equal((await t.send({type:'saveApproved',records:[row]})).localOnly,true);
 await t.send({type:'connectSync',origin});
 const firstKey=localRecordsKey(t.state.syncConnection);
 assert.equal((await t.send({type:'saveApproved',records:[row],storageKey:firstKey})).saved,true);
 await t.send({type:'disconnectSync'});
 t.setUser('user-b');
 await t.send({type:'connectSync',origin});
 assert.ok((await t.send({type:'syncSaved',expectedUserId:'user-b'})).error);
 assert.match((await t.send({type:'saveApproved',records:[row],storageKey:firstKey})).error,/계정이 변경/);
 assert.equal(t.sent.length,1);
 assert.equal((await t.send({type:'saveApproved',records:[row],storageKey:localRecordsKey(t.state.syncConnection)})).saved,true);
 assert.equal(t.sent[1].expectedUserId,'user-b');
 assert.equal(t.state.records.length,1);
});

test('previous Vercel domain: explicit production connection migrates only same-user legacy batches in the verified database',async()=>{
 const t=setup('https://bootda.my');
 const old={id:randomUUID(),userId:'user-a',origin:'https://boot-da.vercel.app',records:[row],preserveStatus:true};
 const other={...old,id:randomUUID(),userId:'user-b'};
 t.state.syncOutbox=[old,other];
 await t.send({type:'checkSyncAccount',origin:'https://bootda.my'});
 assert.equal(t.state.syncOutbox[0].origin,old.origin);assert.equal(t.sent.length,0);
 const result=await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'});
 assert.equal(result.migrated,1);assert.equal(t.sent.length,1);assert.equal(t.sent[0].batchId,old.id);assert.equal(t.sent[0].preserveStatus,true);
 assert.deepEqual(t.state.syncOutbox,[other]);
});
test('previous Vercel domain: legacy batches stay queued if database identity is missing or different, or account approval is stale',async()=>{
 for(const database of [undefined,'https://other.supabase.co']){
  const t=setup('https://bootda.my');t.setDatabase(database);
  const old={id:randomUUID(),userId:'user-a',origin:'https://boot-da.vercel.app',records:[row]};t.state.syncOutbox=[old];
  await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'});
  assert.deepEqual(t.state.syncOutbox,[old]);assert.equal(t.sent.length,0);
 }
 const t=setup('https://bootda.my');const old={id:randomUUID(),userId:'user-a',origin:'https://boot-da.vercel.app',records:[row]};t.state.syncOutbox=[old];t.setUser('user-b');
 assert.match((await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'})).error,/변경/);
 assert.deepEqual(t.state.syncOutbox,[old]);assert.equal(t.sent.length,0);
});

test('domain migration preserves local records and destination edits without uploading them',async()=>{
 const t=setup('https://bootda.my');
 const oldKey=localRecordsKey({origin:'https://boot-da.vercel.app',userId:'user-a'});
 const newKey=localRecordsKey({origin:'https://bootda.my',userId:'user-a'});
 const otherKey=localRecordsKey({origin:'https://boot-da.vercel.app',userId:'user-b'});
 const extra={...row,applicationId:'101'};
 t.state[oldKey]=[row,extra];t.state[newKey]=[{...row,status:'accepted'}];t.state[otherKey]=[{...row,applicationId:'102'}];
 await t.send({type:'connectSync',origin:'https://bootda.my',expectedUserId:'user-a'});
 assert.deepEqual(t.state[newKey],[{...row,status:'accepted'},extra]);
 assert.deepEqual(t.state[oldKey],[row,extra]);assert.equal(t.sent.length,0);
});
