import crypto from 'node:crypto';
import {simulate,FORMATIONS} from './engine.js';
export const SCHEMA=[
`CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,name TEXT UNIQUE,salt TEXT,hash TEXT,team TEXT,elo REAL DEFAULT 1000,w INT DEFAULT 0,d INT DEFAULT 0,l INT DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INT,exp BIGINT)`,
`CREATE TABLE IF NOT EXISTS matches(id SERIAL PRIMARY KEY,home INT,away INT,seed TEXT,snapshot TEXT,result TEXT,day TEXT)`,
`CREATE UNIQUE INDEX IF NOT EXISTS one_per_day ON matches(day,LEAST(home,away),GREATEST(home,away))`];
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const pw=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
function newTeam(name){
 const A=['Arda','Emre','Kerem','Mert','Can','Burak','Ozan','Deniz','Eren','Yusuf','Alp','Barış'],B=['Yılmaz','Kaya','Demir','Şahin','Çelik','Aydın','Arslan','Koç','Kurt','Polat'];
 const n=m=>crypto.randomInt(m);
 const players=['KL','KL','DF','DF','DF','DF','DF','DF','OS','OS','OS','OS','OS','OS','FV','FV','FV','FV'].map((pos,id)=>{
  const p={id,pos,name:A[n(A.length)]+' '+B[n(B.length)]};
  for(const k of ['hu','de','pa','hz','su','fz','da','ka'])p[k]=50+n(21);
  for(const k of {KL:['ka'],DF:['de','fz'],OS:['pa','da'],FV:['su','hu']}[pos])p[k]+=10;
  if(pos!=='KL')p.ka=10+n(15);return p});
 return{name,formation:'4-4-2',mentality:'dengeli',players}}
const fail=(msg,code=400)=>{throw Object.assign(new Error(msg),{code})};
export async function api(q,method,path,body,token){
 const route=method+' '+path;
 if(route==='POST register'||route==='POST login'){
  const {password,teamName}=body,name=String(body.name||'').toLowerCase();
  if(!/^\w{3,20}$/.test(name))fail('Kullanıcı adı 3-20 harf/rakam (Türkçe karaktersiz)');
  if(typeof password!=='string'||password.length<8||password.length>100)fail('Şifre en az 8 karakter');
  let u;
  if(path==='register'){
   const salt=crypto.randomBytes(16).toString('hex');
   [u]=await q('INSERT INTO users(name,salt,hash,team) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING *',
    [name,salt,pw(password,salt),JSON.stringify(newTeam(String(teamName||name+' FK').slice(0,30)))]);
   if(!u)fail('Bu ad alınmış');
  }else{[u]=await q('SELECT * FROM users WHERE name=$1',[name]);if(!u||pw(password,u.salt)!==u.hash)fail('Ad veya şifre hatalı',401)}
  const tok=crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions VALUES($1,$2,$3)',[sha(tok),u.id,Date.now()+30*864e5]);
  return{token:tok}}
 const [me]=await q('SELECT u.* FROM users u JOIN sessions s ON s.uid=u.id WHERE s.token=$1 AND s.exp>$2',[sha(token),Date.now()]);
 if(!me)fail('Giriş gerekli',401);
 if(route==='GET me')return{name:me.name,elo:Math.round(me.elo),w:me.w,d:me.d,l:me.l,team:JSON.parse(me.team)};
 if(route==='POST tactics'){
  if(!Object.hasOwn(FORMATIONS,body.formation)||!['savunma','dengeli','hucum'].includes(body.mentality))fail('Geçersiz taktik');
  const t={...JSON.parse(me.team),formation:body.formation,mentality:body.mentality};
  await q('UPDATE users SET team=$1 WHERE id=$2',[JSON.stringify(t),me.id]);return{ok:true}}
 if(route==='GET leaderboard')return q('SELECT name,ROUND(elo)::int AS elo,w,d,l FROM users ORDER BY users.elo DESC LIMIT 50',[]);
 if(route==='POST match'){
  const [o]=await q('SELECT * FROM users WHERE name=$1',[String(body.opponent||'').toLowerCase()]);
  if(!o||o.id===me.id)fail('Rakip bulunamadı');
  const seed=crypto.randomBytes(16).toString('hex'),snap=[JSON.parse(me.team),JSON.parse(o.team)],res=simulate(...snap,seed);
  const [x,y]=res.score,s=x>y?1:x<y?0:.5,delta=24*(s-1/(1+10**((o.elo-me.elo)/400)));
  // tek sorgu: maç kaydı ve puanlar birlikte yazılır
  const [r]=await q(`WITH m AS (INSERT INTO matches(home,away,seed,snapshot,result,day) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id),
   up AS (UPDATE users SET elo=elo+CASE WHEN users.id=$1 THEN $7::real ELSE -$7::real END,
    w=w+CASE WHEN users.id=$1 THEN $8::int ELSE $9::int END,d=d+$10::int,l=l+CASE WHEN users.id=$1 THEN $9::int ELSE $8::int END
    WHERE users.id IN($1,$2) AND EXISTS(SELECT 1 FROM m)) SELECT id FROM m`,
   [me.id,o.id,seed,JSON.stringify(snap),JSON.stringify(res),new Date().toISOString().slice(0,10),delta,+(s===1),+(s===0),+(s===.5)]);
  if(!r)fail('Bu rakiple bugün zaten oynadınız');
  return{id:r.id,seed,...res}}
 if(route==='GET matches')return(await q('SELECT id,seed,result FROM matches WHERE home=$1 OR away=$1 ORDER BY id DESC LIMIT 20',[me.id]))
  .map(m=>({id:m.id,seed:m.seed,...JSON.parse(m.result)}));
 fail('Bulunamadı',404)}
