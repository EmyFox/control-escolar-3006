import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
const m = new Map();
for (const r of s.requests) for (const e of r.entries) {
  const f = (e.deposit || '').trim();
  if (/\d/.test(f) && !/transfer/i.test(f)) {
    if (!m.has(f)) m.set(f, []);
    m.get(f).push(e.name + ' (' + r.stage + ' ' + r.site + ')');
  }
}
const d = [...m.entries()].filter(([k, v]) => v.length > 1);
console.log('folios numericos duplicados=' + d.length);
for (const [k, v] of d.slice(0, 15)) console.log(' folio=' + k + ' -> ' + v.join(' | '));
