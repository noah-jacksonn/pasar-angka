var w='Import the platform-specific entry point (e.g. @elevenlabs/client via the "browser" export).',C=w;function R(r){return new Error(`No ${r} registered. ${C}`)}var h=null;function T(r){h=r}function b(){if(!h)throw R("Scribe microphone implementation");return h}function A(r){let e=new Uint8Array(r);return btoa(String.fromCharCode(...e))}var l=new Map;function M(r,e){return e?`${r} ${e}`:r}async function y({worklet:r,name:e,key:i,sourceCode:t,path:n}){let s=l.get(i);if(s)return r.addModule(s);if(n)try{await r.addModule(n),l.set(i,n);return}catch(d){throw new Error(`Failed to load the ${e} worklet module from path: ${n}. Error: ${d}`)}let c=new Blob([t],{type:"application/javascript"}),o=URL.createObjectURL(c);try{await r.addModule(o),l.set(i,o);return}catch{URL.revokeObjectURL(o)}try{let m=`data:application/javascript;base64,${btoa(t)}`;await r.addModule(m),l.set(i,m)}catch{throw new Error(`Failed to load the ${e} worklet module. Make sure the browser supports AudioWorklets. If you are using a strict CSP, you may need to self-host the worklet files.`)}}function g(r,e,i){let t=`${r}@${e}`;return async(n,s,c)=>{await y({worklet:n.audioWorklet,name:r,key:M(t,s),sourceCode:i,path:s});try{return new AudioWorkletNode(n,t,c)}catch(o){throw s?new Error(`The ${r} worklet loaded from ${s} does not match this version of @elevenlabs/client: it did not register the "${t}" processor. Serve the copy of @elevenlabs/client/worklets/${r}.js from the installed version of the package.`,{cause:o}):o}}}var k=g("scribeAudioProcessor","bd293b92cef79b80",`/*
 * Scribe Audio Processor for converting microphone audio to PCM16 format
 * Supports resampling for browsers like Firefox that don't support
 * AudioContext sample rate constraints.
 * USED BY @elevenlabs/client
 */

class ScribeAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
    this.bufferSize = 4096; // Buffer size for optimal chunk transmission

    // Resampling state
    this.inputSampleRate = null;
    this.outputSampleRate = null;
    this.resampleRatio = 1;
    this.lastSample = 0;
    this.resampleAccumulator = 0;

    this.port.onmessage = ({ data }) => {
      if (data.type === "configure") {
        this.inputSampleRate = data.inputSampleRate;
        this.outputSampleRate = data.outputSampleRate;
        if (this.inputSampleRate && this.outputSampleRate) {
          this.resampleRatio = this.inputSampleRate / this.outputSampleRate;
        }
      }
    };
  }

  // Linear interpolation resampling
  resample(inputData) {
    if (this.resampleRatio === 1 || !this.inputSampleRate) {
      return inputData;
    }

    const outputSamples = [];

    for (let i = 0; i < inputData.length; i++) {
      const currentSample = inputData[i];

      // Generate output samples using linear interpolation
      while (this.resampleAccumulator < 1) {
        const interpolated =
          this.lastSample +
          (currentSample - this.lastSample) * this.resampleAccumulator;
        outputSamples.push(interpolated);
        this.resampleAccumulator += this.resampleRatio;
      }

      this.resampleAccumulator -= 1;
      this.lastSample = currentSample;
    }

    return new Float32Array(outputSamples);
  }

  process(inputs) {
    const input = inputs[0];
    if (input.length > 0) {
      let channelData = input[0]; // Get first channel (mono)

      // Resample if needed (for Firefox and other browsers that don't
      // support AudioContext sample rate constraints)
      if (this.resampleRatio !== 1) {
        channelData = this.resample(channelData);
      }

      // Add incoming audio to buffer
      for (let i = 0; i < channelData.length; i++) {
        this.buffer.push(channelData[i]);
      }

      // When buffer reaches threshold, convert and send
      if (this.buffer.length >= this.bufferSize) {
        const float32Array = new Float32Array(this.buffer);
        const int16Array = new Int16Array(float32Array.length);

        // Convert Float32 [-1, 1] to Int16 [-32768, 32767]
        for (let i = 0; i < float32Array.length; i++) {
          // Clamp the value to prevent overflow
          const sample = Math.max(-1, Math.min(1, float32Array[i]));
          // Scale to PCM16 range
          int16Array[i] = sample < 0 ? sample * 32768 : sample * 32767;
        }

        // Send to main thread as transferable ArrayBuffer
        this.port.postMessage(
          {
            audioData: int16Array.buffer
          },
          [int16Array.buffer]
        );

        // Clear buffer
        this.buffer = [];
      }
    }

    return true; // Continue processing
  }
}

registerProcessor("scribeAudioProcessor@bd293b92cef79b80", ScribeAudioProcessor);

`);var _=16e3,I=async(r,e)=>{let i,t,n,s,c=()=>{for(let o of i?.getTracks()??[])o.stop();n?.disconnect(),s?.disconnect(),t?.close()};try{i=await navigator.mediaDevices.getUserMedia({audio:{deviceId:r.deviceId,echoCancellation:r.echoCancellation??!0,noiseSuppression:r.noiseSuppression??!0,autoGainControl:r.autoGainControl??!0,channelCount:r.channelCount??1,sampleRate:{ideal:_}}});let[o]=i.getAudioTracks(),d=o?.getSettings().sampleRate;return t=new AudioContext(d?{sampleRate:d}:{}),s=await k(t,r.workletPaths?.scribeAudioProcessor),n=t.createMediaStreamSource(i),t.sampleRate!==_&&s.port.postMessage({type:"configure",inputSampleRate:t.sampleRate,outputSampleRate:_}),s.port.onmessage=m=>{e(A(m.data.audioData))},n.connect(s),t.state==="suspended"&&await t.resume(),{mediaStreamTrack:o,cleanup:c}}catch(o){throw c(),o}};var f=class{listeners=new Map;on(e,i){this.listeners.has(e)||this.listeners.set(e,new Set);let t=this.listeners.get(e);t&&t.add(i)}off(e,i){let t=this.listeners.get(e);t&&t.delete(i)}emit(e,...i){let t=this.listeners.get(e);t&&t.forEach(n=>{n(...i)})}};function D(r){return typeof r=="object"&&r!==null&&"message_type"in r&&"error"in r&&typeof r.message_type=="string"&&typeof r.error=="string"?r:{message_type:"error",error:r instanceof Error?r.message:String(r)}}var a;(function(r){r.SESSION_STARTED="session_started",r.AUDIO_STARTED="audio_started",r.PARTIAL_TRANSCRIPT="partial_transcript",r.FINAL_TRANSCRIPT="final_transcript",r.FINAL_TRANSCRIPT_WITH_TIMESTAMPS="final_transcript_with_timestamps",r.COMMITTED_TRANSCRIPT="committed_transcript",r.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS="committed_transcript_with_timestamps",r.COMMITTED_TRANSCRIPT_ENTITIES="committed_transcript_entities",r.EDITED_TRANSCRIPT="edited_transcript",r.REDACTED_TRANSCRIPT="redacted_transcript",r.DIARIZED_TRANSCRIPT="diarized_transcript",r.SPEAKERS_MERGED="speakers_merged",r.SPEAKER_NAMES="speaker_names",r.AUTH_ERROR="auth_error",r.ERROR="error",r.OPEN="open",r.CLOSE="close",r.QUOTA_EXCEEDED="quota_exceeded",r.COMMIT_THROTTLED="commit_throttled",r.TRANSCRIBER_ERROR="transcriber_error",r.UNACCEPTED_TERMS="unaccepted_terms",r.RATE_LIMITED="rate_limited",r.INPUT_ERROR="input_error",r.INVALID_REQUEST="invalid_request",r.QUEUE_OVERFLOW="queue_overflow",r.RESOURCE_EXHAUSTED="resource_exhausted",r.SESSION_TIME_LIMIT_EXCEEDED="session_time_limit_exceeded",r.CHUNK_SIZE_EXCEEDED="chunk_size_exceeded",r.INSUFFICIENT_AUDIO_ACTIVITY="insufficient_audio_activity"})(a||(a={}));var u=class{websocket=null;eventEmitter=new f;currentSampleRate=16e3;_muted=!1;microphoneAudioStarted=!1;_closed=!1;_audioCleanup;_mediaStreamTrack;constructor(e){this.currentSampleRate=e}get isMuted(){return this._muted}getMediaStreamTrackForMute(e){if(!this._mediaStreamTrack)throw new Error(`Cannot ${e} audio without an active microphone MediaStreamTrack. mute() and unmute() are only supported for microphone connections.`);return this._mediaStreamTrack}mute(){let e=this.getMediaStreamTrackForMute("mute");this._muted=!0,e.enabled=!1}unmute(){let e=this.getMediaStreamTrackForMute("unmute");this._muted=!1,e.enabled=!0}setWebSocket(e){this.websocket=e,this.websocket.readyState===WebSocket.OPEN?this.eventEmitter.emit(a.OPEN):this.websocket.addEventListener("open",()=>{this.eventEmitter.emit(a.OPEN)}),this.websocket.addEventListener("message",i=>{try{let t=JSON.parse(i.data);switch(t.message_type){case"session_started":this.eventEmitter.emit(a.SESSION_STARTED,t);break;case"partial_transcript":this.eventEmitter.emit(a.PARTIAL_TRANSCRIPT,t);break;case"final_transcript":this.eventEmitter.emit(a.FINAL_TRANSCRIPT,t);break;case"final_transcript_with_timestamps":this.eventEmitter.emit(a.FINAL_TRANSCRIPT_WITH_TIMESTAMPS,t);break;case"committed_transcript":this.eventEmitter.emit(a.COMMITTED_TRANSCRIPT,t);break;case"committed_transcript_with_timestamps":this.eventEmitter.emit(a.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS,t);break;case"committed_transcript_entities":this.eventEmitter.emit(a.COMMITTED_TRANSCRIPT_ENTITIES,t);break;case"edited_transcript":this.eventEmitter.emit(a.EDITED_TRANSCRIPT,t);break;case"redacted_transcript":this.eventEmitter.emit(a.REDACTED_TRANSCRIPT,t);break;case"diarized_transcript":this.eventEmitter.emit(a.DIARIZED_TRANSCRIPT,t);break;case"speakers_merged":this.eventEmitter.emit(a.SPEAKERS_MERGED,t);break;case"speaker_names":this.eventEmitter.emit(a.SPEAKER_NAMES,t);break;case"auth_error":this.eventEmitter.emit(a.AUTH_ERROR,t),this.eventEmitter.emit(a.ERROR,t);break;case"quota_exceeded":this.eventEmitter.emit(a.QUOTA_EXCEEDED,t),this.eventEmitter.emit(a.ERROR,t);break;case"commit_throttled":this.eventEmitter.emit(a.COMMIT_THROTTLED,t),this.eventEmitter.emit(a.ERROR,t);break;case"transcriber_error":this.eventEmitter.emit(a.TRANSCRIBER_ERROR,t),this.eventEmitter.emit(a.ERROR,t);break;case"unaccepted_terms":this.eventEmitter.emit(a.UNACCEPTED_TERMS,t),this.eventEmitter.emit(a.ERROR,t);break;case"rate_limited":this.eventEmitter.emit(a.RATE_LIMITED,t),this.eventEmitter.emit(a.ERROR,t);break;case"input_error":this.eventEmitter.emit(a.INPUT_ERROR,t),this.eventEmitter.emit(a.ERROR,t);break;case"invalid_request":this.eventEmitter.emit(a.INVALID_REQUEST,t),this.eventEmitter.emit(a.ERROR,t);break;case"queue_overflow":this.eventEmitter.emit(a.QUEUE_OVERFLOW,t),this.eventEmitter.emit(a.ERROR,t);break;case"resource_exhausted":this.eventEmitter.emit(a.RESOURCE_EXHAUSTED,t),this.eventEmitter.emit(a.ERROR,t);break;case"session_time_limit_exceeded":this.eventEmitter.emit(a.SESSION_TIME_LIMIT_EXCEEDED,t),this.eventEmitter.emit(a.ERROR,t);break;case"chunk_size_exceeded":this.eventEmitter.emit(a.CHUNK_SIZE_EXCEEDED,t),this.eventEmitter.emit(a.ERROR,t);break;case"insufficient_audio_activity":this.eventEmitter.emit(a.INSUFFICIENT_AUDIO_ACTIVITY,t),this.eventEmitter.emit(a.ERROR,t);break;case"error":this.eventEmitter.emit(a.ERROR,t);break;default:console.warn("Unknown message type:",t)}}catch(t){console.error("Failed to parse WebSocket message:",t,i.data),this._emitError(new Error(`Failed to parse message: ${t}`))}}),this.websocket.addEventListener("error",i=>{this._closed||(console.error("WebSocket error:",i),this._emitError(new Error("WebSocket error")))}),this.websocket.addEventListener("close",i=>{let t=this._closed;if(this._closed=!0,!t&&(console.log(`WebSocket closed: code=${i.code}, reason="${i.reason}", wasClean=${i.wasClean}`),!i.wasClean||i.code!==1e3&&i.code!==1005)){let n=`WebSocket closed unexpectedly: ${i.code} - ${i.reason||"No reason provided"}`;console.error(n),this._emitError(new Error(n))}this._audioCleanup&&(this._audioCleanup(),this._audioCleanup=void 0),this.eventEmitter.emit(a.CLOSE,i)})}on(e,i){this.eventEmitter.on(e,i)}off(e,i){this.eventEmitter.off(e,i)}_emitMicrophoneAudioStarted(){this._closed||this.microphoneAudioStarted||(this.microphoneAudioStarted=!0,this.eventEmitter.emit(a.AUDIO_STARTED))}_emitError(e){this.eventEmitter.emit(a.ERROR,D(e))}send(e){if(!this.websocket||this.websocket.readyState!==WebSocket.OPEN)throw new Error("WebSocket is not connected");let i={message_type:"input_audio_chunk",audio_base_64:e.audioBase64,commit:e.commit??!1,sample_rate:e.sampleRate??this.currentSampleRate,previous_text:e.previousText};this.websocket.send(JSON.stringify(i))}commit(){if(!this.websocket||this.websocket.readyState!==WebSocket.OPEN)throw new Error("WebSocket is not connected");let e={message_type:"input_audio_chunk",audio_base_64:"",commit:!0,sample_rate:this.currentSampleRate};this.websocket.send(JSON.stringify(e))}close(){this._closed=!0,this._audioCleanup&&(this._audioCleanup(),this._audioCleanup=void 0),this.websocket&&this.websocket.close(1e3,"User ended session")}};var S;(function(r){r.PCM_8000="pcm_8000",r.PCM_16000="pcm_16000",r.PCM_22050="pcm_22050",r.PCM_24000="pcm_24000",r.PCM_44100="pcm_44100",r.PCM_48000="pcm_48000",r.ULAW_8000="ulaw_8000"})(S||(S={}));var E;(function(r){r.MANUAL="manual",r.VAD="vad"})(E||(E={}));var p=class r{static DEFAULT_BASE_URI="wss://api.elevenlabs.io";static getWebSocketUri(e=r.DEFAULT_BASE_URI){return`${e}/v1/speech-to-text/realtime`}static buildWebSocketUri(e){let i=r.getWebSocketUri(e.baseUri),t=new URLSearchParams;if(t.append("model_id",e.modelId),t.append("token",e.token),e.commitStrategy!==void 0&&t.append("commit_strategy",e.commitStrategy),e.audioFormat!==void 0&&t.append("audio_format",e.audioFormat),e.vadSilenceThresholdSecs!==void 0){if(e.vadSilenceThresholdSecs<.3||e.vadSilenceThresholdSecs>3)throw new Error("vadSilenceThresholdSecs must be between 0.3 and 3.0");t.append("vad_silence_threshold_secs",e.vadSilenceThresholdSecs.toString())}if(e.vadThreshold!==void 0){if(e.vadThreshold<.1||e.vadThreshold>.9)throw new Error("vadThreshold must be between 0.1 and 0.9");t.append("vad_threshold",e.vadThreshold.toString())}if(e.minSpeechDurationMs!==void 0){if(e.minSpeechDurationMs<50||e.minSpeechDurationMs>2e3)throw new Error("minSpeechDurationMs must be between 50 and 2000");t.append("min_speech_duration_ms",e.minSpeechDurationMs.toString())}if(e.minSilenceDurationMs!==void 0){if(e.minSilenceDurationMs<50||e.minSilenceDurationMs>2e3)throw new Error("minSilenceDurationMs must be between 50 and 2000");t.append("min_silence_duration_ms",e.minSilenceDurationMs.toString())}if(e.languageCode!==void 0&&t.append("language_code",e.languageCode),e.secondaryLanguages!==void 0)for(let s of e.secondaryLanguages)t.append("secondary_languages",s);if(e.includeTimestamps!==void 0&&t.append("include_timestamps",e.includeTimestamps?"true":"false"),e.includeLanguageDetection!==void 0&&t.append("include_language_detection",e.includeLanguageDetection?"true":"false"),e.keyterms!==void 0)for(let s of e.keyterms)t.append("keyterms",s);if(e.noVerbatim!==void 0&&t.append("no_verbatim",e.noVerbatim?"true":"false"),e.diarize!==void 0&&t.append("diarize",e.diarize?"true":"false"),e.inferSpeakerNames!==void 0&&t.append("infer_speaker_names",e.inferSpeakerNames?"true":"false"),e.entityDetection!==void 0){let s=Array.isArray(e.entityDetection)?e.entityDetection:[e.entityDetection];for(let c of s)t.append("entity_detection",c)}if(e.entityRedaction!==void 0){let s=Array.isArray(e.entityRedaction)?e.entityRedaction:[e.entityRedaction];for(let c of s)t.append("entity_redaction",c)}e.entityRedactionMode!==void 0&&t.append("entity_redaction_mode",e.entityRedactionMode),e.transcriptEdit!==void 0&&t.append("transcript_edit",e.transcriptEdit),e.filterBackgroundAudio!==void 0&&t.append("filter_background_audio",e.filterBackgroundAudio?"true":"false"),e.enableLogging!==void 0&&t.append("enable_logging",e.enableLogging?"true":"false");let n=t.toString();return n?`${i}?${n}`:i}static connect(e){if(!e.modelId)throw new Error("modelId is required");let i="microphone"in e&&e.microphone?16e3:e.sampleRate,t=new u(i),n=r.buildWebSocketUri(e),s=new WebSocket(n);return"microphone"in e&&e.microphone&&s.addEventListener("open",()=>{r.streamFromMicrophone(e,t)}),t.setWebSocket(s),t}static async streamFromMicrophone(e,i){try{let t=b(),n=e.previousText,s=await t(e.microphone??{},c=>{i._closed||(i.send({audioBase64:c,previousText:n}),i._emitMicrophoneAudioStarted(),n=void 0)});i._mediaStreamTrack=s.mediaStreamTrack,i._audioCleanup=s.cleanup,i._closed&&(s.cleanup(),i._audioCleanup=void 0)}catch(t){console.error("Failed to start microphone streaming:",t),i._emitError(t),i.close()}}};T(I);export{p as Scribe};
