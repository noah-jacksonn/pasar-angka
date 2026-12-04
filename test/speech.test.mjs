import assert from 'node:assert/strict';
import test from 'node:test';
import {matchesSpeech} from '../public/engine.mjs';
import {recordAnswer,stopRecording} from '../public/speech.mjs';

test('Scribe connects in Indonesian and reports the finished transcript once',async t=>{
  let socket;
  class Socket extends EventTarget {
    constructor(url){super();this.url=new URL(url);socket=this;}
    close(){this.closed=true;}
    transcript(type,text){
      this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({message_type:type,text})}));
    }
  }
  globalThis.location={origin:'https://game.test'};
  t.after(()=>{delete globalThis.location;});
  const original=globalThis.WebSocket;
  globalThis.WebSocket=Socket;
  t.after(()=>{globalThis.WebSocket=original;});
  t.after(stopRecording);
  const events=[];
  const ui={
    partial:text=>events.push(['partial',text]),
    heard:text=>events.push(['heard',text]),
    failed:assert.fail,cancelled(){}
  };
  for(const finalEvent of ['partial_transcript','committed_transcript','final_transcript']){
    events.length=0;
    await recordAnswer(ui,text=>matchesSpeech(text,20));
    assert.equal(socket.url.origin,'wss://game.test');
    socket.transcript('partial_transcript','dua');
    assert.deepEqual(events,[['partial','dua']]);
    socket.transcript(finalEvent,'dua puluh');
    assert.deepEqual(events,[['partial','dua'],['heard','dua puluh']]);
    socket.transcript('committed_transcript','dua puluh');
    assert.deepEqual(events,[['partial','dua'],['heard','dua puluh']]);
    assert.ok(socket.closed);
  }
});

test('waits for recall and joins words across a long pause',async t=>{
  const {Scribe}=await import('../public/vendor/scribe/client.mjs');
  t.mock.timers.enable({apis:['setTimeout']});
  globalThis.location={origin:'https://game.test'};
  t.after(()=>{delete globalThis.location;});
  const handlers=new Map(),heard=[];
  const connection={on:(event,callback)=>handlers.set(event,callback),commit:t.mock.fn(),close:t.mock.fn()};
  t.mock.method(Scribe,'connect',()=>connection);
  t.after(stopRecording);
  const ui={started(){},finishing(){},partial(){},heard:text=>heard.push(text),failed:assert.fail,cancelled(){}};
  await recordAnswer(ui,text=>text==='empat puluh ribu');
  handlers.get('audio_started')();
  t.mock.timers.tick(80_000);
  handlers.get('committed_transcript')({text:'empat puluh'});
  t.mock.timers.tick(85_000);
  assert.equal(connection.commit.mock.callCount(),0);
  assert.equal(connection.close.mock.callCount(),0);
  handlers.get('partial_transcript')({text:'ribu'});
  assert.deepEqual(heard,['empat puluh ribu']);
  handlers.get('committed_transcript')({text:'ribu'});
  assert.deepEqual(heard,['empat puluh ribu']);
  assert.equal(connection.close.mock.callCount(),1);
  t.mock.timers.tick(90_000);
  assert.equal(connection.commit.mock.callCount(),0);
});
