import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { Readable } from 'node:stream';
import './build.js';
const {default:worker}=await import('../dist/server/index.js');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(await readFile('drizzle/0000_quiz_admin.sql','utf8'));
function statement(sql,parameters=[]) {
  return {
    bind(...values){return statement(sql,values);},
    async first(){return sqlite.prepare(sql).get(...parameters)??null;},
    async all(){return {results:sqlite.prepare(sql).all(...parameters)};},
    async run(){return {meta:sqlite.prepare(sql).run(...parameters)};}
  };
}
const bucket=new Map();
const root=resolve('dist/client');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.svg':'image/svg+xml','.woff':'font/woff'};
export const env={
  ADMIN_INITIAL_PASSWORD:'preview-password',
  ADMIN_SETUP_KEY:'preview-key',
  DB:{prepare:statement,async batch(items){
    sqlite.exec('BEGIN');
    try {const results=await Promise.all(items.map(item=>item.run()));sqlite.exec('COMMIT');return results;}
    catch(error){sqlite.exec('ROLLBACK');throw error;}
  }},
  BUCKET:{async put(key,bytes){bucket.set(key,bytes);},async delete(key){bucket.delete(key);},async get(key){const body=bucket.get(key);return body?{body,size:body.length}:null;}},
  ASSETS:{async fetch(request){
    const route=new URL(request.url).pathname;
    const path=resolve(root,'.'+(route==='/'?'/index.html':route));
    if(!path.startsWith(root+sep)) return new Response(null,{status:404});
    try {
      const bytes=await readFile(path);
      return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':types[extname(path)]??'application/octet-stream'}});
    } catch {return new Response('找不到頁面',{status:404});}
  }}
};
if (process.argv[1] && import.meta.url.endsWith("/"+process.argv[1].split("/").at(-1))) createServer(async (incoming,outgoing)=>{
  try {
    const headers=new Headers(incoming.headers);
    const base='http://'+headers.get('host');
    let cookie=headers.get('cookie');
    if(cookie?.includes('preview-mamba-admin=')) headers.set('cookie',cookie.replace('preview-mamba-admin=','__Host-mamba-admin='));
    const method=incoming.method;
    const request=new Request(new URL(incoming.url,base),{headers,method, ...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(incoming),duplex:'half'})});
    const response=await worker.fetch(request,env);
    const responseHeaders=Object.fromEntries(response.headers);
    if(responseHeaders['set-cookie']) responseHeaders['set-cookie']=responseHeaders['set-cookie'].replace('__Host-mamba-admin=','preview-mamba-admin=').replace('; Secure','');
    outgoing.writeHead(response.status,responseHeaders);
    if(response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch(error){console.error(error);outgoing.writeHead(500).end();}
}).listen(Number(process.env.PORT||4173),'0.0.0.0');

export {worker};
