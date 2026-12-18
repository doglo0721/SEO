const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
export const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const lifetime = 8 * 3600;
const cookie = '__Host-mamba-admin';
const now = () => Math.floor(Date.now()/1000);
export const expiredCookie = cookie + '=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict';

function equal(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i=0; i<left.length; i++) diff |= left.charCodeAt(i)^right.charCodeAt(i);
  return diff === 0;
}

async function hash(password, salt = random()) {
  const key = await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:600000},key,256);
  return salt + '.' + hex(bits);
}

export async function authenticate(db, request) {
  const raw = (request.headers.get('Cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith(cookie+'='))?.slice(cookie.length+1);
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
  const token = await digest(raw);
  return db.prepare('SELECT a.username,a.must_change,s.token_hash FROM admin_sessions s JOIN administrators a ON a.id=1 WHERE s.token_hash=? AND s.expires>?').bind(token,now()).first();
}

export async function limit(db, bucket, max, seconds) {
  const timestamp = now();
  const row = await db.prepare('INSERT INTO admin_limits VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts').bind(bucket,timestamp+seconds,timestamp,timestamp).first();
  return row.attempts <= max;
}

export async function login(db, env, request, payload) {
  const {username,password,setup} = payload;
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await limit(db,'admin-login:'+await digest(ip),8,900)) return {error:'嘗試次數過多，請稍後再試。',status:429};
  if (typeof username !== 'string' || typeof password !== 'string' || password.length>128) return {error:'登入資料不正確。',status:401};
  let admin = await db.prepare('SELECT * FROM administrators WHERE id=1').first();
  if (!admin && env.ADMIN_SETUP_KEY && env.ADMIN_INITIAL_PASSWORD && username === 'admin' && typeof setup === 'string' && setup.length<=128 &&
      equal(await digest(setup),await digest(env.ADMIN_SETUP_KEY)) && equal(await digest(password),await digest(env.ADMIN_INITIAL_PASSWORD))) {
    await db.prepare('INSERT OR IGNORE INTO administrators(id,username,password) VALUES(1,?,?)').bind(username,await hash(password)).run();
    admin = await db.prepare('SELECT * FROM administrators WHERE id=1').first();
  }
  if (!admin || admin.username !== username || (admin.must_change && (!env.ADMIN_SETUP_KEY || typeof setup !== 'string' || setup.length>128 || !equal(await digest(setup),await digest(env.ADMIN_SETUP_KEY)))) ||
      !equal(await hash(password,admin.password.split('.')[0]),admin.password)) return {error:'帳號、密碼或首次設定金鑰不正確。',status:401};
  const token = random();
  const expiry = now()+lifetime;
  const insert = await db.prepare('INSERT INTO admin_sessions SELECT ?,? WHERE EXISTS (SELECT 1 FROM administrators WHERE id=1 AND password=? AND username=?)').bind(await digest(token),expiry,admin.password,admin.username).run();
  if (!insert.meta.changes) return {error:'帳號設定已更新，請重新登入。',status:409};
  await db.batch([db.prepare('DELETE FROM admin_sessions WHERE expires<=?').bind(now()),db.prepare('DELETE FROM admin_limits WHERE expires<=?').bind(now())]);
  return {setCookie:cookie+'='+token+'; Path=/; Max-Age='+lifetime+'; HttpOnly; Secure; SameSite=Strict',mustChange:Boolean(admin.must_change)};
}

export async function changeCredentials(db, session, {username,current,password,confirmation}) {
  if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username ?? '') || typeof current !== 'string' || current.length>128 ||
      typeof password !== 'string' || password.length<12 || password.length>128 || password!==confirmation || password===current) return '請填寫有效帳號及至少 12 字的新密碼，並確認兩次輸入一致。';
  const admin = await db.prepare('SELECT * FROM administrators WHERE id=1').first();
  if (!admin || !equal(await hash(current,admin.password.split('.')[0]),admin.password)) return '目前密碼錯誤。';
  const [update] = await db.batch([
    db.prepare('UPDATE administrators SET username=?,password=?,must_change=0 WHERE id=1 AND password=? AND EXISTS (SELECT 1 FROM admin_sessions WHERE token_hash=? AND expires>?)').bind(username,await hash(password),admin.password,session.token_hash,now()),
    db.prepare('DELETE FROM admin_sessions WHERE changes()>0')
  ]);
  return update.meta.changes ? null : '帳號狀態已變更，請重新登入。';
}
