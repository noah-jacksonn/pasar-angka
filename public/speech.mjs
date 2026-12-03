import {Scribe} from './vendor/scribe/client.mjs';

let active=null;
let speechUnavailable=false;
export const hasSpeech=()=>Boolean(navigator.mediaDevices?.getUserMedia && window.WebSocket && window.AudioWorkletNode);
export const canMixSpeech=()=>hasSpeech()&&!speechUnavailable;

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
      if(session.partial)session.ui.heard(session.partial);
      else session.ui.failed('Scribe did not hear a number. Try again.');
    }
  },4000);
  try{session.connection.commit();}catch{
    if(close(session))session.ui.failed('Scribe disconnected. Try again.');
  }
}
export async function recordAnswer(ui){
  stopRecording();
  const session={controller:new AbortController(),ui,partial:'',ready:false,finishing:false};
  active=session;
  function fail(message){if(close(session))ui.failed(message);}
  session.timer=setTimeout(()=>fail('Microphone setup timed out. Check microphone permission and try again.'),30000);
  try{
    const response=await fetch('/api/scribe-token',{
      method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:session.controller.signal
    });
    const data=await response.json();
    if(active!==session)return;
    if(!response.ok||typeof data.token!=='string'){
      if([401,403,503].includes(response.status))speechUnavailable=true;
      fail(data.error||'Could not start Scribe. Try again.');return;
    }
    const connection=Scribe.connect({
      token:data.token,modelId:'scribe_v3_live',languageCode:'id',commitStrategy:'vad',
      vadSilenceThresholdSecs:1.2,minSpeechDurationMs:80,filterBackgroundAudio:true,
      microphone:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,
        workletPaths:{scribeAudioProcessor:'/vendor/scribe/processor.js'}}
    });
    session.connection=connection;
    connection.on('audio_started',()=>{
      if(active!==session)return;
      session.ready=true;speechUnavailable=false;
      clearTimeout(session.timer);session.timer=setTimeout(finishRecording,20000);
      ui.started();
    });
    connection.on('partial_transcript',({text})=>{
      if(active!==session||!text?.trim())return;
      session.partial=text.trim();
      if(!session.finishing)ui.partial(session.partial);
    });
    function heard({text}){
      if(active!==session||!text?.trim())return;
      if(close(session))ui.heard(text.trim());
    }
    connection.on('final_transcript',heard);
    connection.on('committed_transcript',heard);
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
