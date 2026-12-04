function json(value,status=200){
  return Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
}
const DAILY_SECONDS=2*60*60;
const WINDOW_SECONDS=30;
const LIMIT_MESSAGE="The shared mic time is in use or used up. Type your answer or try again later. The daily budget resets at 00:00 UTC.";

// Hold time before opening or extending a connection. The single statement also
// accounts for up to two minutes per legacy token already issued on rollout day.
export async function reserveTime(db,day,id){
  const result=await db.prepare(`
    WITH remaining AS (
      SELECT MIN(?1, ?2 - COALESCE(SUM(seconds),0) -
        120 * COALESCE((SELECT starts FROM voice_budget WHERE day=?3),0)) AS grant_seconds
      FROM voice_sessions WHERE day=?3
    )
    INSERT INTO voice_sessions (day,id,seconds)
    SELECT ?3,?4,grant_seconds FROM remaining WHERE grant_seconds>0
    ON CONFLICT(day,id) DO UPDATE SET seconds=voice_sessions.seconds+excluded.seconds
    RETURNING seconds
  `).bind(WINDOW_SECONDS,DAILY_SECONDS,day,id).first();
  return result?.seconds??0;
}
export function settleTime(db,day,id,used){
  return db.prepare('UPDATE voice_sessions SET seconds=MIN(seconds,?) WHERE day=? AND id=?')
    .bind(used,day,id).run();
}

export async function openScribe(apiKey){
  const url=new URL('https://api.elevenlabs.io/v1/speech-to-text/realtime');
  url.search=new URLSearchParams({model_id:'scribe_v3_live',language_code:'id',audio_format:'pcm_16000',
    commit_strategy:'vad',vad_silence_threshold_secs:'2.5',min_speech_duration_ms:'80',filter_background_audio:'true'}).toString();
  const controller=new AbortController();
  const setupTimeout=setTimeout(()=>controller.abort(),10_000);
  try{
    const response=await fetch(url,{headers:{Upgrade:'websocket','xi-api-key':apiKey},signal:controller.signal});
    if(!response.webSocket)throw Error('Could not connect to Scribe.');
    return response.webSocket;
  }finally{
    // Aborting the upgrade request would also disconnect its live WebSocket.
    clearTimeout(setupTimeout);
  }
}

export async function serveVoice(request,env,ctx){
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'A microphone connection is required.'},426);
  if(request.headers.get('Origin')!==new URL(request.url).origin)return json({error:'Open the game to use the microphone.'},403);
  const [client,peer]=Object.values(new WebSocketPair());
  peer.accept();
  const unavailable=(message)=>{
    peer.send(JSON.stringify({message_type:'error',error:message}));
    peer.close(1000,'Voice unavailable');
  };
  async function connect(){
    if(!env.DB||!env.ELEVENLABS_API_KEY){unavailable('Voice practice is unavailable. Type your answer.');return;}
    const day=new Date().toISOString().slice(0,10),id=crypto.randomUUID();
    const midnight=Date.parse(day+'T00:00:00Z')+86400000;
    let start=0,held=0,audioBytes=0,provider,closed=false,expiry,renewal,pending;
    function close(message){
      if(closed)return;
      closed=true;
      clearTimeout(expiry);clearTimeout(renewal);
      if(provider)provider.close(1000,'Practice ended');
      if(peer.readyState===1){
        if(message)unavailable(message);
        else peer.close(1000,'Practice ended');
      }
      const used=start?Math.ceil(Math.max((Date.now()-start)/1000,audioBytes/32000)):0;
      ctx.waitUntil(Promise.resolve(pending).catch(()=>{}).then(()=>settleTime(env.DB,day,id,used)));
    }
    function deadline(){return Math.min(start+held*1000,midnight);}
    function schedule(){
      const left=deadline()-Date.now();
      clearTimeout(expiry);
      expiry=setTimeout(()=>close(LIMIT_MESSAGE),Math.max(0,left));
      if(left<=5000||deadline()===midnight)return;
      renewal=setTimeout(async()=>{
        try{
          pending=reserveTime(env.DB,day,id);
          const total=await pending;
          if(!closed&&total>held){held=total;schedule();}
        }catch{/* The existing deadline still closes both sockets. */}
      },left-5000);
    }
    peer.addEventListener('close',()=>close());
    peer.addEventListener('error',()=>close());
    try{
      pending=reserveTime(env.DB,day,id);
      held=await pending;
      if(closed)return;
      if(!held){close(LIMIT_MESSAGE);return;}
      // The server owns the provider connection and measures when it closes.
      start=Date.now();schedule();
      provider=await openScribe(env.ELEVENLABS_API_KEY);
      provider.accept();
      if(closed){provider.close(1000,'Practice ended');return;}
      provider.addEventListener('message',event=>{
        if(!closed)peer.send(event.data);
      });
      provider.addEventListener('close',()=>close());
      provider.addEventListener('error',()=>close('Scribe disconnected. Try again or type instead.'));
      peer.addEventListener('message',event=>{
        if(closed)return;
        try{
          if(Date.now()>=deadline()){close(LIMIT_MESSAGE);return;}
          if(typeof event.data!=='string'||event.data.length>96000)throw Error();
          const chunk=JSON.parse(event.data),audio=chunk.audio_base_64;
          if(chunk.message_type!=='input_audio_chunk'||typeof audio!=='string')throw Error();
          const bytes=atob(audio).length;
          if((audioBytes+bytes)/32000>Math.min(held,(Date.now()-start)/1000+2))throw Error();
          provider.send(JSON.stringify({message_type:'input_audio_chunk',audio_base_64:audio,sample_rate:16000,commit:chunk.commit===true}));
          audioBytes+=bytes;
        }catch{close('Could not stream microphone audio. Try again.');}
      });
    }catch{close('Could not connect to Scribe. Try again or type instead.');}
  }
  await connect();
  return new Response(null,{status:101,webSocket:client});
}

export default {
  async fetch(request,env,ctx){
    const path=new URL(request.url).pathname;
    if(path==='/v1/speech-to-text/realtime')return serveVoice(request,env,ctx);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
    const file=assets[path==='/'?'/index.html':path];
    if(!file)return new Response('Page not found',{status:404});
    const [type,data]=file;
    const body=request.method==='HEAD'?null:Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
    return new Response(body,{headers:{'Content-Type':type,'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
