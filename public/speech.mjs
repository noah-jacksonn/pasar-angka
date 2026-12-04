import {Scribe} from './vendor/scribe/client.mjs';

const THINK_TIME_MS=90_000;
const CONTINUE_TIME_MS=20_000;

let active=null;
let speechUnavailable=false;
let exhaustedDay='';
export const hasSpeech=()=>Boolean(navigator.mediaDevices?.getUserMedia && window.WebSocket && window.AudioWorkletNode);
export const canMixSpeech=()=>hasSpeech()&&!speechUnavailable&&exhaustedDay!==new Date().toISOString().slice(0,10);

function close(session){
  if(active!==session)return false;
  active=null;
  clearTimeout(session.timer);
  session.controller.abort();
  session.connection?.close();
  return true;
}
export function stopRecording(){
  if(active){
    const session=active;
    if(close(session))session.ui.cancelled();
  }
}
export function finishRecording(){
  const session=active;
  if(!session?.ready||session.finishing)return;
  session.finishing=true;
  session.ui.finishing();
  clearTimeout(session.timer);
  session.timer=setTimeout(()=>{
    if(close(session)){
      const answer=[session.confirmed,session.partial].filter(Boolean).join(' ');
      if(answer)session.ui.heard(answer);
      else session.ui.failed('Scribe did not hear a number. Try again.');
    }
  },4000);
  try{session.connection.commit();}catch{
    if(close(session))session.ui.failed('Scribe disconnected. Try again.');
  }
}
export async function recordAnswer(ui,isComplete){
  stopRecording();
  const session={controller:new AbortController(),ui,confirmed:'',partial:'',ready:false,finishing:false};
  active=session;
  function waitForSpeech(delay){
    clearTimeout(session.timer);
    session.timer=setTimeout(finishRecording,delay);
  }
  function fail(message){if(close(session))ui.failed(message);}
  session.timer=setTimeout(()=>fail('Microphone setup timed out. Check microphone permission and try again.'),30000);
  try{
    const response=await fetch('/api/scribe-token',{
      method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:session.controller.signal
    });
    const data=await response.json();
    if(active!==session)return;
    if(!response.ok||typeof data.token!=='string'){
      if(data.code==='daily_voice_limit')exhaustedDay=new Date().toISOString().slice(0,10);
      if([401,403,503].includes(response.status))speechUnavailable=true;
      fail(data.error||'Could not start Scribe. Try again.');return;
    }
    const connection=Scribe.connect({
      token:data.token,modelId:'scribe_v3_live',languageCode:'id',commitStrategy:'vad',
      vadSilenceThresholdSecs:2.5,minSpeechDurationMs:80,filterBackgroundAudio:true,
      microphone:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,
        workletPaths:{scribeAudioProcessor:'/vendor/scribe/processor.js'}}
    });
    session.connection=connection;
    connection.on('audio_started',()=>{
      if(active!==session)return;
      session.ready=true;speechUnavailable=false;
      waitForSpeech(THINK_TIME_MS);
      ui.started();
    });
    connection.on('partial_transcript',({text})=>{
      if(active!==session||!text?.trim())return;
      if(session.partial===text.trim())return;
      session.partial=text.trim();
      const answer=[session.confirmed,session.partial].filter(Boolean).join(' ');
      if(isComplete?.(answer)){
        if(close(session))ui.heard(answer);
      }else if(!session.finishing){
        waitForSpeech(CONTINUE_TIME_MS);
        ui.partial(answer);
      }
    });
    function heard({text}){
      if(active!==session)return;
      const segment=text?.trim();
      if(segment){
        session.confirmed=[session.confirmed,segment].filter(Boolean).join(' ');
        session.partial='';
      }
      if(!session.confirmed)return;
      if(session.finishing || !isComplete || isComplete(session.confirmed)){
        if(close(session))ui.heard(session.confirmed);
      }else if(segment){
        // A pause can end a Scribe segment while the learner is still recalling the number.
        ui.partial(session.confirmed);
        waitForSpeech(CONTINUE_TIME_MS);
      }
    }
    connection.on('committed_transcript',heard);
    connection.on('final_transcript',heard);
    connection.on('error',error=>{
      if(active!==session)return;
      const reason=String(error?.error??error?.message??'');
      if(/permission|notallowed|not allowed|denied/i.test(reason)){
        speechUnavailable=true;
        fail('Allow microphone access in your browser, then try again.');
      }else if(/device|microphone|audio source/i.test(reason)){
        fail('Check that a microphone is connected and selected, then try again.');
      }else{
        fail('Scribe could not transcribe this answer. Try again or type instead.');
      }
    });
    connection.on('close',()=>fail('Scribe disconnected before finishing. Try again.'));
  }catch{
    fail('Could not open the speech connection. Try again or type instead.');
  }
}
