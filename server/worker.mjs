function json(value,status=200){
  return Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
}
export async function mintToken(request,env){
  if(request.method!=='POST')return json({error:'Use POST.'},405);
  if(!request.headers.get('oai-authenticated-user-id'))return json({error:'Sign in to the game to use the microphone.'},401);
  if(request.headers.get('sec-fetch-site')==='cross-site'||request.headers.get('content-type')!=='application/json')return json({error:'Open the game to use the microphone.'},403);
  if(!env.ELEVENLABS_API_KEY)return json({error:'The speech service is not configured.'},503);
  try{
    const res=await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe',{
      method:'POST',headers:{'xi-api-key':env.ELEVENLABS_API_KEY},signal:AbortSignal.timeout(10000)
    });
    if(res.status===429)return json({error:'Scribe is busy. Try again in a moment.'},429);
    if(res.ok){
      const {token}=await res.json();
      if(typeof token==='string'&&token.length)return json({token});
    }
  }catch{}
  return json({error:'Could not connect to ElevenLabs Scribe. Please try again.'},502);
}

export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==='/api/scribe-token')return mintToken(request,env);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
    const file=assets[path==='/'?'/index.html':path];
    if(!file)return new Response('Page not found',{status:404});
    const [type,data]=file;
    const body=request.method==='HEAD'?null:Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
    return new Response(body,{headers:{'Content-Type':type,'Cache-Control':'private, no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
