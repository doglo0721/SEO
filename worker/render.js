import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { Readable } from 'node:stream';
const {default:worker}=await import('../dist/server/index.js');
const dataDir=resolve(process.env.DATA_DIR || 'data');
await mkdir(dataDir,{recursive:true});
const sqlite=new DatabaseSync(resolve(dataDir,'fuqi.sqlite'));
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS render_objects (key TEXT PRIMARY KEY, body BLOB NOT NULL)');
sqlite.exec((await readFile('drizzle/0000_quiz_admin.sql','utf8')).replaceAll(/CREATE (TABLE|INDEX|UNIQUE INDEX) /g,'CREATE $1 IF NOT EXISTS '));
function statement(sql,parameters=[]) {
  return {
    bind(...values){return statement(sql,values);},
    async first(){return sqlite.prepare(sql).get(...parameters)??null;},
    async all(){return {results:sqlite.prepare(sql).all(...parameters)};},
    run(){return {meta:sqlite.prepare(sql).run(...parameters)};}
  };
}
const root=resolve('dist/client');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.xml':'application/xml','.json':'application/json'};
export const env={
  ADMIN_INITIAL_PASSWORD:process.env.ADMIN_INITIAL_PASSWORD,
  ADMIN_SETUP_KEY:process.env.ADMIN_SETUP_KEY,
  DB:{prepare:statement,async batch(items){
    sqlite.exec('BEGIN');
    try {const results=items.map(item=>item.run());sqlite.exec('COMMIT');return results;}
    catch(error){sqlite.exec('ROLLBACK');throw error;}
  }},
  BUCKET:{
    async put(key,bytes){sqlite.prepare('INSERT OR REPLACE INTO render_objects VALUES (?,?)').run(key,new Uint8Array(bytes));},
    async delete(key){sqlite.prepare('DELETE FROM render_objects WHERE key=?').run(key);},
    async get(key){const object=sqlite.prepare('SELECT body FROM render_objects WHERE key=?').get(key);return object?{body:object.body,size:object.body.length}:null;}
  },
  ASSETS:{async fetch(request){
    const route=new URL(request.url).pathname;
    const path=resolve(root,'.'+(route==='/'?'/index.html':route));
    if(!path.startsWith(root+sep)) return new Response(null,{status:404});
    try {
      const bytes=await readFile(path);
      const headers={'Content-Type':types[extname(path)]??'application/octet-stream','Accept-Ranges':'bytes','Content-Length':String(bytes.length)};
      const range=request.headers.get('Range');
      if(range){
        const match=/^bytes=(\d*)-(\d*)$/.exec(range);
        const start=match?.[1]?Number(match[1]):Math.max(0,bytes.length-Number(match?.[2]));
        const end=match?.[1]&&match[2]?Math.min(bytes.length-1,Number(match[2])):bytes.length-1;
        if(!match||(!match[1]&&!match[2])||start>end||start>=bytes.length) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.length}});
        headers['Content-Range']='bytes '+start+'-'+end+'/'+bytes.length;
        headers['Content-Length']=String(end-start+1);
        return new Response(request.method==='HEAD'?null:bytes.subarray(start,end+1),{status:206,headers});
      }
      return new Response(request.method==='HEAD'?null:bytes,{headers});
    } catch {return new Response('找不到頁面',{status:404});}
  }}
};
if (process.argv[1] && import.meta.url.endsWith("/"+process.argv[1].split("/").at(-1))) createServer(async (incoming,outgoing)=>{
  try {
    const headers=new Headers(incoming.headers);
    const base=process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:'+(process.env.PORT||4173);
    const forwarded=headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    headers.set('CF-Connecting-IP',process.env.RENDER && forwarded ? forwarded : incoming.socket.remoteAddress || 'unknown');
    const method=incoming.method;
    const request=new Request(new URL(incoming.url,base),{headers,method, ...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(incoming),duplex:'half'})});
    const response=await worker.fetch(request,env);
    const responseHeaders=Object.fromEntries(response.headers);
    outgoing.writeHead(response.status,responseHeaders);
    if(response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch(error){console.error(error);outgoing.writeHead(500).end();}
}).listen(Number(process.env.PORT||4173),'0.0.0.0');

export {worker};
