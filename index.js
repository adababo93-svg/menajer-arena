import {neon} from '@neondatabase/serverless';
import {api,SCHEMA} from './app.js';
let ready;
export default async function handler(req,res){
 try{
  if(!process.env.DATABASE_URL)throw Error('DATABASE_URL eksik: Vercel’de Neon veritabanını projeye bağlayın');
  const sql=neon(process.env.DATABASE_URL),q=(t,p)=>sql.query(t,p);
  ready??=(async()=>{for(const s of SCHEMA)await q(s,[])})().catch(e=>{ready=null;throw e});await ready;
  const body=typeof req.body==='object'&&req.body?req.body:{};
  res.status(200).json(await api(q,req.method,String(req.query.p),body,(req.headers.authorization||'').slice(7)));
 }catch(e){const c=Number.isInteger(e.code)?e.code:500;if(c===500)console.error(e);
  res.status(c).json({error:c===500?'Sunucu hatası: '+(process.env.DATABASE_URL?'kayıtlara bakın':e.message):e.message})}
}
