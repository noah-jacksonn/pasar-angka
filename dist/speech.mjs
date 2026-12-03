const Recognition=window.SpeechRecognition??window.webkitSpeechRecognition;
let active=null,notifyStop=null;
let blocked=false;
export const hasSpeech=()=>Boolean(Recognition);
export const canMixSpeech=()=>hasSpeech()&&!blocked;

export function stopRecording(){
  if(!active)return;
  const session=active;
  active=null;
  notifyStop?.();notifyStop=null;
  session.onstart=session.onresult=session.onend=session.onerror=null;
  try{session.abort();}catch{}
}

// Recognition starts only from the player's microphone button. The player
// confirms the transcript before it affects a score.
export function recordAnswer({started,heard,failed,cancelled}){
  stopRecording();
  try{
    const session=new Recognition();
    active=session;notifyStop=cancelled;
    session.lang='id-ID';session.interimResults=false;session.continuous=false;
    session.onstart=()=>{if(active===session){blocked=false;started();}};
    session.onresult=e=>{
      if(active!==session)return;
      const transcript=e.results[e.resultIndex??0]?.[0]?.transcript?.trim();
      stopRecording();
      if(transcript)heard(transcript);
      else failed('No words came through. Try again.');
    };
    session.onerror=e=>{
      if(active!==session)return;
      const messages={
        'not-allowed':'Microphone permission is off. Allow it in your browser or type this answer.',
        'service-not-allowed':'Your browser cannot use its speech service here. Try typing.',
        'audio-capture':'No microphone is available. Connect one or type this answer.',
        'language-not-supported':'Indonesian recognition is unavailable here. Try typing.',
        network:'The speech service could not connect. Try again or type.',
        'no-speech':'No speech detected. Try again when you’re ready.'
      };
      if(['not-allowed','service-not-allowed','audio-capture','language-not-supported'].includes(e.error))blocked=true;
      stopRecording();failed(messages[e.error]??'Speech recognition stopped. Try again or type.');
    };
    session.onend=()=>{if(active===session){active=null;notifyStop=null;failed('No words came through. Try again.');}};
    session.start();
  }catch{stopRecording();failed('The microphone could not start. Try again or type.');}
}
