import pages from './pages.js';
import {authenticate,changeCredentials,digest,expiredCookie,limit,login} from './auth.js';
import {InputError,adminLists,answer,catalog,getImage,remove,savePeriod,saveQuestion,saveRoad,seed} from './data.js';

const privateHeaders={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; img-src 'self' blob:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(body,status=200,headers={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}});
const fail=(message,status)=>{throw new InputError(message,status);};
const redirect=path=>new Response(null,{status:303,headers:{...privateHeaders,Location:path}});
async function readJson(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('需要 JSON 資料。',415);
  const raw=await request.text();
  if (raw.length>16000) fail('資料太長。',413);
  try { const payload=JSON.parse(raw); if (!payload || typeof payload!=='object' || Array.isArray(payload)) throw Error(); return payload; }
  catch { fail('資料格式不正確。',400); }
}
function localOrigin(request,url) {
  if (request.headers.get('Origin')!==url.origin || request.headers.get('Sec-Fetch-Site')==='cross-site') fail('無法驗證請求來源。',403);
}
const assets=(env,request,path)=>env.ASSETS.fetch(path ? new Request(new URL(path,request.url),{method:request.method,headers:request.headers}) : request);
function isPrivate(path) {return /^\/(?:admin(?:\/|$|-)|api\/admin(?:\/|$))/.test(path);}
function adminPage(name,method) {
  return new Response(method==='HEAD'?null:pages[name],{headers:{'Content-Type':'text/html; charset=utf-8',...privateHeaders}});
}
async function route(request,env) {
  const url=new URL(request.url);
  const path=url.pathname.replace(/\/$/,'') || '/';
  const method=request.method;
  if (path==='/robots.txt') return new Response('User-agent: *\nDisallow: /admin\nDisallow: /api/admin\nSitemap: https://fuqi-records-1118.yushy535300.chatgpt.site/sitemap.xml\n',{headers:{'Content-Type':'text/plain'}});
  if (path==='/admin-login.html'||path==='/admin-panel.html') return new Response(null,{status:404,headers:privateHeaders});
  if (path==='/admin.js'||path==='/admin.css') {
    const file=await assets(env,request);
    return new Response(file.body,{status:file.status,headers:{...Object.fromEntries(file.headers),...privateHeaders}});
  }
  if (!path.startsWith('/api/') && path!=='/admin' && path!=='/admin/login') return assets(env,request);
  if (!env.DB) fail('資料服務尚未就緒。',503);
  const db=env.DB;
  if (['POST','PUT','DELETE','PATCH'].includes(method)) localOrigin(request,url);
  if (path==='/admin'||path==='/admin/login') {
    if (method!=='GET'&&method!=='HEAD') fail('不支援此操作。',405);
    const session=await authenticate(db,request);
    if (path==='/admin/login') return session?redirect('/admin'):adminPage('login',method);
    return session?adminPage('panel',method):redirect('/admin/login');
  }

  if (path==='/api/quiz/catalog'&&method==='GET') {
    await seed(db);
    return json(await catalog(db));
  }
  if (path==='/api/quiz/answer'&&method==='POST') {
    const ip=request.headers.get('CF-Connecting-IP')||'unknown';
    if (!await limit(db,'quiz:'+await digest(ip),90,60)) fail('操作過於頻繁，請稍後再試。',429);
    return json(await answer(db,await readJson(request)));
  }
  if (path.startsWith('/api/quiz/roads/')&&method==='GET') return getImage(env,path.split('/').at(-1));
  if (!path.startsWith('/api/admin/')) fail('找不到指定功能。',404);
  if (path==='/api/admin/login'&&method==='POST') {
    const result=await login(db,env,request,await readJson(request));
    if (result.error) fail(result.error,result.status);
    return json({mustChange:result.mustChange},200,{...privateHeaders,'Set-Cookie':result.setCookie});
  }

  const session=await authenticate(db,request);
  if (!session) fail('請先登入。',401);
  if (path==='/api/admin/session'&&method==='GET') return json({username:session.username,mustChange:Boolean(session.must_change)},200,privateHeaders);
  if (path==='/api/admin/logout'&&method==='POST') {
    await db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(session.token_hash).run();
    return json({},200,{...privateHeaders,'Set-Cookie':expiredCookie});
  }
  if (path==='/api/admin/security'&&method==='POST') {
    if (!await limit(db,'security:'+session.token_hash,8,900)) fail('嘗試次數過多，請稍後再試。',429);
    const error=await changeCredentials(db,session,await readJson(request));
    if (error) fail(error,400);
    return json({},200,{...privateHeaders,'Set-Cookie':expiredCookie});
  }
  if (session.must_change) fail('請先更換初始密碼。',403);
  await seed(db);
  if (path==='/api/admin/data'&&method==='GET') return json(await adminLists(db),200,privateHeaders);
  if (path.startsWith('/api/admin/roads/')&&method==='GET') {
    const image=await getImage(env,path.split('/').at(-1),true);
    return new Response(image.body,{headers:{...Object.fromEntries(image.headers),...privateHeaders}});
  }
  if (path==='/api/admin/roads'&&method==='POST') {
    const size=Number(request.headers.get('Content-Length'));
    if (size>13*1024*1024) fail('圖片大小上限為 12 MB。',413);
    if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data')) fail('請使用圖片上傳表單。',415);
    return json({id:await saveRoad(env,await request.formData())},200,privateHeaders);
  }
  if (path==='/api/admin/questions'&&method==='POST') return json({id:await saveQuestion(db,await readJson(request))},200,privateHeaders);
  if (path==='/api/admin/periods'&&method==='POST') return json({id:await savePeriod(db,await readJson(request))},200,privateHeaders);
  if (path==='/api/admin/remove'&&method==='POST') {
    const {kind,id}=await readJson(request);
    await remove(db,kind,id);
    return json({},200,privateHeaders);
  }
  fail('找不到指定功能。',404);
}

export default {async fetch(request,env) {
  try {return await route(request,env);}
  catch(error) {
    const privateRoute=isPrivate(new URL(request.url).pathname);
    if (error instanceof InputError) return json({error:error.message},error.status,privateRoute?privateHeaders:{});
    console.error(error);
    return json({error:'服務暫時無法完成操作，請稍後再試。'},500,privateRoute?privateHeaders:{});
  }
}};
