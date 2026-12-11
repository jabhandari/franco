// FRA-259: POST /api/me/password against real Postgres and the real API
// (CI Integration B). Covers success, a wrong current password (401, counted
// toward the rate limit), a short password, a Google-only account (409) and
// signing out every other session while the current one keeps working.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {hashPassword} from '../server/passwords.js';
const url=process.env.TEST_DATABASE_URL;
if(!url || !['localhost','127.0.0.1'].includes(new URL(url).hostname)) throw new Error('TEST_DATABASE_URL must point to local PostgreSQL.');
const db=new Pool({connectionString:url});
const port=32000+Math.floor(Math.random()*10000), root=`http://127.0.0.1:${port}`;
const api=spawn(process.execPath,['server/index.js'],{env:{...process.env,DATABASE_URL:url,PORT:String(port),HOST:'127.0.0.1',ENFORCE_EMAIL_VERIFICATION:'false'},stdio:['ignore','pipe','pipe']});
let log='';api.stdout.on('data',c=>log+=c);api.stderr.on('data',c=>log+=c);
const id=`password-test-${randomUUID()}`;
// The auth limiter's per-IP key (server/auth-email.js hashEmailToken); auth-email.js needs DATABASE_URL at import.
const ipKey=createHash('sha256').update('ip:127.0.0.1').digest('hex');
const learner={id:`${id}-learner`,email:`${id}-learner@example.test`,password:'old-password-1'};
const limited={id:`${id}-limited`,email:`${id}-limited@example.test`,password:'limited-password-1'};
const google={id:`${id}-google`,email:`${id}-google@example.test`,token:randomUUID()};
const ids=[learner.id,limited.id,google.id];
async function call(path,{body,token,method}={}) {
  const r=await fetch(root+path,{method:method??(body?'POST':'GET'),headers:{...(token?{authorization:`Bearer ${token}`}:{}),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  return {status:r.status,body:await r.json()};
}
const login=(who,password=who.password)=>call('/api/auth/login',{body:{email:who.email,password}});
const change=(token,current_password,new_password)=>call('/api/me/password',{token,body:{current_password,new_password}});
async function addUser(who,{googleSub=null,passwordSet=true}={}) {
  const p=hashPassword(who.password??randomUUID());
  await db.query('INSERT INTO users(id,email,name,password_hash,password_salt,email_verified,google_sub,password_set) VALUES($1,$2,$3,$4,$5,TRUE,$6,$7)',[who.id,who.email,'Password Test',p.hash,p.salt,googleSub,passwordSet]);
}
try {
  let healthy=false;for(let i=0;i<150;i++){if(api.exitCode!==null)break;try{if((await fetch(root+'/api/health')).ok){healthy=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert(healthy,log);
  await db.query('DELETE FROM auth_email_requests WHERE ip_hash=$1',[ipKey]);
  const column=(await db.query("SELECT column_default,is_nullable FROM information_schema.columns WHERE table_name='users' AND column_name='password_set'")).rows[0];
  assert.deepEqual([column?.column_default,column?.is_nullable],['true','NO'],'users.password_set defaults to TRUE');
  await addUser(learner);await addUser(limited);await addUser(google,{googleSub:`${id}-sub`,passwordSet:false});
  await db.query("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '1 hour')",[randomUUID(),google.id,createHash('sha256').update(google.token).digest('hex')]);

  // Login compares in constant time and still rejects a wrong password.
  assert.equal((await login(learner,'not-the-password')).status,401);
  const here=(await login(learner)).body.token, elsewhere=(await login(learner)).body.token;
  assert.ok(here && elsewhere && here!==elsewhere,'two sessions');

  // Profile shows Change password only when the account has one (FRA-268).
  assert.equal((await call('/api/me',{token:here})).body.user.has_password,true,'/api/me: a password account');
  assert.equal((await call('/api/me',{token:google.token})).body.user.has_password,false,'/api/me: a Google-created account');

  // A session is required.
  assert.equal((await call('/api/me/password',{body:{current_password:learner.password,new_password:'new-password-1'}})).status,401);

  // Input checks come first and do not count toward the limit.
  let res=await change(here,learner.password,'short');
  assert.deepEqual([res.status,res.body.code],[400,'invalid_password']);
  assert.match(res.body.error,/at least 8 characters/);
  res=await change(here,'','new-password-1');
  assert.deepEqual([res.status,res.body.code],[400,'invalid_password']);

  // A Google-created account has no password to change, and is told so.
  res=await change(google.token,'anything-at-all','new-password-1');
  assert.deepEqual([res.status,res.body.code],[409,'no_password']);
  assert.match(res.body.error,/signs in with Google/);
  assert.doesNotMatch(res.body.error,/Forgot password/,'Forgot password cannot set a password for a Google account (FRA-57)');

  // A wrong current password is a 401 with a code, and the session survives it.
  res=await change(here,'not-the-password','new-password-1');
  assert.deepEqual([res.status,res.body.code],[401,'wrong_password']);
  assert.equal((await call('/api/me',{token:here})).status,200,'a wrong current password does not sign the learner out');
  assert.equal((await call('/api/me',{token:elsewhere})).status,200);

  // An unused reset link is voided by the change.
  await db.query("INSERT INTO email_tokens(id,user_id,token_hash,type,expires_at) VALUES($1,$2,$3,'reset',NOW()+INTERVAL '1 hour')",[randomUUID(),learner.id,`${id}-reset`]);
  const before=(await db.query('SELECT password_salt FROM users WHERE id=$1',[learner.id])).rows[0].password_salt;

  // Success: new hash with a fresh salt, other sessions signed out, this one kept.
  res=await change(here,learner.password,'new-password-1');
  assert.equal(res.status,200,JSON.stringify(res.body));
  assert.equal(res.body.signed_out_sessions,1);
  const after=(await db.query('SELECT password_salt,password_set FROM users WHERE id=$1',[learner.id])).rows[0];
  assert.notEqual(after.password_salt,before,'fresh salt');assert.equal(after.password_set,true);
  assert.equal((await call('/api/me',{token:here})).status,200,'the current session still works');
  assert.equal((await call('/api/me',{token:elsewhere})).status,401,'other sessions are signed out');
  assert.equal((await login(learner)).status,401,'the old password no longer works');
  assert.equal((await login(learner,'new-password-1')).status,200,'the new password works');
  assert.ok((await db.query("SELECT used_at FROM email_tokens WHERE token_hash=$1",[`${id}-reset`])).rows[0].used_at,'pending reset links are voided');

  // Rate limit: 5 attempts an hour per account and IP; wrong ones count.
  const limitedToken=(await login(limited)).body.token;
  for(let i=0;i<5;i++) assert.equal((await change(limitedToken,'not-the-password','new-password-1')).status,401);
  res=await change(limitedToken,limited.password,'new-password-1');
  assert.equal(res.status,429,'the 6th attempt is refused, even with the right password');
  assert.equal((await login(limited)).status,200,'the password did not change');
  assert.equal((await call('/api/me',{token:limitedToken})).status,200);

  console.log('PASS Password API: success, fresh salt, other sessions signed out, wrong password 401 (counted), short password 400, Google-only 409, reset links voided, rate limit 429');
} finally {
  api.kill();
  await db.query('DELETE FROM auth_email_requests WHERE ip_hash=$1',[ipKey]);
  await db.query('DELETE FROM users WHERE id=ANY($1)',[ids]);
  await db.end();
}
