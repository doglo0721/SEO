import './baccarat.js';
import legacy from './legacy.js';
const {deal,total} = globalThis.mambaBaccarat;
const allSides = ['player','banker','tie'];
const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const suits = ['♠','♥','♣','♦'];
const builtinRoads = {'road-56':'/art/road-56.png','road-60':'/art/road-60.png'};
const periodTitle = (id,title) =>
  (id===1 && ['牌局回看','路單練習'].includes(title)) ||
  (id===2 && title==='實戰開牌練習') ? '單路練習' : title;
const active = "p.status='published' AND q.status='published' AND (p.starts IS NULL OR p.starts<=?) AND (p.ends IS NULL OR p.ends>?)";
const selectPublic = 'SELECT q.*,p.title AS period_title,p.starts,p.created AS period_created,p.summary,r.title AS road_title,r.object_key,r.id AS road_ref FROM quiz_questions q JOIN quiz_periods p ON p.id=q.period_id LEFT JOIN quiz_roads r ON r.id=q.road_id AND r.status=\'published\'';
const dateText = () => new Date().toISOString();
const all = async (db,sql,...args) => (await db.prepare(sql).bind(...args).all()).results;

export class InputError extends Error {
  constructor(message,status=400) { super(message); this.status=status; }
}
const fail = message => { throw new InputError(message); };
function label(value,max,required=true) {
  if (typeof value!=='string' || value.trim().length>max || (required && !value.trim())) fail('欄位內容缺漏或超過長度。');
  return value.trim();
}
function position(value) {
  if (!Number.isSafeInteger(value) || value<0 || value>1000000) fail('排序須為 0 至 1,000,000 的整數。');
  return value;
}
function status(value) {
  if (!['draft','published','disabled'].includes(value)) fail('請選擇有效的發布狀態。');
  return value;
}
function date(value) {
  if (!value) return null;
  if (typeof value!=='string' || !Number.isFinite(Date.parse(value))) fail('日期格式錯誤。');
  return new Date(value).toISOString();
}
function result(deck) {
  let hands;
  try {
    hands=deal(deck);
    if ([...hands.player,...hands.banker].some(card=>!card)) fail('牌序缺少依補牌規則應出現的牌。');
  } catch { fail('牌序缺少依補牌規則應出現的牌。'); }
  const score={player:total(hands.player),banker:total(hands.banker)};
  return {score,answer:score.player===score.banker?'tie':score.player>score.banker?'player':'banker'};
}
function deckFrom(input) {
  if (typeof input !== 'string') fail('請輸入牌序。');
  const deck=input.trim().split(/[\s,，]+/).map(card=>[card.slice(0,-1).toUpperCase(),card.slice(-1)]);
  if (deck.length<4 || deck.length>6 || deck.some(([rank,suit])=>!ranks.includes(rank)||!suits.includes(suit))) fail('請按閒、莊、閒、莊、補牌輸入 4–6 張牌。範例 J♦ J♥ 7♠ 10♣ 9♣。');
  return deck;
}
function randomDeck() {
  const pool=Array.from({length:8},()=>suits.flatMap(suit=>ranks.map(rank=>[rank,suit]))).flat();
  const picks=[];
  for (let left=pool.length; picks.length<6; left--) {
    const values=new Uint32Array(1);
    do { crypto.getRandomValues(values); } while (values[0]>=2**32-(2**32%left));
    const index=values[0]%left;
    picks.push(pool[index]);
    pool[index]=pool[left-1];
  }
  return picks;
}
export async function seed(db) {
  if (await db.prepare('SELECT id FROM quiz_periods WHERE id=1').first()) return;
  const entries=Object.keys(builtinRoads).map(id=>db.prepare(
    "INSERT OR IGNORE INTO quiz_roads(id,title,object_key,mime,position,status) VALUES(?,?,'','image/png',0,'published')"
  ).bind(id,'第 '+id.slice(5)+' 局路單'));
  for (const period of legacy) {
    entries.push(db.prepare("INSERT OR IGNORE INTO quiz_periods(id,title,status,summary,created) VALUES(?,?,'published',?,?)").bind(period.number,period.title,period.summary,period.date));
    for (const [index,q] of period.rounds.entries()) {
      entries.push(db.prepare("INSERT OR IGNORE INTO quiz_questions(id,period_id,road_id,title,context,answer,deck,explanation,position,status,options) VALUES(?,?,?,?,?,?,?,?,?,'published',?)").bind('legacy-'+period.number+'-'+index,period.number,period.road?'road-'+(period.number===1?'56':'60'):null,'這顆你會怎麼打？',q.context,q.answer,JSON.stringify(q.deck),q.explanation,index+1,'["player","banker"]'));
    }
  }
  await db.batch(entries);
}
function roadUrl(row,admin=false) {
  if (!row?.road_ref) return null;
  if (!row.object_key) return builtinRoads[row.road_ref] ?? null;
  return (admin?'/api/admin/roads/':'/api/quiz/roads/')+encodeURIComponent(row.road_ref)+'?v='+row.object_key.split('/').at(-1);
}
export async function catalog(db) {
  const now=dateText();
  const rows=await all(db,selectPublic+' WHERE '+active+' ORDER BY p.id DESC,q.position,q.created,q.id',now,now);
  const periods=new Map();
  for (const row of rows) {
    if (!periods.has(row.period_id)) periods.set(row.period_id,{number:row.period_id,title:periodTitle(row.period_id,row.period_title),date:(row.starts||row.period_created).slice(0,10),summary:row.summary,rounds:[]});
    const original = row.id.startsWith('legacy-'+row.period_id+'-') && !row.road_id
      ? legacy.find(item=>item.number===row.period_id) : null;
    periods.get(row.period_id).rounds.push({
      id:row.id,title:row.title,context:row.context,road:roadUrl(row)??original?.road,
      roadAlt:row.road_title??original?.roadAlt,options:JSON.parse(row.options),mode:row.mode
    });
  }
  return [...periods.values()];
}
export async function answer(db, payload) {
  if (typeof payload.id!=='string' || !/^[0-9a-f-]{36}$/.test(payload.attempt??'') || !payload.stake || typeof payload.stake!=='object') fail('下注資料錯誤。');
  const stake=Object.fromEntries(allSides.map(side=>[side,payload.stake[side]??0]));
  const sum=Object.values(stake).reduce((a,b)=>a+b,0);
  if (Object.values(stake).some(v=>!Number.isSafeInteger(v)||v<0||v>10000) || sum<50 || sum>10000) fail('單局下注限 50–10,000 點。');
  const existing=await db.prepare('SELECT question_id,stakes,result FROM quiz_attempts WHERE id=?').bind(payload.attempt).first();
  const same=entry=>entry.question_id===payload.id && entry.stakes===JSON.stringify(stake);
  if (existing) {
    if (!same(existing)) throw new InputError('下注識別碼已使用。',409);
    return JSON.parse(existing.result);
  }
  const now=dateText();
  const q=await db.prepare(selectPublic+' WHERE '+active+' AND q.id=?').bind(now,now,payload.id).first();
  if (!q) throw new InputError('題目已更新，請重新整理。',404);
  if (allSides.some(side=>stake[side]&&!JSON.parse(q.options).includes(side))) fail('請選擇本題開放的下注區。');
  const deck=q.mode==='simulation'?randomDeck():JSON.parse(q.deck);
  const outcome=result(deck);
  const output={...outcome,deck,explanation:q.mode==='simulation'?'本局依百家樂補牌規則結算。'+q.explanation:q.explanation};
  await db.prepare('INSERT OR IGNORE INTO quiz_attempts(id,question_id,period_id,question_title,result,stakes,score) VALUES(?,?,?,?,?,?,?)').bind(payload.attempt,q.id,q.period_id,q.title,JSON.stringify(output),JSON.stringify(stake),JSON.stringify(outcome.score)).run();
  const final=await db.prepare('SELECT question_id,stakes,result FROM quiz_attempts WHERE id=?').bind(payload.attempt).first();
  if (!same(final)) throw new InputError('下注識別碼已使用。',409);
  return JSON.parse(final.result);
}
export async function adminLists(db) {
  const [periods,roads,questions,attempts]=await Promise.all([
    all(db,"SELECT * FROM quiz_periods WHERE status!='deleted' ORDER BY id DESC"),
    all(db,"SELECT * FROM quiz_roads WHERE status!='deleted' ORDER BY position,created"),
    all(db,"SELECT * FROM quiz_questions WHERE status!='deleted' ORDER BY period_id DESC,position,created"),
    all(db,'SELECT id,period_id,question_title,result,stakes,score,created FROM quiz_attempts ORDER BY created DESC LIMIT 200')
  ]);
  return {periods:periods.map(p=>({...p,title:periodTitle(p.id,p.title)})),roads:roads.map(r=>({...r,url:roadUrl({road_ref:r.id,object_key:r.object_key},true)})),questions,attempts};
}
export async function getImage(env,id,admin=false) {
  const sql=admin ? "SELECT * FROM quiz_roads WHERE id=? AND status!='deleted'" :
    "SELECT r.* FROM quiz_roads r WHERE id=? AND r.status='published' AND EXISTS (SELECT 1 FROM quiz_questions q JOIN quiz_periods p ON p.id=q.period_id WHERE q.road_id=r.id AND "+active+")";
  const now=dateText();
  const row=await env.DB.prepare(sql).bind(...(admin?[id]:[id,now,now])).first();
  if (!row?.object_key) throw new InputError('找不到路單圖片。',404);
  const object=await env.BUCKET.get(row.object_key);
  if (!object) throw new InputError('原始路單檔案遺失。',404);
  return new Response(object.body,{headers:{'Content-Type':row.mime,'Content-Length':String(object.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
function photoType(bytes) {
  const png=[137,80,78,71,13,10,26,10];
  if (png.every((value,i)=>bytes[i]===value)) return 'image/png';
  if (bytes[0]===255&&bytes[1]===216&&bytes[2]===255) return 'image/jpeg';
  if (String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP') return 'image/webp';
  return null;
}
export async function saveRoad(env,form) {
  const db=env.DB;
  const id=form.get('id') || crypto.randomUUID();
  const title=label(form.get('title'),140);
  const order=position(Number(form.get('position')));
  const state=status(form.get('status'));
  const file=form.get('image');
  const old=await db.prepare("SELECT * FROM quiz_roads WHERE id=? AND status!='deleted'").bind(id).first();
  if (form.get('id') && !old) throw new InputError('找不到路單。',404);
  let key=old?.object_key??'';
  let mime=old?.mime??'';
  const upload=file instanceof File && file.size>0;
  if (!upload && !old) fail('請選擇路單圖片。');
  if (upload) {
    if (file.size>12*1024*1024) fail('圖片大小上限為 12 MB。');
    const bytes=new Uint8Array(await file.arrayBuffer());
    mime=photoType(bytes);
    if (!mime || !['image/png','image/jpeg','image/webp','application/octet-stream',''].includes(file.type)) fail('只接受 JPG、JPEG、PNG 或 WebP 圖片。');
    key='roads/'+id+'/'+crypto.randomUUID();
    await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:mime}});
  }
  try {
    const update=old ? await db.prepare("UPDATE quiz_roads SET title=?,object_key=?,mime=?,position=?,status=?,updated=CURRENT_TIMESTAMP WHERE id=? AND status!='deleted'").bind(title,key,mime,order,state,id).run() :
      await db.prepare('INSERT INTO quiz_roads(id,title,object_key,mime,position,status) VALUES(?,?,?,?,?,?)').bind(id,title,key,mime,order,state).run();
    if (!update.meta.changes) throw new InputError('路單已變更，請重新整理。',409);
  } catch(error) {
    if (upload) await env.BUCKET.delete(key).catch(()=>{});
    throw error;
  }
  return id;
}
export async function savePeriod(db,form) {
  const id=position(form.id);
  if (!id) fail('期數須大於 0。');
  const starts=date(form.starts);
  const ends=date(form.ends);
  if (starts && ends && starts>=ends) fail('結束時間須晚於開始時間。');
  const fields=[label(form.title,140),starts,ends,status(form.status),label(form.summary??'',2000,false)];
  const saved=form.edit ? await db.prepare("UPDATE quiz_periods SET title=?,starts=?,ends=?,status=?,summary=?,updated=CURRENT_TIMESTAMP WHERE id=? AND status!='deleted'").bind(...fields,id).run() :
    await db.prepare('INSERT OR IGNORE INTO quiz_periods(id,title,starts,ends,status,summary) VALUES(?,?,?,?,?,?)').bind(id,...fields).run();
  if (!saved.meta.changes) throw new InputError('期數已存在或無法更新。',409);
  return id;
}
export async function saveQuestion(db,form) {
  const id=form.id ? label(form.id,80) : crypto.randomUUID();
  const period=position(form.period_id);
  const road=form.road_id ? label(form.road_id,80) : null;
  const state=status(form.status);
  const mode=form.mode;
  if (!['fixed','simulation'].includes(mode)) fail('請選擇固定題或模擬題。');
  const options=allSides.filter(side=>Array.isArray(form.options)&&form.options.includes(side));
  if (options.length<2 || (mode==='simulation'&&options.length!==3)) fail('至少選兩個下注區。模擬題須包含和局。');
  const deck=mode==='fixed'?deckFrom(form.deck):[];
  const correct=mode==='fixed'?result(deck).answer:'';
  if (mode==='fixed'&&(correct!==form.answer||!options.includes(correct))) fail('設定的答案須與牌序算出的結果一致，且須開放該下注區。');
  if (!await db.prepare("SELECT id FROM quiz_periods WHERE id=? AND status!='deleted'").bind(period).first()) fail('請選擇現有期數。');
  if (road && !await db.prepare("SELECT id FROM quiz_roads WHERE id=? AND status!='deleted'").bind(road).first()) fail('找不到指定路單。');
  if (state==='published' && (!road || !await db.prepare("SELECT id FROM quiz_roads WHERE id=? AND status='published'").bind(road).first())) fail('發布題目前，請選擇已發布的完整路單。');
  const fields=[period,road,label(form.title,140),label(form.context??'',3000,false),correct,JSON.stringify(deck),label(form.explanation??'',3000,false),position(form.position),state,mode,JSON.stringify(options)];
  const saved=form.id?await db.prepare("UPDATE quiz_questions SET period_id=?,road_id=?,title=?,context=?,answer=?,deck=?,explanation=?,position=?,status=?,mode=?,options=?,updated=CURRENT_TIMESTAMP WHERE id=? AND status!='deleted'").bind(...fields,id).run():
    await db.prepare('INSERT INTO quiz_questions(period_id,road_id,title,context,answer,deck,explanation,position,status,mode,options,id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(...fields,id).run();
  if (!saved.meta.changes) throw new InputError('找不到指定題目。',404);
  return id;
}
export async function remove(db,kind,id) {
  const tables={roads:'quiz_roads',questions:'quiz_questions',periods:'quiz_periods'};
  if (!Object.hasOwn(tables,kind)) fail('找不到指定項目。');
  const related=kind==='roads'?'road_id':kind==='periods'?'period_id':null;
  const condition=related?` AND NOT EXISTS (SELECT 1 FROM quiz_questions WHERE ${related}=? AND status!='deleted')`:'';
  const result=await db.prepare(`UPDATE ${tables[kind]} SET status='deleted',updated=CURRENT_TIMESTAMP WHERE id=? AND status!='deleted'${condition}`).bind(...(related?[id,id]:[id])).run();
  if (!result.meta.changes) throw new InputError(related?'仍有題目使用此項目，請先解除關聯。':'找不到指定題目。',409);
}
