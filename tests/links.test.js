'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CODE_PATTERN, MAX_ATTEMPTS, normalizeUrl, randomCode, createLink, resolveLink } = require('../lib/links');
const { createHandler, goHandler } = require('../lib/handlers');

function fakeDb() {
  const links = new Map(), statements = [];
  return { links, statements,
    async execute(sql, params) {
      statements.push({ sql, params });
      assert(sql.includes('?'), 'every query must use parameters');
      if (sql.startsWith('INSERT')) {
        const [code,url] = params;
        if (links.has(code)) throw Object.assign(new Error('duplicate'),{ code:'ER_DUP_ENTRY',errno:1062 });
        links.set(code,{ url,clicks:0 }); return [{ affectedRows:1 }];
      }
      if(sql.startsWith('SELECT'))return [[links.get(params[0])].filter(Boolean)];
      if(sql.startsWith('UPDATE')) {
        const row=links.get(params[0]);if(row)row.clicks++;
        return [{affectedRows:row?1:0}];
      }
      throw new Error('unexpected SQL');
    }
  };
}
function response() {
  return { headers:{},statusCode:200,body:null,
    setHeader(k,v){this.headers[k.toLowerCase()]=v;return this},
    status(n){this.statusCode=n;return this},
    json(o){this.body=o;return this},
    send(t){this.body=t;return this},end(){return this}
  };
}

test('normalizes HTTP and HTTPS and rejects other schemes, invalid URLs, credentials and oversized values',()=>{
  assert.equal(normalizeUrl(' https://example.com/a?q=1#x '),'https://example.com/a?q=1#x');
  assert.equal(normalizeUrl('http://example.org'),'http://example.org/');
  for (const bad of [null, 1, {}, '', 'example.org', 'ftp://example.com', 'javascript:alert(1)', 'data:text/plain,x', 'https://', 'https://u:p@example.com', 'https://example.com/\nabc','https://example.com/'+'a'.repeat(500),'https://example.com/'+'é'.repeat(200)]) assert.equal(normalizeUrl(bad),null,String(bad));
  assert.equal(normalizeUrl('https://example.com/?q=%27%3B--'),'https://example.com/?q=%27%3B--');
});
test('cryptographic codes are six alphanumeric characters',()=>{
  for(let i=0;i<1000;i++)assert.match(randomCode(),CODE_PATTERN);
});
test('insertion binds parameters and retries UNIQUE collisions',async()=>{
  const db=fakeDb();db.links.set('Aa1234',{url:'https://existing.example/',clicks:0});
  const codes=['Aa1234','Bb5678'];
  const code=await createLink(db,'https://example.com/?q=%27%3B--',()=>codes.shift());
  assert.equal(code,'Bb5678');
  assert.equal(db.statements.length,2);
  assert.deepEqual(db.statements[1].params,['Bb5678','https://example.com/?q=%27%3B--']);
  assert.equal(db.links.get('Aa1234').url,'https://existing.example/');
});
test('collision retries are bounded, other database failures are not retried',async()=>{
  const db=fakeDb();db.links.set('aabbcc',{url:'https://a.example/',clicks:0});
  await assert.rejects(createLink(db,'https://b.example/',()=> 'aabbcc'),{code:'CODE_RETRY_LIMIT'});
  assert.equal(db.statements.length,MAX_ATTEMPTS);
  let count=0;
  await assert.rejects(createLink({async execute(){count++;throw Object.assign(new Error('db failure'),{code:'ER_ACCESS_DENIED_ERROR'})}},'https://a.example/'),{code:'ER_ACCESS_DENIED_ERROR'});
  assert.equal(count,1);
});
test('GET resolves exact case-sensitive code and atomically increments clicks',async()=>{
  const db=fakeDb();db.links.set('Aa1234',{url:'https://example.com/',clicks:0});
  assert.equal(await resolveLink(db,'aa1234'),null);
  await Promise.all(Array.from({length:24},()=>resolveLink(db,'Aa1234')));
  assert.equal(db.links.get('Aa1234').clicks,24);
  assert(db.statements.some(x=>x.sql==='UPDATE links SET clicks = clicks + 1 WHERE code = ?'));
});
test('POST creates a link, returns 201; GET redirects with 302, increments clicks and disables caching',async()=>{
  const db=fakeDb(),create=createHandler(()=>db,()=> 'Xy7890'),go=goHandler(()=>db);
  const a=response();await create({method:'POST',body:{url:'https://example.com/path?a=2'}},a);
  assert.equal(a.statusCode,201);assert.deepEqual(a.body,{code:'Xy7890',path:'/Xy7890'});
  const b=response();await go({method:'GET',query:{code:a.body.code}},b);
  assert.equal(b.statusCode,302);assert.equal(b.headers.location,'https://example.com/path?a=2');assert.equal(b.headers['cache-control'],'no-store');assert.equal(db.links.get('Xy7890').clicks,1);
});
test('invalid inputs and methods return 400, 404, or 405 without touching the database',async()=>{
  const fail=()=>{throw new Error('DB should not be called')};
  const create=createHandler(fail),go=goHandler(fail);
  for(const [req,status] of [[{method:'GET'},405],[{method:'POST',body:'{'},400],[{method:'POST',body:{url:'javascript:alert(1)'}},400],[{method:'POST',body:{}},400]]) {const r=response();await create(req,r);assert.equal(r.statusCode,status);}
  for(const [req,status] of [[{method:'POST',query:{code:'Ab1234'}},405],[{method:'GET',query:{code:'a'}},404],[{method:'GET',query:{code:['Ab1234']}},404],[{method:'GET',query:{code:"' OR 1"}},404]]) {const r=response();await go(req,r);assert.equal(r.statusCode,status);}
});
test('missing link returns 404; database failures return a generic message, not secrets',async()=>{
  const db=fakeDb(),go=goHandler(()=>db),r=response();await go({method:'GET',query:{code:'ZZzz99'}},r);assert.equal(r.statusCode,404);
  const err=response();await createHandler(()=>{throw Object.assign(new Error('secret-password'),{code:'DB_CONFIG'})})({method:'POST',body:{url:'https://example.com'}},err);assert.equal(err.statusCode,503);assert(!JSON.stringify(err.body).includes('secret-password'));
});
