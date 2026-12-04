import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {mintToken} from '../server/worker.mjs';

const request=()=>new Request('https://example.test/api/scribe-token',{
  method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
});

test('public voice starts share one daily allowance and have a provider-enforced time limit',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(await readFile(new URL('../drizzle/0000_voice_budget.sql',import.meta.url),'utf8'));
  db.exec("INSERT INTO voice_budget VALUES (date('now','-1 day'),60),(date('now'),59)");
  const env={ELEVENLABS_API_KEY:'test',DB:{prepare:sql=>({
    bind:(...params)=>({first:async()=>db.prepare(sql).get(...params)})
  })}};
  const provider=t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.searchParams.get('max_session_duration_seconds'),'120');
    return Response.json({token:'example'});
  });
  const responses=await Promise.all([mintToken(request(),env),mintToken(request(),env)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,429]);
  assert.equal((await responses.find(r=>r.status===429).json()).code,'daily_voice_limit');
  assert.equal(provider.mock.callCount(),1);
  assert.equal((await mintToken(request(),{ELEVENLABS_API_KEY:'test'})).status,503);
  assert.equal(provider.mock.callCount(),1);
});
