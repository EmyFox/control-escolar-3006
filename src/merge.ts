// Fusión de dos copias del mismo expediente: la de esta computadora y la de la
// nube. Regla de oro: **nunca se pierde un dato**.
//  - Gana el registro con `updatedAt` más reciente, pero un CURP, teléfono,
//    correo o matrícula vacíos jamás pisan uno capturado.
//  - Si los dos lados capturaron valores distintos del mismo campo, se conserva
//    la versión ganadora y la otra queda en `conflicts` para revisarla.
//  - Lo borrado se guarda 30 días en `trash` con todo su contenido.
//  - Las filas de una solicitud se suman; solo se quitan si se marcaron en `removed`.
// La fusión es idempotente: aplicarla dos veces da el mismo resultado.
import { type AppState, type ExamRequest, type Student, type StudentDocument, now } from './domain';
export type MergeStats = { addedStudents:number; addedRequests:number; addedDocuments:number; recoveredFields:number; restoredStudents:number; conflicts:number };
export type MergeResult = { state:AppState; stats:MergeStats; changed:boolean };
export type TrashKind = 'student' | 'request' | 'document';
export type DuplicatePair = { reason:'CURP'|'Matrícula'|'Nombre'; a:Student; b:Student };
export const TRASH_DAYS = 30;
const DAY = 86400000;
const MAX_TRASH = { students:60, requests:40, documents:60 };
const MAX_CONFLICTS = 20;
// Datos personales que jamás deben quedar en blanco por una copia vieja.
const PROTECTED = ['curp','phone','email','enrollment'] as const;
// Campos donde dos valores capturados distintos sí son un conflicto real.
const COMPARED: (keyof Student)[] = ['name','enrollment','curp','phone','email','site','notes'];
const stamp = (value?:string) => value || '';
const unique = (list:string[]) => [...new Set(list)];
const alive = (at:string) => { const t = new Date(at).getTime(); return Number.isFinite(t) && Date.now() - t < TRASH_DAYS * DAY; };
export const emptyMergeStats = ():MergeStats => ({ addedStudents:0, addedRequests:0, addedDocuments:0, recoveredFields:0, restoredStudents:0, conflicts:0 });
function conflictingFields(winner:Student, loser:Student):string[]{
 return COMPARED.filter((field)=>{
  const a = String(winner[field] ?? '').trim();
  const b = String(loser[field] ?? '').trim();
  return a !== '' && b !== '' && a !== b;
 });
}
function conflictingRequestFields(winner:ExamRequest, loser:ExamRequest):string[]{
 const fields:string[] = [];
 for(const field of ['stage','site','receipt'] as const){
  const a = (winner[field] || '').trim();
  const b = (loser[field] || '').trim();
  if(a && b && a !== b) fields.push(field);
 }
 for(const entry of winner.entries){
  const other = loser.entries.find((e)=>e.studentId === entry.studentId);
  if(!other) continue;
  const folioA = (entry.deposit || '').trim();
  const folioB = (other.deposit || '').trim();
  if(folioA && folioB && folioA !== folioB) fields.push('folio de depósito');
  if(entry.payment > 0 && other.payment > 0 && entry.payment !== other.payment) fields.push('importe');
  const modules = (list:number[]) => [...list].sort((x,y)=>x-y).join(',');
  if(entry.subjects.length && other.subjects.length && modules(entry.subjects) !== modules(other.subjects)) fields.push('módulos');
 }
 return unique(fields);
}
function mergeStudent(a:Student, b:Student, stats:MergeStats){
 const [win,lose] = stamp(a.updatedAt) >= stamp(b.updatedAt) ? [a,b] : [b,a];
 const fields = conflictingFields(win, lose);
 const student:Student = { ...win };
 for(const field of PROTECTED){
  if(!student[field] && lose[field]){ student[field] = lose[field]; stats.recoveredFields++; }
 }
 if(!student.face && lose.face) student.face = lose.face;
 student.createdAt = [a.createdAt,b.createdAt].filter(Boolean).sort()[0] || win.createdAt;
 return { student, fields, winner:win, loser:lose };
}
function mergeRequest(a:ExamRequest, b:ExamRequest){
 const [win,lose] = stamp(a.updatedAt) >= stamp(b.updatedAt) ? [a,b] : [b,a];
 const fields = conflictingRequestFields(win, lose);
 const removed = unique([...(win.removed || []), ...(lose.removed || [])]);
 const entries = win.entries.map((entry)=>{
  const other = lose.entries.find((x)=>x.studentId === entry.studentId);
  if(!other) return entry;
  // El folio de depósito o los resultados ya capturados no se borran solos.
  const results = { ...entry.results };
  for(const [key,value] of Object.entries(other.results)) if((results[key] ?? 'Pendiente') === 'Pendiente' && value !== 'Pendiente') results[key] = value;
  return { ...entry, deposit: entry.deposit || other.deposit, results };
 });
 // Filas que el otro equipo agregó: se suman, salvo que se hayan quitado a propósito.
 for(const entry of lose.entries) if(!entries.some((x)=>x.studentId === entry.studentId)) entries.push(entry);
 const kept = entries.filter((entry)=>!removed.includes(entry.studentId));
 return { request:{ ...win, entries:kept, removed:removed.filter((id)=>!kept.some((e)=>e.studentId === id)) }, fields, winner:win, loser:lose };
}
function mergeTrash(a:AppState['trash'], b:AppState['trash']):AppState['trash']{
 const pick = <T extends { at:string; data:{ id:string } }>(x:T[], y:T[], max:number) => {
  const map = new Map<string,T>();
  for(const item of [...x, ...y]){
   if(!alive(item.at)) continue;
   const previous = map.get(item.data.id);
   if(!previous || stamp(item.at) > stamp(previous.at)) map.set(item.data.id, item);
  }
  return [...map.values()].sort((p,q)=>stamp(q.at).localeCompare(stamp(p.at))).slice(0,max);
 };
 return {
  students: pick(a.students, b.students, MAX_TRASH.students),
  requests: pick(a.requests, b.requests, MAX_TRASH.requests),
  documents: pick(a.documents, b.documents, MAX_TRASH.documents),
 };
}
function mergeConflicts(a:AppState['conflicts'], b:AppState['conflicts'], found:{ students:AppState['conflicts']['students']; requests:AppState['conflicts']['requests'] }):AppState['conflicts']{
 const key = (item:{ id:string; loser:{ updatedAt:string } }) => `${item.id}|${stamp(item.loser.updatedAt)}`;
 const pick = <T extends { at:string; id:string; loser:{ updatedAt:string } }>(x:T[], y:T[], max:number) => {
  const map = new Map<string,T>();
  for(const item of [...x, ...y]){
   if(!alive(item.at)) continue;
   const k = key(item);
   const previous = map.get(k);
   if(!previous || stamp(item.at) > stamp(previous.at)) map.set(k, item);
  }
  return [...map.values()].sort((p,q)=>stamp(q.at).localeCompare(stamp(p.at))).slice(0,max);
 };
 return {
  students: pick([...a.students, ...b.students], found.students, MAX_CONFLICTS),
  requests: pick([...a.requests, ...b.requests], found.requests, MAX_CONFLICTS),
 };
}
// Toda referencia debe existir: la app rechaza expedientes rotos. Si llega una
// copia con referencias huérfanas, se recortan en vez de romper la apertura.
export function pruneState(state:AppState):AppState{
 const ids = new Set(state.students.map((s)=>s.id));
 const requests = state.requests.map((r)=>({ ...r, entries:r.entries.filter((e)=>ids.has(e.studentId)) }));
 const documents = state.documents.filter((d)=>ids.has(d.studentId));
 return { ...state, requests, documents };
}
export function mergeStates(local:AppState, cloud:AppState | null | undefined):MergeResult{
 const stats = emptyMergeStats();
 if(!cloud) return { state:local, stats, changed:false };
 const deleted = {
  students: unique([...local.deleted.students, ...cloud.deleted.students]),
  requests: unique([...local.deleted.requests, ...cloud.deleted.requests]),
  documents: unique([...local.deleted.documents, ...cloud.deleted.documents]),
 };
 const gone = new Set(deleted.students);
 const foundStudents:AppState['conflicts']['students'] = [];
 const foundRequests:AppState['conflicts']['requests'] = [];
 const students = local.students.filter((s)=>!gone.has(s.id)).map((s)=>{
  const other = cloud.students.find((x)=>x.id === s.id);
  if(!other) return s;
  const merged = mergeStudent(s, other, stats);
  if(merged.fields.length){ foundStudents.push({ at:now(), id:merged.student.id, winner:merged.winner, loser:merged.loser, fields:merged.fields }); stats.conflicts++; }
  return merged.student;
 });
 for(const student of cloud.students){
  if(gone.has(student.id) || students.some((x)=>x.id === student.id)) continue;
  students.push(student); stats.addedStudents++; stats.restoredStudents++;
 }
 const requests = local.requests.filter((r)=>!deleted.requests.includes(r.id)).map((r)=>{
  const other = cloud.requests.find((x)=>x.id === r.id);
  if(!other) return r;
  const merged = mergeRequest(r, other);
  if(merged.fields.length){ foundRequests.push({ at:now(), id:merged.request.id, winner:merged.winner, loser:merged.loser, fields:merged.fields }); stats.conflicts++; }
  return merged.request;
 });
 for(const request of cloud.requests){
  if(deleted.requests.includes(request.id) || requests.some((x)=>x.id === request.id)) continue;
  requests.push(request); stats.addedRequests++;
 }
 const documents = local.documents.filter((d)=>!deleted.documents.includes(d.id));
 for(const document of cloud.documents){
  if(deleted.documents.includes(document.id) || documents.some((x)=>x.id === document.id)) continue;
  documents.push(document as StudentDocument); stats.addedDocuments++;
 }
 // Los ajustes los manda la copia más reciente, sin borrar lo ya escrito.
 const newer = stamp(cloud.updatedAt) > stamp(local.updatedAt) ? cloud : local;
 const older = newer === local ? cloud : local;
 const settings = { ...newer.settings,
  center:newer.settings.center || older.settings.center,
  site:newer.settings.site || older.settings.site,
  responsible:newer.settings.responsible || older.settings.responsible,
  subjects:newer.settings.subjects.length === 22 ? newer.settings.subjects : older.settings.subjects,
 };
 const state = pruneState({ ...newer, students, requests, documents, deleted, settings,
  trash: mergeTrash(local.trash, cloud.trash),
  conflicts: mergeConflicts(local.conflicts, cloud.conflicts, { students:foundStudents, requests:foundRequests }),
  updatedAt: [stamp(local.updatedAt), stamp(cloud.updatedAt)].sort().pop() || local.updatedAt,
 });
 const changed = JSON.stringify(state) !== JSON.stringify(local);
 return { state, stats, changed };
}
// Registra lo que se borró en esta computadora: lápidas para que no vuelva por
// la fusión, copia completa en la papelera para poder recuperarlo, y las filas
// quitadas de cada solicitud (para que la fusión no las resucite).
export function recordDeletions(prev:AppState, next:AppState, at=now()):AppState{
 const goneStudents = prev.students.filter((s)=>!next.students.some((n)=>n.id === s.id));
 const goneRequests = prev.requests.filter((r)=>!next.requests.some((n)=>n.id === r.id));
 const goneDocuments = prev.documents.filter((d)=>!next.documents.some((n)=>n.id === d.id));
 const requests = next.requests.map((request)=>{
  const before = prev.requests.find((r)=>r.id === request.id);
  if(!before) return request;
  const quitados = before.entries.filter((e)=>!request.entries.some((n)=>n.studentId === e.studentId)).map((e)=>e.studentId);
  const removed = unique([...(request.removed || []), ...quitados]).filter((id)=>!request.entries.some((e)=>e.studentId === id));
  return { ...request, removed };
 });
 const trash = mergeTrash({
  students:[...next.trash.students, ...goneStudents.map((s)=>({ at, data:s }))],
  requests:[...next.trash.requests, ...goneRequests.map((r)=>({ at, data:r }))],
  documents:[...next.trash.documents, ...goneDocuments.map((d)=>({ at, data:{ id:d.id, studentId:d.studentId, name:d.name, kind:d.kind, mime:d.mime, createdAt:d.createdAt, path:`documentos/${d.studentId}/${d.id}` } }))],
 }, { students:[], requests:[], documents:[] });
 return {
  ...next,
  requests,
  deleted:{
   students: unique([...next.deleted.students, ...goneStudents.map((s)=>s.id)]),
   requests: unique([...next.deleted.requests, ...goneRequests.map((r)=>r.id)]),
   documents: unique([...next.deleted.documents, ...goneDocuments.map((d)=>d.id)]),
  },
  trash,
 };
}
/** Saca un registro de la papelera y lo devuelve al expediente. */
export function restoreRecord(state:AppState, kind:TrashKind, id:string, documents:StudentDocument[] = []):AppState{
 if(kind === 'student'){
  const entry = state.trash.students.find((item)=>item.data.id === id);
  if(!entry) throw Error('Ese alumno ya no está en la papelera.');
  const restored:Student = { ...entry.data, updatedAt:now() };
  const docs = documents.filter((d)=>d.studentId === id);
  const docIds = new Set(docs.map((d)=>d.id));
  return { ...state,
   students:[...state.students.filter((s)=>s.id !== id), restored],
   documents:[...state.documents.filter((d)=>!docIds.has(d.id)), ...docs],
   deleted:{ ...state.deleted, students:state.deleted.students.filter((x)=>x !== id), documents:state.deleted.documents.filter((x)=>!docIds.has(x)) },
   trash:{ ...state.trash,
    students:state.trash.students.filter((item)=>item.data.id !== id),
    documents:state.trash.documents.filter((item)=>!docIds.has(item.data.id)) },
  };
 }
 const entry = state.trash.requests.find((item)=>item.data.id === id);
 if(!entry) throw Error('Esa solicitud ya no está en la papelera.');
 return { ...state,
  requests:[...state.requests.filter((r)=>r.id !== id), { ...entry.data, updatedAt:now() }],
  deleted:{ ...state.deleted, requests:state.deleted.requests.filter((x)=>x !== id) },
  trash:{ ...state.trash, requests:state.trash.requests.filter((item)=>item.data.id !== id) },
 };
}
/** Aplica una de las dos versiones de un conflicto y retira el aviso. */
export function resolveConflict(state:AppState, kind:'student'|'request', id:string, side:'winner'|'loser'):AppState{
 if(kind === 'student'){
  const entry = state.conflicts.students.find((item)=>item.id === id);
  if(!entry) throw Error('Ese conflicto ya no existe.');
  const student = { ...(side === 'winner' ? entry.winner : entry.loser), updatedAt:now() };
  return { ...state,
   students:state.students.some((s)=>s.id === id) ? state.students.map((s)=>s.id === id ? student : s) : [...state.students, student],
   conflicts:{ ...state.conflicts, students:state.conflicts.students.filter((item)=>item.id !== id) },
  };
 }
 const entry = state.conflicts.requests.find((item)=>item.id === id);
 if(!entry) throw Error('Ese conflicto ya no existe.');
 const request = { ...(side === 'winner' ? entry.winner : entry.loser), updatedAt:now() };
 return { ...state,
  requests:state.requests.some((r)=>r.id === id) ? state.requests.map((r)=>r.id === id ? request : r) : [...state.requests, request],
  conflicts:{ ...state.conflicts, requests:state.conflicts.requests.filter((item)=>item.id !== id) },
 };
}
/** Posibles duplicados: misma CURP, misma matrícula o el mismo nombre exacto. */
export function findDuplicates(students:Student[], limit=50):DuplicatePair[]{
 const pairs:DuplicatePair[] = [];
 const seen = new Set<string>();
 const add = (reason:DuplicatePair['reason'], a:Student, b:Student) => {
  if(a.id === b.id) return;
  const key = `${reason}|${[a.id,b.id].sort().join('|')}`;
  if(seen.has(key)) return;
  seen.add(key); pairs.push({ reason, a, b });
 };
 const groups = (key:(s:Student)=>string) => {
  const map = new Map<string,Student[]>();
  for(const student of students){
   const value = key(student).trim().toLowerCase();
   if(!value) continue;
   const list = map.get(value);
   if(list) list.push(student); else map.set(value,[student]);
  }
  return [...map.values()].filter((list)=>list.length > 1);
 };
 for(const list of groups((s)=>s.curp)) for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++) add('CURP',list[i],list[j]);
 for(const list of groups((s)=>s.enrollment)) for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++) add('Matrícula',list[i],list[j]);
 for(const list of groups((s)=>`${s.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' '))) for(let i=0;i<list.length;i++) for(let j=i+1;j<list.length;j++) add('Nombre',list[i],list[j]);
 return pairs.slice(0,limit);
}
