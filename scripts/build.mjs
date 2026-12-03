// Bundle the public game into the Sites Worker, including its offline pronunciation clips.
import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import {extname,join} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain','.mp3':'audio/mpeg'};
const assets={};
async function collect(dir=''){
  for(const item of await readdir(join('public',dir),{withFileTypes:true})){
    const key=join(dir,item.name);
    if(item.isDirectory())await collect(key);
    else if(item.isFile()){
      const type=types[extname(key)];
      if(!type)throw Error('Unknown public asset type for '+key);
      assets['/'+key]=[type,(await readFile(join('public',key))).toString('base64')];
    }
  }
}
await collect();
await mkdir('dist/server',{recursive:true});
const worker=await readFile('server/worker.mjs','utf8');
await writeFile('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+worker);
