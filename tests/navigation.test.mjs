import {preview,merge,key} from '../extension/core.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function setup(){
 const state={},listeners={};let tab={id:1,status:'complete',url:'https://www.saramin.co.kr/zf_user/persons/apply-status-list'};const moves=[];
 const row={applicationId:'1',company:'샘플',position:'개발',status:'지원완료'};
 const next='https://www.saramin.co.kr/zf_user/persons/apply-status-list/page/2?page=1';
 const chrome={runtime:{id:'test',getManifest:()=>({version:'1.4.1'}),onMessage:{addListener:f=>listeners.message=f}},storage:{session:{get:async()=>structuredClone(state),set:async value=>Object.assign(state,structuredClone(value))}},tabs:{get:async()=>tab,update:async(id,{url})=>{moves.push(url);tab={...tab,url};},onUpdated:{addListener:f=>listeners.updated=f},onRemoved:{addListener:f=>listeners.removed=f}},scripting:{executeScript:async request=>request.files?[]:[{result:{payload:{records:tab.url===next?[row,{...row,applicationId:'2'}]:[row]},links:tab.url===next?[]:[next]}}]},alarms:{create:async()=>{},clear:async()=>{},onAlarm:{addListener:f=>listeners.alarm=f}}};
 vm.runInNewContext(readFileSync(new URL('../extension/background.js',import.meta.url),'utf8').replace(/^(?:import .*;\r?\n)+/,''),{preview,merge,key,structuredClone,chrome,URL,Date,Map,Error});
 return {state,listeners,moves,chrome,send:message=>new Promise(resolve=>listeners.message(message,{id:'test'},resolve))};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
test('navigation continues after page load, deduplicates and leaves records pending approval',async()=>{
 const t=setup();assert.equal((await t.send({type:'startNavigation',tabId:1})).ok,true);assert.equal(t.moves.length,1);assert.equal(t.state.navigationJob.status,'running');
 t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'done');assert.equal(t.state.navigationJob.records.length,2);assert.equal(t.state.navigationJob.visited.length,2);
});
test('stopping navigation discards preview and ignores later load events',async()=>{
 const t=setup();await t.send({type:'startNavigation',tabId:1});await t.send({type:'stopNavigation'});t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'stopped');assert.equal(t.state.navigationJob.records.length,0);assert.equal(t.moves.length,1);
});
test('navigation failure clears incomplete preview',async()=>{
 const t=setup();await t.send({type:'startNavigation',tabId:1});t.chrome.scripting.executeScript=async()=>{throw Error('injection failed');};t.listeners.updated(1,{status:'complete'});await settle();assert.equal(t.state.navigationJob.status,'error');assert.equal(t.state.navigationJob.records.length,0);assert.match(t.state.navigationJob.error,/injection failed/);
});

test('module service worker answers version handshake',async()=>{
 const t=setup();const response=await t.send({type:'navigationPing'});assert.equal(response.ok,true);assert.equal(response.version,'1.4.1');assert.equal(t.moves.length,0);
});
