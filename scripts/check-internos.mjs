import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
for (const r of s.requests) {
  const seen = new Map();
  for (const e of r.entries) {
    if (!seen.has(e.studentId)) seen.set(e.studentId, []);
    seen.get(e.studentId).push(e);
  }
  for (const [sid, list] of seen) {
    if (list.length > 1) {
      const st = s.students.find(x => x.id === sid);
      console.log(r.stage + ' | ' + r.site + ' | ' + st.name + ' [' + st.enrollment + ']: ' + list.map(e => '(' + e.subjects.join(',') + ')/folio=' + e.deposit).join(' VS '));
    }
  }
}
