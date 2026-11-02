import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preview,merge,normalize,key,parseCSV,toCSV} from '../shared/core.mjs';
import {readFileSync} from 'node:fs';
const row=normalize({source:'saramin',applicationId:'a',company:'회사',position:'개발자',appliedAt:'2026-11-01',status:'지원완료'});
test('repeat imports are idempotent and duplicate batch rows cannot overwrite first',()=>{const p=preview([],[row,{...row,status:'합격'}]);assert.deepEqual(p.map(c=>c.kind),['new','duplicate']);const saved=merge([],p);assert.equal(saved.length,1);assert.equal(saved[0].status,'지원완료');assert.equal(preview(saved,[row])[0].kind,'same');});
test('status updates preserve notes and append timestamped history',()=>{const old={...row,notes:'내 메모'};const saved=merge([old],preview([old],[{...row,status:'면접예정',notes:''}]),'time');assert.equal(saved[0].notes,'내 메모');assert.deepEqual(saved[0].history,[{from:'지원완료',to:'면접예정',at:'time'}]);assert.equal(merge(saved,preview(saved,[{...row,status:'면접예정'}]))[0].history.length,1);});
test('identity includes source and distinguishes repeat application dates without ID',()=>{assert.notEqual(key(row),key({...row,source:'wanted'}));assert.notEqual(key({...row,applicationId:''}),key({...row,applicationId:'',appliedAt:'2026-11-02'}));});
test('CSV handles Korean, quotes, multiline, commas and rejects malformed data',()=>{const r={...row,notes:'메모, "인용"\n다음 줄'};assert.deepEqual(parseCSV(toCSV([r])),[r]);assert.throws(()=>parseCSV('"unclosed'));assert.throws(()=>parseCSV('company,position\na,b'));assert.throws(()=>normalize({...row,url:'javascript:alert(1)'}));});
test('spreadsheet formula injection is escaped on export',()=>{assert.match(toCSV([{...row,company:'=1+1'}]),/'=1\+1/);});
test('extension and app use identical core logic',()=>{assert.equal(readFileSync(new URL('../shared/core.mjs',import.meta.url),'utf8'),readFileSync(new URL('../extension/core.mjs',import.meta.url),'utf8'));});

test('posting identifier survives JSON/CSV normalization and link-only imports preserve notes and history',()=>{
 const url='https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123&utm_source=tracking#top';const incoming=normalize({...row,url});assert.equal(incoming.url,'https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=123');assert.equal(parseCSV(toCSV([incoming]))[0].url,incoming.url);
 const existing={...row,url:'',notes:'내 메모',history:[]};const changes=preview([existing],[incoming]);assert.equal(changes[0].kind,'changed');const saved=merge([existing],changes)[0];assert.equal(saved.url,incoming.url);assert.equal(saved.notes,'내 메모');assert.deepEqual(saved.history,[]);assert.equal(preview([saved],[{...incoming,url:incoming.url.replace('123','456')}])[0].kind,'same');
});
