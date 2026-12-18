import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, sep, extname } from 'node:path';
import { Readable } from 'node:stream';
import worker from '../dist/server/index.js';

const dir = resolve(process.env.DATA_DIR || './data');
await mkdir(dir, {recursive: true});
const db = new DatabaseSync(resolve(dir, 'fuqi.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec('CREATE TABLE IF NOT EXISTS render_objects (key TEXT PRIMARY KEY, body BLOB NOT NULL)');
const schema = await readFile('drizzle/0000_quiz_admin.sql', 'utf8');
db.exec(schema.replaceAll(/CREATE (TABLE|INDEX|UNIQUE INDEX) /g, 'CREATE $1 IF NOT EXISTS '));

function statement(sql, params = []) {
  const runSync = () => ({meta: db.prepare(sql).run(...params)});
  return {
    bind: (...values) => statement(sql, values),
    first: () => db.prepare(sql).get(...params) ?? null,
    all: () => ({results: db.prepare(sql).all(...params)}),
    run: async () => runSync(),
    runSync
  };
}

const root = resolve('dist/client');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.woff':'font/woff','.woff2':'font/woff2','.xml':'application/xml','.json':'application/json'};
async function asset(request) {
  const route = decodeURIComponent(new URL(request.url).pathname);
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const path = resolve(root, '.' + (route === '/' ? '/index.html' : route));
  if (!path.startsWith(root + sep)) return new Response(null,{status:404});
  const file = await stat(path).catch(() => null);
  if (!file?.isFile()) return new Response('找不到頁面',{status:404});
  const headers = {'Content-Type':mime[extname(path)] || 'application/octet-stream','Accept-Ranges':'bytes','Content-Length':String(file.size),'X-Content-Type-Options':'nosniff'};
  const range = request.headers.get('range');
  let start = 0, end = file.size - 1, status = 200;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, file.size - Number(match[2]));
      end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
    }
    if (!match || (!match[1] && !match[2]) || start > end || start >= file.size) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+file.size}});
    status = 206;
    headers['Content-Range'] = 'bytes '+start+'-'+end+'/'+file.size;
    headers['Content-Length'] = String(end - start + 1);
  }
  const body = request.method === 'HEAD' || file.size === 0 ? null : Readable.toWeb(createReadStream(path,{start,end}));
  return new Response(body,{status,headers});
}

const env = {
  ADMIN_INITIAL_PASSWORD: process.env.ADMIN_INITIAL_PASSWORD,
  ADMIN_SETUP_KEY: process.env.ADMIN_SETUP_KEY,
  DB: {prepare: statement, async batch(items) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const results = items.map(item => item.runSync());
      db.exec('COMMIT');
      return results;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }},
  BUCKET: {
    async put(key, bytes) { db.prepare('INSERT OR REPLACE INTO render_objects VALUES (?,?)').run(key, new Uint8Array(bytes)); },
    async delete(key) { db.prepare('DELETE FROM render_objects WHERE key=?').run(key); },
    async get(key) {
      const object = db.prepare('SELECT body FROM render_objects WHERE key=?').get(key);
      return object ? {body: object.body, size: object.body.length} : null;
    }
  },
  ASSETS: {fetch: asset}
};

const origin = process.env.PUBLIC_ORIGIN || (process.env.RENDER_EXTERNAL_URL || 'http://localhost:' + (process.env.PORT || 4173));
createServer(async (incoming, outgoing) => {
  try {
    const headers = new Headers(incoming.headers);
    const forwarded = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    headers.set('CF-Connecting-IP', process.env.RENDER && forwarded ? forwarded : incoming.socket.remoteAddress || 'unknown');
    const method = incoming.method;
    const url = new URL(origin);
    const route = new URL(incoming.url, 'http://localhost');
    url.pathname = route.pathname;
    url.search = route.search;
    const request = new Request(url,{headers,method,...(['GET','HEAD'].includes(method) ? {} : {body:Readable.toWeb(incoming),duplex:'half'})});
    const response = await worker.fetch(request,env);
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    if (response.body) {
      const body = Readable.fromWeb(response.body);
      body.on('error', () => outgoing.destroy());
      outgoing.on('close', () => body.destroy());
      body.pipe(outgoing);
    } else outgoing.end();
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}).listen(Number(process.env.PORT || 4173),'0.0.0.0');
