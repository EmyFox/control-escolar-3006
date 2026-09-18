import fs from 'node:fs';
const dump=JSON.parse(fs.readFileSync('local-data/excel-dump.json','utf8'));
// a) E6 por hoja de CHACUACO
for(const s of dump){
  if(s.file.includes('CHACUACO')||s.file.includes('CHACHUACO')){
    console.log(s.file+' | '+s.sheet+' | C8=['+s.C8+'] E8=['+s.E8+'] E6=['+s.E6+'] rows='+(s.rows||[]).length);
  }
}
console.log('=== E8 hojas 2605-A ===');
for(const s of dump){
  if(s.file.includes('2605-A')){
    console.log(s.file+' | '+s.sheet+' | C8=['+s.C8+'] E8=['+s.E8+'] rows='+(s.rows||[]).length);
  }
}
console.log('=== colision 263006001006 ===');
for(const s of dump){ for(const r of (s.rows||[])){ if((r.C||'').trim()==='263006001006') console.log(s.file+' f'+r.r+' '+r.E); } }
console.log('(si no hay lineas, esta libre)');
console.log('=== quien mas tiene 253006000546 ===');
for(const s of dump){ for(const r of (s.rows||[])){ if((r.C||'').trim()==='253006000546') console.log(s.file+' f'+r.r+' '+r.E); } }
console.log('=== HOJA DOS (1) CHACUACO ===');
for(const s of dump){ if(s.file.includes('HOJA DOS (1)')){ console.log(s.file+' | '+s.sheet+' | C8=['+s.C8+'] E8=['+s.E8+'] rows='+(s.rows||[]).length); for(const r of (s.rows||[]).slice(0,8)) console.log('  f'+r.r+' '+r.C+' '+r.E); } }
