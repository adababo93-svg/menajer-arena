// Deterministik maç motoru: Math.random ve saat kullanılmaz.
export function rng(seed){let a=2166136261;for(const c of String(seed))a=Math.imul(a^c.charCodeAt(0),16777619);
 return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
export const FORMATIONS={'4-4-2':[1,4,4,2],'4-3-3':[1,4,3,3],'3-5-2':[1,3,5,2],'5-3-2':[1,5,3,2]};
const MENT={savunma:[.85,1.15],dengeli:[1,1],hucum:[1.15,.85]};
const POS=['KL','DF','OS','FV'];
function lineup(team){ // her mevkiye en uygun oyuncular
 const used=new Set(),xi=[];
 FORMATIONS[team.formation].forEach((n,i)=>{for(let k=0;k<n;k++){
  const p=team.players.filter(p=>!used.has(p.id)).sort((a,b)=>score(b,POS[i])-score(a,POS[i])||a.id-b.id)[0];
  used.add(p.id);xi.push({...p,role:POS[i],yellow:0})}});
 return{xi,bench:team.players.filter(p=>!used.has(p.id))}}
export function score(p,role){const v={KL:p.ka,DF:(p.de*2+p.fz+p.hz)/4,OS:(p.pa*2+p.de+p.hu)/4,FV:(p.su*2+p.hu+p.hz)/4}[role];
 return v*(p.pos===role?1:.75)}
export function simulate(home,away,seed){
 const r=rng(seed),events=[];
 const S=[home,away].map(t=>({...lineup(t),name:t.name,m:MENT[t.mentality],goals:0,
  stats:{topla:0,sut:0,isabet:0,pas:0,isabetliPas:0,korner:0,faul:0,sari:0,kirmizi:0,kurtaris:0,penalti:0}}));
 let min=0;
 const eff=(p,k)=>p[k]*(p.role===p.pos?1:.8)*(1-(min/90)*(100-p.da)/250);
 const avg=(s,f)=>s.xi.reduce((a,p)=>a+f(p),0)/11; // eksik oyuncu takımı zayıflatır
 const pick=(list,w)=>{let x=r()*list.reduce((a,p)=>a+w(p),0);for(const p of list)if((x-=w(p))<=0)return p;return list.at(-1)};
 const W={KL:.02,DF:.4,OS:1,FV:2};
 const ev=(type,t,player,extra={})=>events.push({min,type,team:t,player:player.name,...extra});
 const keeper=s=>s.xi.find(p=>p.role==='KL')||{ka:20,da:50,pos:'DF',role:'KL',name:'-'};
 function goal(t,p,a,pen){S[t].goals++;ev('gol',t,p,{...(a&&{assist:a.name}),...(pen&&{penalti:true})})}
 function card(t,p){const s=S[t];const red=r()<.03||++p.yellow===2;
  if(red){s.stats.kirmizi++;s.xi.splice(s.xi.indexOf(p),1);ev('kirmizi',t,p)}else{s.stats.sari++;ev('sari',t,p)}}
 for(min=1;min<=90;min++){
  const mid=S.map(s=>avg(s,p=>eff(p,'pa')*(p.role==='OS'?1.5:1))*(s.xi.filter(p=>p.role==='OS').length+6));
  const t=r()<mid[0]**3/(mid[0]**3+mid[1]**3)?0:1,A=S[t],D=S[1-t];
  A.stats.topla++;
  const passes=3+Math.floor(r()*8),acc=.55+avg(A,p=>eff(p,'pa'))/300;
  A.stats.pas+=passes;for(let i=0;i<passes;i++)if(r()<acc)A.stats.isabetliPas++;
  const att=avg(A,p=>(eff(p,'hu')*2+eff(p,'hz'))/3*({FV:1.6,OS:1,DF:.6,KL:.2}[p.role]))*A.m[0];
  const def=avg(D,p=>(eff(p,'de')*2+eff(p,'fz'))/3*({DF:1.5,OS:1,FV:.5,KL:.2}[p.role]))*D.m[1];
  if(r()<.13){ // faul
   const f=pick(D.xi,p=>p.role==='DF'?2:p.role==='KL'?.05:1);D.stats.faul++;
   if(r()<.025){A.stats.penalti++;A.stats.sut++;
    const k=pick(A.xi,p=>p.su**4),g=keeper(D);ev('penalti',t,k);
    if(r()<.76+(k.su-g.ka)/300){A.stats.isabet++;goal(t,k,null,true)}else{D.stats.kurtaris++;ev('penaltiKacti',t,k)}}
   if(r()<.16)card(1-t,f);
  }else if(r()<.27*(att/(att+def))*2){
   const p=pick(A.xi,p=>W[p.role]*p.su**2),g=keeper(D);A.stats.sut++;
   if(r()<.2+eff(p,'su')/300){A.stats.isabet++;
    if(r()<.30+(eff(p,'su')-eff(g,'ka'))/200){
     const mates=A.xi.filter(x=>x!==p);goal(t,p,r()<.75?pick(mates,x=>x.pa**3*(x.role==='OS'?2:1)):null)}
    else{D.stats.kurtaris++;if(r()<.4)A.stats.korner++}
   }else if(r()<.25)A.stats.korner++;
  }
  for(const [i,s] of S.entries())if(r()<.0015){ // sakatlık
   const p=pick(s.xi,p=>110-p.fz);ev('sakatlik',i,p);
   const sub=s.bench.sort((a,b)=>score(b,p.role)-score(a,p.role))[0];
   s.xi.splice(s.xi.indexOf(p),1);
   if(sub){s.bench.shift();s.xi.push({...sub,role:p.role,yellow:0});ev('degisiklik',i,sub)}}
 }
 const total=S[0].stats.topla+S[1].stats.topla;
 S[0].stats.topla=Math.round(S[0].stats.topla*100/total);S[1].stats.topla=100-S[0].stats.topla;
 return{score:[S[0].goals,S[1].goals],names:[home.name,away.name],stats:S.map(s=>s.stats),events};
}
