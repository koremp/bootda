import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packRecord,parseBatch,readBody,validWriteOrigin} from '../lib/application-input.mjs';
const row={source:'saramin',applicationId:'100',company:'샘플',position:'개발',appliedAt:'2026-11-02',status:'지원완료',notes:''};
test('cloud identity matches extension identity and excludes untrusted ownership/DB fields',()=>{
 const a=packRecord({...row,user_id:'attacker',revision:99,statusOrigin:'manual'}),b=packRecord({...row,notes:'updated'});
 assert.equal(a.key,b.key);assert.equal(a.key.length,64);assert.equal(a.data.user_id,undefined);assert.equal(a.data.statusOrigin,undefined);assert.equal(a.data.revision,undefined);
 assert.notEqual(a.key,packRecord({...row,source:'other'}).key);
});
test('cloud input rejects impossible dates, malformed history and stale mutation shapes',()=>{
 assert.throws(()=>packRecord({...row,appliedAt:'2026-02-30'}));assert.throws(()=>packRecord({...row,history:[{from:'a',to:'b',at:'invalid'}]}));
 assert.throws(()=>parseBatch({mode:'mutate',records:[{op:'delete',key:'a'.repeat(64),revision:0}]}));
 assert.throws(()=>parseBatch({mode:'import',records:Array(5001).fill(row)}));
});
test('editing an existing record does not validate its database-managed history',()=>{
 const previousKey=packRecord(row).key;
 const data={...row,notes:'new note',history:Array(1001).fill({from:'a',to:'b',at:'2026-11-02'})};
 const [action]=parseBatch({mode:'mutate',records:[{op:'put',previousKey,revision:1002,data}]});
 assert.equal(action.data.notes,'new note');
 assert.throws(()=>parseBatch({mode:'import',records:[data]}),/변경 이력/);
});
test('API write guard blocks cross-origin requests and oversized streaming bodies',async()=>{
 const request=(origin,headers={})=>new Request('http://127.0.0.1:3000/api/applications',{method:'POST',headers:{origin,'Content-Type':'application/json','X-Boot-Da':'1',...headers},body:'{}'});
 assert.equal(validWriteOrigin(new Request('http://localhost:3000/api/applications',{headers:{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000','Content-Type':'application/json','X-Boot-Da':'1'}})),true);
 assert.equal(validWriteOrigin(request('http://127.0.0.1:3000')),true);assert.equal(validWriteOrigin(request('https://evil.example')),false);
 assert.equal(validWriteOrigin(request('http://127.0.0.1:3000',{'X-Boot-Da':'0'})),false);
 await assert.rejects(()=>readBody(new Request('http://localhost',{method:'POST',body:'x'.repeat(2000001)})),/2MB/);
});

test('legacy clients retain write access only with same-origin JSON requests',()=>{
 const request=(origin,header='1',type='application/json')=>new Request('https://boot-da.vercel.app/api/applications',{method:'POST',headers:{Origin:origin,'Content-Type':type,'X-Job-Ledger':header},body:'{}'});
 assert.equal(validWriteOrigin(request('https://boot-da.vercel.app')),true);
 assert.equal(validWriteOrigin(request('https://evil.example')),false);
 assert.equal(validWriteOrigin(request('https://boot-da.vercel.app.evil.example')),false);
 assert.equal(validWriteOrigin(request('https://boot-da.vercel.app','0')),false);
 assert.equal(validWriteOrigin(request('https://boot-da.vercel.app','1','text/plain')),false);
 assert.equal(validWriteOrigin(new Request('https://boot-da.vercel.app/api/applications',{headers:{Origin:'https://boot-da.vercel.app','Content-Type':'application/json'}})),false);
});
