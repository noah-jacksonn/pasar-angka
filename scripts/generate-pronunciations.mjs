// Run from the game root. The key file should contain only the game's ElevenLabs API key.
// node scripts/generate-pronunciations.mjs --key-file <path>
import {execFileSync} from 'node:child_process';
import {mkdir, readFile, readdir, rename, rm, stat, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {parseArgs} from 'node:util';

const {values}=parseArgs({options:{'key-file':{type:'string'}}});
const key=(values['key-file']?await readFile(values['key-file'],'utf8'):process.env.INDONESIAN_GAME_ELEVENLABS_KEY)?.trim();
if(!key)throw new Error('Supply the dedicated game key with --key-file or INDONESIAN_GAME_ELEVENLABS_KEY.');
const model='eleven_v4';
const voices=[
  {name:'Maisie',folder:'maisie',id:'QtY3JBOUKEB5xzrRfOKc'},
  {name:'Sawyer',folder:'sawyer',id:'8dEUmyPMdDdK91vboYih'}
];
const audio='public/audio';
const files=(await readdir(audio)).filter(name=>name.endsWith('.mp3')).sort();
if(!files.length)throw new Error('No source phrases found. Run this script from the game root.');
execFileSync('ffmpeg',['-version'],{stdio:'ignore'});

async function generate(voice,file){
  const phrase=file.slice(0,-4).replaceAll('-',' ');
  const response=await fetch('https://api.elevenlabs.io/v1/text-to-dialogue?output_format=mp3_44100_128',{
    method:'POST',signal:AbortSignal.timeout(120000),
    headers:{'xi-api-key':key,'Content-Type':'application/json'},
    body:JSON.stringify({model_id:model,language_code:'id',inputs:[{text:phrase,voice_id:voice.id}]})
  });
  if(!response.ok)throw new Error('ElevenLabs returned HTTP '+response.status+' for '+voice.name+' / '+phrase);
  const original=Buffer.from(await response.arrayBuffer());
  // Trim only leading and trailing silence, leaving pauses within a phrase intact.
  return execFileSync('ffmpeg',['-nostdin','-v','error','-i','pipe:0','-map','0:a:0',
    '-af','silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse',
    '-ac','1','-ar','24000','-b:a','64k','-f','mp3','pipe:1'],{input:original});
}
for(const voice of voices){
  const directory=join(audio,voice.folder);
  await mkdir(directory,{recursive:true});
  for(const file of files){
    const output=join(directory,file);
    if((await stat(output).catch(()=>null))?.size>500)continue;
    const clip=await generate(voice,file);
    if(clip.length<=500)throw new Error('Empty recording for '+file);
    const temp=output+'.'+process.pid+'.tmp';
    try{await writeFile(temp,clip);await rename(temp,output);}finally{await rm(temp,{force:true});}
    console.log(voice.name+' · '+file);
  }
}
const manifest='public/pronunciation-voices.mjs';
const temp=manifest+'.'+process.pid+'.tmp';
try{
  const names=voices.map(voice=>voice.folder);
  await writeFile(temp,'// Indonesian recordings generated with ElevenLabs '+model+'.\nexport const pronunciationVoices = '+JSON.stringify(names)+';\n');
  await rename(temp,manifest);
}finally{await rm(temp,{force:true});}
console.log('Ready: '+files.length+' Indonesian phrases in each of '+voices.length+' voices.');
