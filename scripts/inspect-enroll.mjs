import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const d=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const BLACK=['nombre','li. ludivina meza gamboa','nombre y firma','del reponsable de solicitud','total de examenes solicitados','total de estudiantes','total pagado $','responsable'];
function isBlack(name){const n=norm(name);return !n||n==='nombre'||n.startsWith('nota:')||BLACK.includes(n)||n.startsWith('total de')||n.startsWith('li. ludivina');}
const okSub=x=>{x=String(x||'').trim();return !x||/^(0?[1-9]|1[0-9]|2[0-2])$/.test(x);};
const rows=d.flatMap(s=>(s.rows||[]).map(r=>({f:s.file,sh:s.sheet,...r}))).filter(r=>!isBlack(r.E)).filter(r=>[r.F,r.G,r.H,r.I].some(x=>String(x||'').trim()&&okSub(x)));
// enrollment patterns
const mats=[...new Set(rows.map(r=>(r.C||'').trim()).filter(Boolean))];
console.log('matriculas unicas crudas='+mats.length);
const digs=mats.map(m=>({raw:m,dig:m.replace(/\D/g,'')}));
const pref={};for(const {dig} of digs){const p=dig.slice(0,6);pref[p]=(pref[p]||0)+1;}
console.log('prefijos 6:',JSON.stringify(pref,null,1).slice(0,2000));
// casos 11 vs 12 mismo nombre
const byName=new Map();
for(const r of rows){const n=norm(r.E);if(!byName.has(n))byName.set(n,[]);byName.get(n).push(r);}
for(const [n,list] of byName){const ds=[...new Set(list.map(r=>r.C.trim().replace(/\D/g,'')))];if(ds.some(x=>x.length===11)&&ds.some(x=>x.length===12)){console.log('11vs12',list[0].E,'=>',ds.join(','));}}
// folio distintos por misma matricula+etapa?
console.log('--- ejemplo ULISES ---');
for(const r of rows.filter(r=>norm(r.E).includes('ulises nayar')).slice(0,5)){console.log(r.f+' f'+r.r+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(',')+' folio='+r.K+' J='+r.J);}
console.log('--- MARCO ROJAS ---');
for(const r of rows.filter(r=>norm(r.E).includes('marco antonio rojas'))){console.log(r.f+' f'+r.r+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(','));}
console.log('--- duplicados exactos archivo (1) ---');
const sig=r=>norm(r.E)+'|'+r.C.trim()+'|'+[r.F,r.G,r.H,r.I].join(',')+'|'+r.K.trim();
const f1='SOLICITUD DE EXAMENES  PARA  ETAPA 2604 B CERRO AZUL HOJA DOS.xlsx',f2='SOLICITUD DE EXAMENES  PARA  ETAPA 2604 B CERRO AZUL HOJA DOS (1).xlsx';
const r1=rows.filter(r=>r.f===f1),r2=rows.filter(r=>r.f===f2);
console.log(f1+'='+r1.length,f2+'='+r2.length);
const s1=new Set(r1.map(sig)),s2=new Set(r2.map(sig));
console.log('interseccion='+[...s1].filter(x=>s2.has(x)).length);
