import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const dump=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
function stageOf(file,C8){const m=((C8||'')+' '+file).match(/(\d{2})(0[1-9]|1[0-2])\s*[. -]?\s*([AB])/i);return m?`${m[1]}${m[2]}-${m[3].toUpperCase()}`:'POR CONFIRMAR';}
let rows=[];
for(const sh of dump){if(sh.error||!sh.rows)continue;const stage=stageOf(sh.file,sh.C8);for(const r of sh.rows){rows.push({file:sh.file,sheet:sh.sheet,stage,site:(sh.E8||'').trim()||sh.file.replace(/\.xlsx$/i,''),r:r.r,no:r.B,enrollment:(r.C||'').trim(),first:(r.D||'').trim(),name:(r.E||'').trim().replace(/\s+/g,' '),subs:[r.F,r.G,r.H,r.I].map(x=>String(x||'').trim()).filter(x=>/^(0?[1-9]|1[0-9]|2[0-2])$/.test(x)).map(Number),rawSubs:[r.F,r.G,r.H,r.I],total:r.J,folio:(r.K||'').trim(),firma:(r.L||'').trim()});}}
console.log('filas totales='+rows.length);
const named=rows.filter(r=>r.name);
console.log('con nombre='+named.length);
const byEnroll=new Map(),byName=new Map();
for(const r of named){
  const e=norm(r.enrollment),n=norm(r.name);
  if(e){if(!byEnroll.has(e))byEnroll.set(e,[]);byEnroll.get(e).push(r);}
  if(!byName.has(n))byName.set(n,[]);byName.get(n).push(r);
}
const enrollMultiName=[...byEnroll.entries()].filter(([e,list])=>new Set(list.map(r=>norm(r.name))).size>1);
console.log('matriculas con mas de un nombre='+enrollMultiName.length);
for(const [e,list] of enrollMultiName.slice(0,30)){console.log(' MAT '+e+' -> '+[...new Set(list.map(r=>r.name))].join(' || ').slice(0,200));}
const nameMultiEnroll=[...byName.entries()].filter(([n,list])=>new Set(list.map(r=>norm(r.enrollment)).filter(Boolean)).size>1);
console.log('nombres con mas de una matricula='+nameMultiEnroll.length);
for(const [n,list] of nameMultiEnroll.slice(0,40)){console.log(' NOM '+list[0].name+' -> '+[...new Set(list.map(r=>r.enrollment))].join(', '));}
const badSubs=rows.filter(r=>r.name&&(r.rawSubs.some(x=>String(x||'').trim()&&!/^(\d{1,2})?$/.test(String(x).trim()))||r.subs.some(s=>s<1||s>22)));
console.log('filas con modulos raros='+badSubs.length);
const emptyEnroll=named.filter(r=>!r.enrollment);
console.log('filas sin matricula='+emptyEnroll.length);
const emptyFolio=named.filter(r=>!r.folio);
console.log('filas sin folio='+emptyFolio.length);
const folioInFirma=named.filter(r=>!r.folio&&r.firma&&/\d/.test(r.firma));
console.log('folio probable en FIRMA='+folioInFirma.length,folioInFirma.slice(0,10).map(r=>r.file+' f'+r.r+' '+r.name+' firma='+r.firma).join(' | '));
fs.writeFileSync(path.join(root,'local-data','excel-contrast.json'),JSON.stringify({enrollMultiName:enrollMultiName.map(([e,list])=>({enrollment:e,names:[...new Set(list.map(r=>r.name))],rows:list})),nameMultiEnroll:nameMultiEnroll.map(([n,list])=>({name:list[0].name,enrollments:[...new Set(list.map(r=>r.enrollment))],rows:list})),emptyEnroll,emptyFolio:emptyFolio.length,folioInFirma},null,1));
