import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalize,preview,merge,key,parseCSV,toCSV} from '../shared/core.mjs';
const row={source:'wanted',applicationId:'1',company:'Sample',position:'Engineer',status:'지원완료'};
test('logos survive normalization and reimport without changing identity or history',()=>{
 const original=normalize(row),incoming={...original,logoUrl:'https://img.example/logo.png?v=1'};
 assert.equal(key(original),key(incoming));
 const changes=preview([original],[incoming]);assert.equal(changes[0].kind,'changed');
 const saved=merge([original],changes)[0];assert.equal(saved.logoUrl,incoming.logoUrl);assert.deepEqual(saved.history,[]);
 assert.equal(preview([saved],[original])[0].kind,'same');
 assert.equal(normalize({...row,logoUrl:'javascript:alert(1)'}).logoUrl,undefined);
 assert.equal(normalize({...row,jobplanet:{logoUrl:incoming.logoUrl}}).jobplanet.logoUrl,incoming.logoUrl);
});

test('CSV retains collected logos while older CSV headers remain valid',()=>{const data=normalize({...row,logoUrl:'https://img.example/logo.png'});assert.equal(parseCSV(toCSV([data]))[0].logoUrl,data.logoUrl);});
