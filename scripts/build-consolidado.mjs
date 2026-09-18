import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = process.cwd();
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const cleanName = s => (s || '').trim().replace(/\s+/g, ' ');
const STRIP = new RegExp('[\\u0300-\\u036f]', 'g');
const norm = s => (s || '').normalize('NFD').replace(STRIP, '').toLowerCase().trim().replace(/\s+/g, ' ');

const domainSrc = fs.readFileSync(path.join(root, 'src', 'domain.ts'), 'utf8');
const subjMatch = domainSrc.match(/SUBJECTS = \[([\s\S]*?)\];/);
const SUBJECTS = [...subjMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
if (SUBJECTS.length !== 22) throw new Error('No se pudieron leer las 22 materias, revisa domain.ts');

const dump = JSON.parse(fs.readFileSync(path.join(root, 'local-data', 'excel-dump.json'), 'utf8'));
const BLACK = ['nombre', 'li. ludivina meza gamboa', 'nombre y firma', 'del reponsable de solicitud', 'total de examenes solicitados', 'total de estudiantes', 'total pagado $', 'responsable'];
function isBlack(name) { const n = norm(name); return !n || n === 'nombre' || n.startsWith('nota:') || BLACK.includes(n) || n.startsWith('total de') || n.startsWith('li. ludivina') || n.startsWith('lic. ludivina') || n.startsWith('lic ludivina'); }
const okSub = x => { x = String(x || '').trim(); return !x || /^(0?[1-9]|1[0-9]|2[0-2])$/.test(x); };

// ---- etapa ----
// Correcciones manuales verificadas contra contenido (etapa ausente o mal capturada)
const STAGE_FIX_BY_SHEET = new Map([
  ['SOLICITUD DE EXAMENES de  CHACUACO.xlsx|||MIRAMAR 2602', { stage: '2609-A', fix: 'Etapa ausente: archivo sin C8; los mismos 18 alumnos de CHACUACO llevan 1 (2607-A) → 2,4 (2608-A) → 5,6 (este archivo) → 7,9 (2610-A); la etapa intermedia faltante de CHACUACO es 2609-A' }],
  ['SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx|||CERRO AZUL', { stage: '2605-A', fix: 'Etapa "2605" sin fase: la hoja es el ANEXO de TÉCNICA 76 y comparte E8="SEDE TUXPAN TEC 76 ANEXO" con las hojas 2605-A; se asigna 2605-A' }],
]);
function stageOf(file, sheet, C8, E8) {
  const manual = STAGE_FIX_BY_SHEET.get(`${file}|||${sheet}`);
  if (manual) return { ...manual, inferred: false };
  const combo = `${C8 || ''} ${E8 || ''} ${file}`;
  const m = combo.match(/(\d{2})(0[1-9]|1[0-2])\s*[. \-–]*\s*([AB])/i);
  if (m) return { stage: `${m[1]}${m[2]}-${m[3].toUpperCase()}`, fix: null, inferred: !(C8 || '').trim() };
  return { stage: 'POR CONFIRMAR', fix: `Sin etapa legible (C8="${C8}", archivo="${file}")`, inferred: true };
}

// ---- sede ----
const SITE_MAP = [
  ['sede 041 miramar', 'MIRAMAR'], ['b miramar sede 037', 'MIRAMAR'], ['sede miramar', 'MIRAMAR'], ['miramar', 'MIRAMAR'],
  ['sede 037 esc.sec. tec. 76', 'TÉCNICA 76'], ['a tecnica 76', 'TÉCNICA 76'], ['sede tecnica 76', 'TÉCNICA 76'],
  ['sede tcnica 76', 'TÉCNICA 76'], ['sede tecnica 76 tuxpan', 'TÉCNICA 76 TUXPAN'], ['b sede tecnica 76 tuxpan', 'TÉCNICA 76 TUXPAN'],
  ['tecnica 76 tuxpan oficina 3006', 'TÉCNICA 76 (OFICINA 3006)'], ['sede 76 tuxpan oficina 3006', 'TÉCNICA 76 (OFICINA 3006)'],
  ['sede tuxpan tec 76 anexo', 'TÉCNICA 76 (ANEXO)'], ['sede cerro azul hoja uno', 'CERRO AZUL'], ['sede cerro azul hoja dos', 'CERRO AZUL'],
  ['sede cerro azul ho ja dos', 'CERRO AZUL'], ['sede cerro azul', 'CERRO AZUL'], ['sede tancoco', 'TANCOCO'],
  ['oficina 3006 sede tancoco', 'TANCOCO'], ['oficina 3006 hoja tres tancoco', 'TANCOCO'], ['oficina 3996 sede,la escondida', 'LA ESCONDIDA'],
  ['a sede la calzada y cobos hoja dos', 'CALZADA Y COBOS'], ['a sede la calzada y cobos', 'CALZADA Y COBOS'],
  ['sede la calzada y cobos', 'CALZADA Y COBOS'], ['sede la calzada', 'CALZADA Y COBOS'], ['calzada y cobos', 'CALZADA Y COBOS'],
  ['cobos y calzada hoja dos', 'CALZADA Y COBOS'], ['sede chacuaco hoja dos', 'CHACUACO'], ['a sede chacuaco', 'CHACUACO'], ['sede chacuaco', 'CHACUACO'],
];
const SITE_KEYS = [...SITE_MAP].sort((a, b) => b[0].length - a[0].length);
function fallbackSite(file, sheet) {
  const find = t => {
    if (t.includes('chacuaco') || t.includes('chachuaco')) return 'CHACUACO';
    if (t.includes('tancoco')) return 'TANCOCO';
    if (t.includes('calzada') || t.includes('cobos')) return 'CALZADA Y COBOS';
    if (t.includes('escondida')) return 'LA ESCONDIDA';
    if (t.includes('cerro azul') || t.includes('cero azul') || t.includes('cedrro azul')) return 'CERRO AZUL';
    if (t.includes('tecnica 76') || t.includes('tec 76') || t.includes('solicitud tec')) return 'TÉCNICA 76';
    if (t.includes('miramar')) return 'MIRAMAR';
    if (t.includes('plan 33')) return 'MIRAMAR (PLAN 33)';
    return null;
  };
  return find(norm(sheet || '')) || find(norm(file || ''));
}
// Sede manual verificada: la hoja trae nombre de plantilla, el archivo manda
const SITE_FIX_BY_SHEET = new Map([
  ['SOLICITUD DE EXAMENES de  CHACUACO.xlsx|||MIRAMAR 2602', { site: 'CHACUACO', fix: 'Sede CHACUACO tomada del archivo y E6="SEDE CHACHUACO" (la hoja trae el nombre de plantilla "MIRAMAR 2602")' }],
]);
function siteOf(E8, file, sheet) {
  const manual = SITE_FIX_BY_SHEET.get(`${file}|||${sheet}`);
  if (manual) return { ...manual, inferred: false };
  const n = norm(E8);
  if (!n || n === 'a' || n === 'fase: ______') {
    const fb = fallbackSite(file, sheet);
    return fb ? { site: fb, fix: `Sede inferida del archivo ("${E8 || 'vacía'}")`, inferred: true } : { site: (E8 || '').trim() || sheet, fix: `Sede sin identificar, se usó "${sheet}"`, inferred: true };
  }
  for (const [key, label] of SITE_KEYS) if (n === key || n.includes(key)) return { site: label, fix: null, inferred: false };
  return { site: (E8 || '').trim(), fix: `Sede textual sin normalizar: "${E8}"`, inferred: false };
}

// ---- folio: normalización para comparar ----
function normFolio(f) {
  const raw = String(f || '').trim();
  if (!raw) return '';
  const t = norm(raw);
  if (!/\d/.test(t) && (/transfer/.test(t) || /transefer/.test(t) || /^tra[ns]/.test(t))) return 'transferencia bancaria';
  return t;
}

// ---- nombre: correcciones explícitas ----
const NAME_FIX = new Map(Object.entries({
  'mario del ngel bautista': 'MARIO DEL ANGEL BAUTISTA',
  'c. ivan andoney rodriguez': 'CHRISTIAN IVAN ANDONEY RODRIGUEZ',
  'cristian ivan andoney rodriguez': 'CHRISTIAN IVAN ANDONEY RODRIGUEZ',
  'andoney rodriguez herminio': 'HERMINIO ANDONEY RODRIGUEZ',
  'diana b del angel flores': 'BEATRIZ DEL ANGEL FLORES',
  'itsmeen morgado roldan': 'ITSEEM MORGADO ROLDAN',
  'itseem morgado roldan': 'ITSEEM MORGADO ROLDAN',
  'lilia del carmen hernandez p': 'LIDIA DEL CARMEN HERNANDEZ PASTRANA',
  'lidia del carmen hernandez pastrana': 'LIDIA DEL CARMEN HERNANDEZ PASTRANA',
  'lucero juarez ferraol': 'LUCERO JUAREZ FERRAL',
  'lucero juarez ferraol': 'LUCERO JUAREZ FERRAL',
  'marise la antonio cruz': 'MARISELA ANTONIO CRUZ',
  'mariciela antonio cruz': 'MARISELA ANTONIO CRUZ',
  'maricela antnio cruz': 'MARISELA ANTONIO CRUZ',
  'diana gisela baurtista perez': 'DIANA GISELA BAUTISTA PEREZ',
  'kevin lorenzo martinez gzz': 'KEVIN LORENZO MARTINEZ GONZALEZ',
  'kevin lorenzo martinez gonzalez': 'KEVIN LORENZO MARTINEZ GONZALEZ',
  'christo`her samael garca hernandez': 'CHRISTOPHER SAMAEL GARZA HERNANDEZ',
  'christofher samael garza hdez.': 'CHRISTOPHER SAMAEL GARZA HERNANDEZ',
  'chistopher samael garza hernandez': 'CHRISTOPHER SAMAEL GARZA HERNANDEZ',
}));

// ---- matrícula: correcciones explícitas ----
const ENROLL_FIX = new Map(Object.entries({
  '26300600777': '263006000777', '26300600030': '263006000030', '25300600383': '253006000383',
  '25300600581': '253006000581', '26300000580': '263006000580', '26300600656': '263006000656',
  '25300600042': '253006000042', '24300600098': '243006000098', '25306000196': '253006000196',
  '25306000240': '253006000240', '23006000547': '253006000547', '25300600118': '253006000118',
  '26306000579': '263006000579', '-263006000470': '263006000470', '2230006001284': '223006001284',
  '2530006000546': '263006000546', '2330060000660': '233006000660', '2630060009809': '263006000809',
  '25300000042': '253006000042', '243996000218': '243006000218', '253000600338': '253006000338',
  '25300600174': '253006000174', '26300600049': '263006000049',
}));
const ENROLL_FIX_BY_NAME = [
  { name: 'luz maria posadas huerta', from: '63004001541', to: '263006001093' },
  { name: 'juan leandro carrillo de la cruz', from: '253006000546', to: '253006000547' },
  { name: 'diana gisela bautista perez', from: '2|13001010417', to: '213001010417' },
  { name: 'marco antonio rojas lorenzo', from: '263004001006', to: '263006001006' },
  { name: 'marco antonio rojas lorenzo', from: '263005001006', to: '263006001006' },
  { name: 'marco antonio rojas lorenzo', from: '264004001006', to: '263006001006' },
  { name: 'nery vianey rosas guzman', from: '253006000514', to: '253006000414' },
  { name: 'angie michelle aguilar hernandez', from: '253006000041', to: '263006000041' },
  { name: 'alondra garcia cruz', from: '253006000832', to: '263006000832' },
  { name: 'evangelina santiago gonzalez', from: '253006000755', to: '263006000755' },
  { name: 'luis angel orizaga sanchez', from: '253006000711', to: '263006000711' },
  { name: 'roberto ramirez del angel', from: '243006000164', to: '243006000764' },
  { name: 'lilia del carmen hernandez p', from: '243006000218', to: '243006000218' },
];
const ENROLL_TO_NAME = new Map(Object.entries({
  '243006000218': 'lidia del carmen hernandez pastrana',
  '233006000154': 'itseem morgado roldan',
}));
function fixEnrollment(raw, nameNorm) {
  const r = (raw || '').trim();
  if (!r) return { enrollment: '', fix: 'Sin matrícula en el Excel' };
  for (const rule of ENROLL_FIX_BY_NAME) if (nameNorm.includes(rule.name) && r === rule.from) return { enrollment: rule.to, fix: `Matrícula corregida ${r} → ${rule.to}` };
  if (ENROLL_FIX.has(r)) {
    const fixedName = ENROLL_TO_NAME.get(ENROLL_FIX.get(r));
    if (fixedName && nameNorm !== fixedName && !nameNorm.includes(fixedName) && !fixedName.includes(nameNorm)) {
      // La matrícula corregida pertenece a otra persona: se conserva la original para revisión
      return { enrollment: r, fix: `Matrícula "${r}" se parece a la de "${fixedName}"; se conserva tal cual para confirmar identidad` };
    }
    return { enrollment: ENROLL_FIX.get(r), fix: `Matrícula corregida ${r} → ${ENROLL_FIX.get(r)}` };
  }
  if (r.replace(/\D/g, '').length !== 12 && /\d/.test(r)) return { enrollment: r, fix: `Matrícula con formato raro, se conserva tal cual: "${r}"` };
  return { enrollment: r, fix: null };
}

// Unificación por nombre cuando el historial demuestra que es la misma persona
// con dos matrículas (mismo nombre normalizado, los módulos no se contradicen).
const ENROLL_MERGE_BY_NAME = new Map(Object.entries({
  'lilia del carmen hernandez p': { keep: '243006000218', drop: ['243996000218'] },
  'itsmeen morgado roldan': { keep: '233006000154', drop: [] },
}));

// ---- filas ----
const warnings = [];
const rows = [];
for (const s of dump) {
  for (const r of (s.rows || [])) {
    if (isBlack(r.E)) continue;
    const subs = [r.F, r.G, r.H, r.I].map(x => String(x || '').trim()).filter(x => /^(0?[1-9]|1[0-9]|2[0-2])$/.test(x)).map(Number);
    const weirdSubs = [r.F, r.G, r.H, r.I].map(x => String(x || '').trim()).filter(x => x && !/^(0?[1-9]|1[0-9]|2[0-2])$/.test(x) && !/^total/i.test(x));
    let name = cleanName(r.E);
    const fixedName = NAME_FIX.get(norm(name));
    if (fixedName && fixedName !== name) { warnings.push(`Nombre corregido "${name}" → "${fixedName}" ("${s.file}" f${r.r})`); name = fixedName; }
    const nameNorm = norm(name);
    if (!subs.length) {
      if (/^(ingles(\s+v|\s+5|\s+[ivx]+)?|plan\s*33|textos?\b|testos?\b)/.test(nameNorm)) { warnings.push(`Fila ignorada (renglón de materia o etiqueta, no alumno): "${s.file}" f${r.r} ${name}`); continue; }
      if (/^\d+$/.test(nameNorm) || nameNorm.length < 3) { warnings.push(`Fila ignorada (no es alumno): "${s.file}" f${r.r} "${name}"`); continue; }
      // alumno real sin módulos: se registra como alumno sin historial
      const { enrollment, fix } = fixEnrollment(r.C, nameNorm);
      rows.push({ file: s.file, sheet: s.sheet, row: r.r, name, nameNorm, enrollment, subs: [], folio: (r.K || '').trim(), firma: (r.L || '').trim(), C8: s.C8, E8: s.E8, noSubjects: true });
      warnings.push(`Alumno sin módulos (se crea sin historial, revisar): ${name} [${enrollment || 'sin matrícula'}] en "${s.file}" f${r.r}${fix ? ' · ' + fix : ''}`);
      continue;
    }
    const uniqSubs = [...new Set(subs)].sort((a, b) => a - b);
    if (uniqSubs.length !== subs.length) warnings.push(`Módulo repetido en la fila, se unificó: ${name} en "${s.file}" f${r.r}`);
    const { enrollment, fix } = fixEnrollment(r.C, nameNorm);
    if (fix && enrollment) warnings.push(`${name}: ${fix} ("${s.file}" f${r.r})`);
    if (!enrollment) warnings.push(`Sin matrícula: ${name} en "${s.file}" f${r.r} (módulos ${uniqSubs.join(',')})`);
    if (weirdSubs.length) warnings.push(`Celda de módulo ignorada en ${name} ("${s.file}" f${r.r}): "${weirdSubs.join('", "')}"`);
    const total = String(r.J || '').trim();
    if (total && Number(total) !== uniqSubs.length) warnings.push(`TOTAL (col J=${total}) no coincide con módulos (${uniqSubs.join(',')}) en ${name}, "${s.file}" f${r.r}; se respetan los módulos`);
    let folio = (r.K || '').trim();
    const firma = (r.L || '').trim();
    if (!folio && firma && /\d/.test(firma)) { folio = firma; warnings.push(`Folio tomado de columna FIRMA para ${name} ("${s.file}" f${r.r}): "${firma}"`); }
    if (!folio) warnings.push(`Sin folio de depósito: ${name} en "${s.file}" f${r.r}`);
    rows.push({ file: s.file, sheet: s.sheet, row: r.r, name, nameNorm, enrollment, subs: uniqSubs, folio, firma, C8: s.C8, E8: s.E8, noSubjects: false });
  }
}

// ---- alumnos canónicos ----
const byKey = new Map();
for (const r of rows) {
  let key = r.enrollment ? 'MAT:' + r.enrollment : 'NOM:' + r.nameNorm;
  const merge = ENROLL_MERGE_BY_NAME.get(r.nameNorm);
  if (merge && r.enrollment && (merge.drop.includes(r.enrollment) || r.enrollment === merge.keep)) {
    if (r.enrollment !== merge.keep) {
      warnings.push(`"${r.name}": matrícula ${r.enrollment} unificada a ${merge.keep} (misma persona, historial continuo)`);
      r.enrollment = merge.keep;
    }
    key = 'MAT:' + merge.keep;
  }
  if (!byKey.has(key)) byKey.set(key, []);
  byKey.get(key).push(r);
}
const students = [];
const studentIdByKey = new Map();
for (const [key, list] of byKey) {
  const id = uid();
  studentIdByKey.set(key, id);
  const nameCount = new Map();
  for (const r of list) nameCount.set(r.name, (nameCount.get(r.name) || 0) + 1);
  const names = [...nameCount.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const canonical = names[0][0];
  if (names.length > 1) warnings.push(`Variantes de nombre unificadas en "${canonical}": ${names.map(([n, c]) => `"${n}" (x${c})`).join(', ')}`);
  const siteCount = new Map();
  for (const r of list) { const { site } = siteOf(r.E8, r.file, r.sheet); siteCount.set(site, (siteCount.get(site) || 0) + 1); }
  const site = [...siteCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const enrollSeen = [...new Set(list.map(r => r.enrollment).filter(Boolean))];
  const notes = [];
  if (key.startsWith('NOM:')) notes.push('Sin matrícula en los Excels; clave generada por nombre.');
  if (list.some(r => r.noSubjects)) notes.push('Aparece en Excel sin módulos solicitados.');
  students.push({ id, name: canonical, enrollment: list[0].enrollment, curp: '', phone: '', email: '', site, notes: notes.join(' '), createdAt: now(), updatedAt: now(), _variants: names.map(n => n[0]), _enrollments: enrollSeen });
}
// mismo nombre normalizado con 2+ matrículas distintas ya resuelto por frecuencia: reportar
{
  const byName = new Map();
  for (const r of rows) { if (!byName.has(r.nameNorm)) byName.set(r.nameNorm, []); byName.get(r.nameNorm).push(r); }
  for (const [n, list] of byName) {
    const mats = [...new Set(list.map(r => r.enrollment).filter(Boolean))];
    if (mats.length > 1) {
      const cnt = new Map();
      for (const r of list) cnt.set(r.enrollment, (cnt.get(r.enrollment) || 0) + 1);
      const win = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
      warnings.push(`"${list[0].name}" aparece con ${mats.length} matrículas (${mats.join(', ')}); se usa ${win} y las demás quedan anotadas para confirmar`);
      const st = students.find(s => s.enrollment === win);
      if (st) st.notes = (st.notes ? st.notes + ' ' : '') + `Matrículas alternativas vistas: ${mats.filter(m => m !== win).join(', ')}.`;
    }
  }
}

// ---- solicitudes: un candidato por hoja ----
const candidates = new Map();
for (const r of rows) {
  if (r.noSubjects) continue;
  const { stage, fix: stageFix, inferred: stageInf } = stageOf(r.file, r.sheet, r.C8, r.E8);
  if (stageFix) warnings.push(`${r.name} ("${r.file}" f${r.row}): ${stageFix}`);
  const { site, fix: siteFix, inferred: siteInf } = siteOf(r.E8, r.file, r.sheet);
  if (siteFix) warnings.push(`"${r.file}" hoja "${r.sheet}": ${siteFix} → "${site}"`);
  const key = `${r.file}|||${r.sheet}`;
  if (!candidates.has(key)) candidates.set(key, { file: r.file, sheet: r.sheet, stage, site, stageInf: !!stageInf, siteInf: siteInf !== false, hasC8: !!(r.C8 || '').trim(), center: 'CENTRO DE SERVICIOS 3006 TUXPAN', entries: [], fixes: new Set() });
  const c = candidates.get(key);
  if (c.stage !== stage) { c.fixes.add(`etapas mezcladas en la hoja (${c.stage} vs ${stage}), se conserva ${c.stage}`); }
  if (c.site !== site) { c.fixes.add(`sedes mezcladas en la hoja ("${c.site}" vs "${site}"), se conserva "${c.site}"`); }
  const skey = r.enrollment ? 'MAT:' + r.enrollment : 'NOM:' + r.nameNorm;
  const dupe = c.entries.find(e => e._skey === skey);
  if (dupe) {
    const union = [...new Set([...dupe.subjects, ...r.subs])].sort((a, b) => a - b);
    if (union.length <= 4) { dupe.subjects = union; c.fixes.add(`${r.name}: dos filas en la misma hoja, módulos unificados (${union.join(',')})`); }
    else c.fixes.add(`${r.name}: dos filas en la misma hoja, se conserva la primera`);
    continue;
  }
  c.entries.push({ id: uid(), studentId: studentIdByKey.get(skey), name: r.name, enrollment: r.enrollment, firstRequest: false, subjects: r.subs, deposit: r.folio, payment: 0, results: {}, _skey: skey, _src: `${r.file} f${r.row}` });
}
// corrección 2707 → 2607 y reporte
for (const c of candidates.values()) {
  if (c.stage === '2707-B') { c.stage = '2607-B'; c.fixes.add('etapa 2707-B corregida a 2607-B (año futuro imposible; coincide con etapa 2607-B existente)'); }
  if (c.stage === '2707-A') { c.stage = '2607-A'; c.fixes.add('etapa 2707-A corregida a 2607-A (año futuro imposible; coincide con etapa 2607-A existente)'); }
  for (const f of c.fixes) warnings.push(`"${c.file}" hoja "${c.sheet}": ${f}`);
}
// ---- dedup por contenido: hojas copiadas entre archivos ----
// Reglas en orden:
// 1) Misma etapa y mismos renglones (alumno + módulos + folio) = la misma lista
//    guardada en dos archivos. Se conserva una sola copia.
// 2) El renglón sin C8 ni folio numérico que repite alumno + módulos de otro
//    renglón con C8 y folio numérico = copia de trabajo. Se descarta la copia.
{
  const contentSig = c => JSON.stringify([c.stage, c.entries.map(e => [e.studentId, e.subjects, normFolio(e.deposit)]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
  const byContent = new Map();
  for (const c of candidates.values()) {
    const s = contentSig(c);
    if (!byContent.has(s)) byContent.set(s, []);
    byContent.get(s).push(c);
  }
  const score = c => (c.stageInf ? 0 : 2) + (c.hasC8 ? 2 : 0) + (c.siteInf ? 0 : 1) + (norm(c.sheet).includes(norm(c.site).split(' ')[0].toLowerCase()) ? 1 : 0);
  for (const group of byContent.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => score(b) - score(a) || a.file.localeCompare(b.file));
    const keep = group[0];
    keep._files = [`${keep.file} / ${keep.sheet}`];
    for (const drop of group.slice(1)) {
      keep._files.push(`${drop.file} / ${drop.sheet}`);
      candidates.delete(`${drop.file}|||${drop.sheet}`);
      warnings.push(`Hoja copiada entre archivos, unificada en etapa ${keep.stage} "${keep.site}" (${keep.entries.length} alumnos): se conserva "${keep.file}" / "${keep.sheet}" y se descarta "${drop.file}" / "${drop.sheet}"`);
    }
  }
  // Renglones huérfanos: la misma persona con los mismos módulos en dos hojas de
  // la misma etapa, una sin C8 ni folio numérico. La hoja con C8 manda.
  const rowIndex = new Map();
  for (const c of candidates.values()) {
    for (const e of c.entries) {
      const k = `${e.studentId}|${c.stage}|${[...e.subjects].sort((a, b) => a - b).join(',')}`;
      if (!rowIndex.has(k)) rowIndex.set(k, []);
      rowIndex.get(k).push({ c, e });
    }
  }
  const numericFolio = f => /\d/.test(f || '') && !/transfer/i.test(f || '');
  for (const list of rowIndex.values()) {
    if (list.length < 2) continue;
    const strong = list.filter(x => x.c.hasC8 && numericFolio(x.e.deposit));
    const weak = list.filter(x => !x.c.hasC8 && !numericFolio(x.e.deposit));
    if (!strong.length || !weak.length) continue;
    for (const w of weak) {
      if (!candidates.has(`${w.c.file}|||${w.c.sheet}`)) continue;
      w.c.entries = w.c.entries.filter(e => e !== w.e);
      warnings.push(`"${w.e.name}" (etapa ${w.c.stage}): el renglón de "${w.c.file}" / "${w.c.sheet}" repite alumno y módulos del renglón con folio "${strong[0].e.deposit}" de "${strong[0].c.file}"; se conserva el renglón con folio y se descarta la copia sin folio`);
    }
  }
  for (const [key, c] of [...candidates.entries()]) {
    if (!c.entries.length) { warnings.push(`Hoja vacía tras quitar copias (etapa ${c.stage} "${c.site}"): se elimina · ${c.file} / ${c.sheet}`); candidates.delete(key); }
  }
  for (const c of candidates.values()) if (!c._files) c._files = [`${c.file} / ${c.sheet}`];
}
// ---- fusión por etapa + sede: las hojas UNO/DOS son partes de la misma solicitud ----
const requests = [];
{
  const byGroup = new Map();
  for (const c of [...candidates.values()].sort((a, b) => a.file.localeCompare(b.file))) {
    const g = `${c.stage}|||${norm(c.site)}`;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(c);
  }
  for (const group of byGroup.values()) {
    const base = group[0];
    const merged = { id: uid(), stage: base.stage, center: base.center, site: base.site, receipt: '', status: 'Solicitada', entries: [], createdAt: now(), updatedAt: now(), _files: [] };
    for (const c of group) {
      merged._files.push(...c._files);
      for (const e of c.entries) {
        const dupes = merged.entries.filter(x => x.studentId === e.studentId);
        if (!dupes.length) { const { _skey, _src, ...clean } = e; merged.entries.push(clean); continue; }
        const numericFolio = f => /\d/.test(f || '') && !/transfer/i.test(f || '');
        // Mismo alumno, módulos que no se tocan y folio numérico distinto:
        // la captura se partió en dos hojas (UNO/DOS). Se fusiona en una sola fila
        // con la unión de módulos y se reportan ambos folios.
        const disjoint = dupes.find(d => e.subjects.every(s => !d.subjects.includes(s)) && numericFolio(e.deposit) && numericFolio(d.deposit) && normFolio(e.deposit) !== normFolio(d.deposit));
        if (disjoint) {
          const union = [...new Set([...disjoint.subjects, ...e.subjects])].sort((a, b) => a - b);
          if (union.length <= 4) {
            const oldFolio = disjoint.deposit;
            disjoint.subjects = union;
            disjoint.deposit = `${oldFolio} + ${e.deposit}`;
            warnings.push(`${e.name} (etapa ${merged.stage} "${merged.site}"): su captura se partió en dos hojas; módulos fusionados (${union.join(',')}) con folios "${disjoint.deposit}" (antes "${oldFolio}" y "${e.deposit}")`);
          } else {
            warnings.push(`${e.name} (etapa ${merged.stage} "${merged.site}"): aparece en dos hojas con módulos distintos que no caben en una fila (límite 4); se conserva la primera (${disjoint.subjects.join(',')}, folio "${disjoint.deposit}") y se descarta la segunda (${e.subjects.join(',')}, folio "${e.deposit}")`);
          }
          continue;
        }
        const dupe = dupes[0];
        const union = [...new Set([...dupe.subjects, ...e.subjects])].sort((a, b) => a - b);
        if (union.length <= 4) {
          if (union.length > dupe.subjects.length) {
            dupe.subjects = union;
            if (normFolio(e.deposit) !== normFolio(dupe.deposit)) warnings.push(`${e.name} (etapa ${merged.stage} "${merged.site}"): aparece en dos hojas con folios distintos ("${dupe.deposit}" y "${e.deposit}"); módulos unificados (${union.join(',')}), se conserva el primer folio`);
            else if (e.subjects.some(s => !dupe.subjects.includes(s))) warnings.push(`${e.name} (etapa ${merged.stage} "${merged.site}"): aparece en dos hojas, módulos unificados (${union.join(',')})`);
          }
        } else warnings.push(`${e.name} (etapa ${merged.stage} "${merged.site}"): aparece en dos hojas y la unión supera 4 módulos; se conserva la primera fila (${dupe.subjects.join(',')})`);
      }
    }
    if (group.length > 1) warnings.push(`Etapa ${merged.stage} "${merged.site}": ${group.length} hojas fusionadas en una sola solicitud (${merged.entries.length} alumnos) · ${merged._files.join(' | ')}`);
    requests.push(merged);
  }
}
// Fusión de solicitudes contiguas de la misma sede: si la etapa B contiene a todos
// los alumnos de la etapa A (mismos módulos) más alumnos nuevos, B es la versión
// corregida y ampliada de A. Se conserva B y se reporta A como borrador previo.
{
  const order = ['2511-A', '2512-A', '2601-B', '2602-A', '2603-B', '2604-B', '2605-A', '2605-B', '2606-A', '2607-A', '2607-B', '2608-A', '2608-B', '2609-A', '2609-B', '2610-A'];
  const idx = s => order.indexOf(s);
  const bySite = new Map();
  for (const r of requests) {
    const k = norm(r.site);
    if (!bySite.has(k)) bySite.set(k, []);
    bySite.get(k).push(r);
  }
  for (const group of bySite.values()) {
    group.sort((a, b) => idx(a.stage) - idx(b.stage));
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const A = group[i], B = group[j];
        if (idx(B.stage) - idx(A.stage) > 2 || idx(B.stage) <= idx(A.stage)) continue;
        if (!A.entries.length || !B.entries.length) continue;
        const bByStu = new Map(B.entries.map(e => [e.studentId, e]));
        const overlap = A.entries.filter(e => {
          const b = bByStu.get(e.studentId);
          return b && normFolio(b.deposit) === normFolio(e.deposit) && [...e.subjects].sort((a, b2) => a - b2).join(',') === [...b.subjects].sort((a, b2) => a - b2).join(',');
        });
        if (overlap.length === A.entries.length && B.entries.length > A.entries.length && overlap.length >= 3) {
          warnings.push(`Etapa ${A.stage} "${A.site}" (${A.entries.length} alumnos) queda absorbida por ${B.stage} "${B.site}" (${B.entries.length} alumnos): todos sus renglones aparecen idénticos más alumnos nuevos; se conserva ${B.stage} como versión corregida · ${A._files.join(' | ')}`);
          requests.splice(requests.indexOf(A), 1);
          group.splice(i, 1); i--;
          break;
        }
      }
    }
  }
}
{
  const seen = new Map();
  for (const req of requests) {
    for (const e of [...req.entries]) {
      const k = `${e.studentId}|${req.stage}|${[...e.subjects].sort((a, b) => a - b).join(',')}|${normFolio(e.deposit)}`;
      if (!seen.has(k)) { seen.set(k, { req, entry: e }); continue; }
      const prev = seen.get(k);
      const st = students.find(s => s.id === e.studentId);
      warnings.push(`"${st ? st.name : e.name}" figura con los mismos módulos (${e.subjects.join(',')}) y folio ("${e.deposit}") en etapa ${req.stage} tanto en "${prev.req.site}" como en "${req.site}"; se conserva en "${prev.req.site}" y se quita de "${req.site}" (copia entre sedes)`);
      req.entries = req.entries.filter(x => x !== e);
    }
  }
  for (let i = requests.length - 1; i >= 0; i--) {
    if (!requests[i].entries.length) { warnings.push(`Solicitud vacía tras quitar copias (etapa ${requests[i].stage} "${requests[i].site}"): se elimina · ${requests[i]._files.join(' | ')}`); requests.splice(i, 1); }
  }
}
requests.sort((a, b) => a.stage.localeCompare(b.stage) || a.site.localeCompare(b.site));
for (const r of requests) {
  if (r.stage === 'POR CONFIRMAR') warnings.push(`Solicitud POR CONFIRMAR (${r.entries.length} alumnos, "${r.site}"): asigna la etapa manualmente · fuentes: ${r._files.join(' | ')}`);
}

const state = {
  version: 1,
  students: students.map(({ _variants, _enrollments, ...s }) => s),
  requests: requests.map(({ _files, ...r }) => r),
  documents: [],
  settings: { center: 'CENTRO DE SERVICIOS 3006 TUXPAN', site: '', subjects: SUBJECTS },
  updatedAt: now(),
};
fs.writeFileSync(path.join(root, 'CEPA-respaldo-consolidado-excels.json'), JSON.stringify(state, null, 1));
const report = {
  generado: now(),
  resumen: {
    archivosExcel: new Set(dump.map(d => d.file)).size,
    hojas: dump.length,
    filasValidas: rows.length,
    alumnos: state.students.length,
    solicitudes: state.requests.length,
    examenes: state.requests.reduce((n, r) => n + r.entries.reduce((m, e) => m + e.subjects.length, 0), 0),
    porConfirmar: requests.filter(r => r.stage === 'POR CONFIRMAR').length,
  },
  solicitudes: requests.map(r => ({ etapa: r.stage, sede: r.site, alumnos: r.entries.length, fuentes: r._files })),
  advertencias: warnings,
};
fs.writeFileSync(path.join(root, 'local-data', 'reporte-consolidacion.json'), JSON.stringify(report, null, 1));
console.log(`alumnos=${state.students.length} solicitudes=${state.requests.length} advertencias=${warnings.length}`);
console.log('POR CONFIRMAR: ' + requests.filter(r => r.stage === 'POR CONFIRMAR').map(r => r.site + ' (' + r.entries.length + ')').join(' | '));
