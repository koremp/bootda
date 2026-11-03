import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
function setup(webOrigin='http://127.0.0.1:3000'){
 const state={},listeners={},sent=[];let loggedIn='user-a',offline=false;
 const chrome={runtime:{id:'test',getManifest:()=>({version:'1.5.0'}),onMessage:{addListener:f=>listeners.message=f}},storage:{session:{get:async()=>({})},local:{get:async()=>structuredClone(state),set:async values=>Object.assign(state,structuredClone(values)),remove:async name=>{delete state[name]}}},tabs:{query:async()=>offline?[]:[{id:7,url:webOrigin+'/'}],onUpdated:{addListener:f=>listeners.updated=f},onRemoved:{addListener(){}}},alarms:{create:async()=>{},onAlarm:{addListener:f=>listeners.alarm=f}},scripting:{executeScript:async({args})=>{const [path,body]=args;if(path==='/api/account')return [{result:{userId:loggedIn,email:loggedIn+'@test'}}];if(body.expectedUserId!==loggedIn)return [{result:{error:'로그인 계정이 변경되었습니다.'}}];sent.push(body);return [{result:{result:{inserted:body.records.length},userId:loggedIn}}];}}};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8'),{chrome,URL,Date,Map,Error,TextEncoder,crypto:{randomUUID}});
 return {state,sent,listeners,setUser:user=>loggedIn=user,setOffline:value=>offline=value,send:message=>new Promise(resolve=>listeners.message(message,{id:'test'},resolve))};
}
const row={source:'saramin',applicationId:'100',company:'샘플',position:'개발',status:'지원완료'};
const origin='http://127.0.0.1:3000';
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
 const productionOrigin='https://boot-da-good-job.vercel.app';
 const t=setup(productionOrigin);
 assert.equal((await t.send({type:'connectSync',origin:productionOrigin})).ok,true);
 assert.equal((await t.send({type:'syncApproved',records:[row]})).ok,true);
 assert.equal(t.sent.length,1);
 for(const deniedOrigin of ['http://boot-da-good-job.vercel.app','https://boot-da-good-job.vercel.app.evil.example','https://other.vercel.app']){
  assert.match((await t.send({type:'connectSync',origin:deniedOrigin})).error,/허용/);
 }
 const manifest=JSON.parse(readFileSync(new URL('../extension/manifest.json',import.meta.url),'utf8'));
 assert.ok(manifest.host_permissions.includes(productionOrigin+'/*'));
 assert.ok(readFileSync(new URL('../extension/connection.html',import.meta.url),'utf8').includes('value="'+productionOrigin+'"'));
});

test('connection page account checks do not bind or upload, and stale account approval is rejected',async()=>{const t=setup();const result=await t.send({type:'checkSyncAccount',origin});assert.equal(result.userId,'user-a');assert.equal(t.state.syncConnection,undefined);assert.equal(t.sent.length,0);t.setUser('user-b');assert.match((await t.send({type:'connectSync',origin,expectedUserId:'user-a'})).error,/変更|변경/);assert.equal(t.state.syncConnection,undefined);});
test('disconnect preserves local records and per-account queued batches',async()=>{const t=setup();await t.send({type:'connectSync',origin});t.setOffline(true);await t.send({type:'syncApproved',records:[row]});await t.send({type:'disconnectSync'});assert.equal(t.state.syncConnection,undefined);assert.equal(t.state.syncOutbox.length,1);});
