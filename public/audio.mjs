import {phrases,words} from './engine.mjs';
import {pronunciationVoices} from './pronunciation-voices.mjs';
let context,playing=[],serial=0,unlockListeners;
let lastNumber,voiceDirectory='audio/';
const clips = new Map();
function output() {
  context??=new (window.AudioContext||window.webkitAudioContext)();
  return context;
}
export function silence() {
  serial++;
  unlockListeners?.abort();
  for (const src of playing) {try {src.stop();}catch{}}
  playing=[];
  window.speechSynthesis?.cancel();
}
async function buffer(phrase,directory) {
  const path=directory+phrase.replaceAll(' ','-')+'.mp3';
  if(!clips.has(path)) {
    const job=fetch(path).then(res=>{
      if(!res.ok)throw Error('Clip unavailable');
      return res.arrayBuffer();
    }).then(bytes=>output().decodeAudioData(bytes));
    clips.set(path,job);
    job.catch(()=>clips.delete(path));
  }
  return clips.get(path);
}
export async function pronounce(n,onEnd,onBlocked) {
  silence();
  const id=serial;
  try {
    const ac=output();
    if(ac.state!=='running') {
      const listeners=new AbortController();
      unlockListeners=listeners;
      const resume=()=>ac.resume().catch(()=>{});
      for(const event of ['click','keydown','pointerup']) {
        document.addEventListener(event,resume,{capture:true,signal:listeners.signal});
      }
      if(!navigator.userActivation?.isActive)onBlocked?.(true);
      try {await ac.resume();} finally {listeners.abort();}
      if(id!==serial)return;
      onBlocked?.(false);
    }
    if(lastNumber!==n && pronunciationVoices.length){
      const voice=pronunciationVoices[Math.floor(Math.random()*pronunciationVoices.length)];
      voiceDirectory='audio/'+voice+'/';
    }
    lastNumber=n;
    const parts=phrases(n);
    const directory=voiceDirectory;
    let sounds;
    try {sounds=await Promise.all(parts.map(part=>buffer(part,directory)));}
    catch(error){
      if(directory==='audio/'||id!==serial)throw error;
      sounds=await Promise.all(parts.map(part=>buffer(part,'audio/')));
    }
    if(id!==serial)return;
    let t=ac.currentTime+0.03;
    sounds.forEach((clip,i)=>{
      const src=ac.createBufferSource(); src.buffer=clip;src.connect(ac.destination);
      playing.push(src);src.start(t);t+=clip.duration+0.025;
      if(i===sounds.length-1)src.onended=()=>{if(id===serial)onEnd(true);};
    });
  } catch {
    if(id!==serial)return;
    onBlocked?.(false);
    const voice=window.speechSynthesis?.getVoices().find(v=>/^id(?:-|_)/i.test(v.lang));
    if(!voice) {onEnd(false);return;}
    const u=new SpeechSynthesisUtterance(words(n));
    u.voice=voice;u.lang='id-ID';u.rate=.9;
    u.onend=()=>{if(id===serial)onEnd(true);};u.onerror=()=>{if(id===serial)onEnd(false);};
    window.speechSynthesis.speak(u);
  }
}
export function chime(ok) {
  try {
    const ac=output();ac.resume().catch(()=>{});
    (ok?[523.25,659.25,783.99]:[349.23,293.66]).forEach((f,i)=>{
      const osc=ac.createOscillator(),gain=ac.createGain(),t=ac.currentTime+i*.078;
      osc.type='sine';osc.frequency.value=f;
      gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.08,t+.012);
      gain.gain.exponentialRampToValueAtTime(.001,t+.16);
      osc.connect(gain);gain.connect(ac.destination);osc.start(t);osc.stop(t+.17);
    });
  } catch {}
}
