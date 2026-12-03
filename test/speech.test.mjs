import assert from 'node:assert/strict';
import test from 'node:test';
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
  t.mock.method(globalThis,'fetch',async()=>Response.json({token:'test-token'}));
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
  for(const finalEvent of ['committed_transcript','final_transcript']){
    events.length=0;
    await recordAnswer(ui);
    assert.equal(socket.url.searchParams.get('language_code'),'id');
    socket.transcript('partial_transcript','dua');
    assert.deepEqual(events,[['partial','dua']]);
    socket.transcript(finalEvent,'dua puluh');
    socket.transcript('committed_transcript','dua puluh');
    assert.deepEqual(events,[['partial','dua'],['heard','dua puluh']]);
    assert.ok(socket.closed);
  }
});
