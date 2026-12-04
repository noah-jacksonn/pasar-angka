import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {openScribe,reserveTime,settleTime,serveVoice} from '../server/worker.mjs';

test('the setup timeout cancels a stalled upgrade and leaves a connected mic open',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const socket={},signals=[];
  t.mock.method(globalThis,'fetch',async(url,{signal})=>{
    signals.push(signal);
    if(signals.length===1){
      await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    }
    return {webSocket:socket};
  });
  const stalled=assert.rejects(openScribe('key'),{name:'AbortError'});
  t.mock.timers.tick(10_000);
  assert.ok(signals[0].aborted);
  await stalled;
  assert.equal(await openScribe('key'),socket);
  t.mock.timers.tick(90_000);
  assert.equal(signals[1].aborted,false);
});

async function database(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const file of ['0000_voice_budget','0001_voice_sessions']){
    db.exec(await readFile(new URL('../drizzle/'+file+'.sql',import.meta.url),'utf8'));
  }
  return {sql:db,prepare:sql=>({bind:(...args)=>({
    first:async()=>db.prepare(sql).get(...args),run:async()=>db.prepare(sql).run(...args)
  })})};
}
const day='2026-12-04';
test('short answers release the balance and can exceed sixty starts',async t=>{
  const db=await database(t);
  for(let i=0;i<65;i++){
    assert.equal(await reserveTime(db,day,String(i)),30);
    await settleTime(db,day,String(i),5);
  }
  assert.equal(db.sql.prepare('SELECT SUM(seconds) AS total FROM voice_sessions').get().total,325);
});
test('reserves the final seconds atomically, renews, and resets on the next UTC day',async t=>{
  const db=await database(t);
  db.sql.prepare('INSERT INTO voice_budget VALUES (?,?)').run(day,1);
  db.sql.prepare('INSERT INTO voice_sessions VALUES (?,?,?)').run(day,'used',7030);
  assert.equal(await reserveTime(db,day,'a'),30);
  assert.deepEqual(await Promise.all([reserveTime(db,day,'a'),reserveTime(db,day,'b')]),[50,0]);
  await settleTime(db,day,'a',8);
  assert.equal(await reserveTime(db,day,'b'),30);
  assert.equal(await reserveTime(db,'2026-12-05','a'),30);
});

test('the relay fixes the Indonesian model, stops at the budget, and refuses new sessions',async t=>{
  const DB=await database(t),today=new Date().toISOString().slice(0,10);
  DB.sql.prepare('INSERT INTO voice_sessions VALUES (?,?,?)').run(today,'used',7198);
  class Socket extends EventTarget {
    readyState=1;messages=[];
    accept(){}
    send(data){this.messages.push(JSON.parse(data));}
    close(){this.readyState=3;}
  }
  let peer;
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=peer=new Socket();}};
  t.after(()=>{delete globalThis.WebSocketPair;});
  const provider=new Socket(),params=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.headers['xi-api-key'],'key');
    params.push(new URL(url).searchParams);
    return {webSocket:provider};
  });
  const request=new Request('https://game.test/v1/speech-to-text/realtime',{
    headers:{Origin:'https://game.test',Upgrade:'websocket'}
  });
  // Node's built-in Response rejects 101. The Worker runtime accepts an upgrade.
  const ResponseClass=globalThis.Response;
  globalThis.Response=class {constructor(body,options){Object.assign(this,options);}};
  t.after(()=>{globalThis.Response=ResponseClass;});
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
  const waiting=[],ctx={waitUntil:p=>waiting.push(p)},env={ELEVENLABS_API_KEY:'key',DB};
  const response=await serveVoice(request,env,ctx);
  assert.equal(response.status,101);
  assert.equal(params[0].get('language_code'),'id');
  assert.equal(params[0].get('model_id'),'scribe_v3_live');
  peer.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({message_type:'input_audio_chunk',audio_base_64:'AQI='})}));
  assert.equal(provider.messages[0].audio_base_64,'AQI=');
  provider.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({message_type:'partial_transcript',text:'empat'})}));
  assert.equal(peer.messages[0].text,'empat');
  t.mock.timers.tick(2000);
  await Promise.all(waiting);
  assert.equal(provider.readyState,3);
  assert.match(peer.messages.at(-1).error,/shared mic time/);
  await serveVoice(request,env,ctx);
  assert.match(peer.messages[0].error,/shared mic time/);
  await Promise.all(waiting);
  assert.equal(params.length,1);
});
