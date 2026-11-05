import {createHash} from 'node:crypto';
import {normalize,key} from '../shared/core.mjs';
export const MAX_BODY=2_000_000;
export function packRecord(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('지원 기록 형식이 올바르지 않습니다.');
 const data=normalize(raw);
 if(data.appliedAt){const date=new Date(data.appliedAt+'T00:00:00Z');if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==data.appliedAt)throw Error('유효한 지원일을 입력하세요.');}
 if(raw.history!==undefined){
  if(!Array.isArray(raw.history)||raw.history.length>1000)throw Error('변경 이력이 너무 많거나 올바르지 않습니다.');
  data.history=raw.history.map(h=>{if(!h||typeof h.from!=='string'||typeof h.to!=='string'||typeof h.at!=='string'||!Number.isFinite(Date.parse(h.at)))throw Error('변경 이력 형식 오류');return {from:h.from.slice(0,2000),to:h.to.slice(0,2000),at:new Date(h.at).toISOString()};});
 }else data.history=[];
 return {key:createHash('sha256').update(key(data)).digest('hex'),data};
}
export function parseBatch(body){
 if(!body||!['import','mutate'].includes(body.mode))throw Error('잘못된 저장 방식입니다.');
 if(!Array.isArray(body.records)||body.records.length>5000)throw Error('한 번에 최대 5,000건까지 처리합니다.');
 if(body.mode==='import')return body.records.map(packRecord);
 return body.records.map(action=>{
  if(!action||!['put','delete'].includes(action.op))throw Error('잘못된 편집입니다.');
  if(!Number.isSafeInteger(action.revision)||action.revision<0)throw Error('기록 버전이 필요합니다.');
  if(action.previousKey!==undefined&&!/^[a-f0-9]{64}$/.test(action.previousKey))throw Error('기록 ID 오류');
  if(action.op==='delete'){if(!/^[a-f0-9]{64}$/.test(action.key)||action.revision<1)throw Error('기록 ID 오류');return {op:'delete',key:action.key,revision:action.revision};}
 const data=action.previousKey&&action.revision>0&&action.data&&typeof action.data==='object'&&!Array.isArray(action.data)
   ? {...action.data,history:undefined}
   : action.data;
 return {...packRecord(data),op:'put',revision:action.revision,previousKey:action.previousKey};
 });
}
export function validWriteOrigin(request){
 const url=new URL(request.url);
 // Next.js may normalize the internal URL to localhost even for 127.0.0.1.
 const host=request.headers.get('host')||url.host;
 const protocol=request.headers.get('x-forwarded-proto')?.split(',')[0].trim()||url.protocol.slice(0,-1);
 if(!['http','https'].includes(protocol))return false;
 // Keep already-open web-app tabs and older extensions working during rollout.
 const hasWriteHeader=request.headers.get('x-boot-da')==='1'||request.headers.get('x-job-ledger')==='1';
 return request.headers.get('origin')===protocol+'://'+host&&hasWriteHeader&&request.headers.get('content-type')?.split(';')[0]==='application/json';
}
export async function readBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error('요청 본문이 없습니다.');
 const chunks=[];let length=0;
 while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BODY){await reader.cancel();throw Error('요청은 2MB 이하여야 합니다.');}chunks.push(value);}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
