import {describe,it,expect} from 'vitest';
import {existsSync,readFileSync} from 'node:fs';
import {emptyState,newStudent,newRequest,stateSchema,type AppState,type Student} from './domain';
import {mergeStates,recordDeletions,restoreRecord,resolveConflict,findDuplicates} from './merge';
const at = (iso:string) => ({createdAt:iso,updatedAt:iso});
const state = (students:Student[]=[],requests:AppState['requests']=[],extra:Partial<AppState>={}):AppState =>
  stateSchema.parse({...emptyState(),students,requests,updatedAt:'2026-09-16T00:00:00.000Z',...extra});
const today = () => new Date().toISOString();
const cloudStudent:Student = {...newStudent('ANA LÓPEZ'),id:'a1',enrollment:'263006000502',curp:'GODE000101HDFXXX09',phone:'2221234567',email:'ana@correo.mx',...at('2026-09-16T00:00:00.000Z')};
describe('Fusión con el respaldo en la nube',()=>{
 it('una copia más reciente pero vacía no borra CURP, teléfono ni correo',()=>{
  const local=state([{...cloudStudent,curp:'',phone:'',email:'',...at('2026-10-21T00:00:00.000Z')}]);
  const cloud=state([cloudStudent]);
  const {state:merged,stats}=mergeStates(local,cloud);
  expect(merged.students[0].curp).toBe('GODE000101HDFXXX09');
  expect(merged.students[0].phone).toBe('2221234567');
  expect(merged.students[0].email).toBe('ana@correo.mx');
  expect(stats.recoveredFields).toBe(3);
  expect(merged.conflicts.students).toHaveLength(0);
 });
 it('los datos capturados en la computadora principal nunca se pierden al subir',()=>{
  const local=state([{...cloudStudent,...at('2026-10-21T00:00:00.000Z')}]);
  const cloud=state([{...cloudStudent,curp:'',phone:'',email:''}]);
  const {state:merged,stats}=mergeStates(local,cloud);
  expect(merged.students[0].curp).toBe('GODE000101HDFXXX09');
  expect(stats.addedStudents).toBe(0);
  expect(stats.recoveredFields).toBe(0);
 });
 it('un equipo sin datos recupera todo el alumnado de la nube',()=>{
  const cloud=state([cloudStudent,{...newStudent('OTRO ALUMNO'),id:'a2',...at('2026-09-16T00:00:00.000Z')}]);
  const {state:merged,stats}=mergeStates(state(),cloud);
  expect(merged.students).toHaveLength(2);
  expect(stats.addedStudents).toBe(2);
  expect(merged.students.map(s=>s.id)).toEqual(['a1','a2']);
 });
 it('no resucita lo que se borró a propósito',()=>{
  const local=state([],[],{deleted:{students:['a1'],requests:[],documents:[]}});
  const cloud=state([cloudStudent]);
  const {state:merged}=mergeStates(local,cloud);
  expect(merged.students).toHaveLength(0);
  expect(merged.deleted.students).toContain('a1');
 });
 it('conserva los resultados de examen capturados en cualquiera de las dos copias',()=>{
  const student={...newStudent('CON RESULTADO'),id:'e1',enrollment:'01',...at('2026-09-16T00:00:00.000Z')};
  const base=newRequest(state([student]));
  const conResultado={...base,updatedAt:'2026-09-16T00:00:00.000Z',entries:[{id:'r1',studentId:'e1',name:student.name,enrollment:'01',firstRequest:false,subjects:[1],deposit:'',payment:0,results:{'1':'Aprobado' as const}}]};
  const sinResultado={...conResultado,updatedAt:'2026-10-21T00:00:00.000Z',entries:[{...conResultado.entries[0],results:{}}]};
  const {state:merged}=mergeStates(state([student],[sinResultado]),state([student],[conResultado]));
  expect(merged.requests[0].entries[0].results['1']).toBe('Aprobado');
 });
 it('es idempotente: fusionar dos veces no cambia nada',()=>{
  const local=state([{...cloudStudent,curp:'',...at('2026-10-21T00:00:00.000Z')}]);
  const cloud=state([cloudStudent]);
  const once=mergeStates(local,cloud).state;
  const twice=mergeStates(once,cloud);
  expect(twice.changed).toBe(false);
  expect(twice.state).toEqual(once);
 });
 it('abre respaldos anteriores sin papelera, conflictos ni filas quitadas',()=>{
  const viejo={version:1,students:[],requests:[],documents:[],settings:emptyState().settings,updatedAt:''};
  const parsed=stateSchema.parse(viejo);
  expect(parsed.deleted).toEqual({students:[],requests:[],documents:[]});
  expect(parsed.trash).toEqual({students:[],requests:[],documents:[]});
  expect(parsed.conflicts).toEqual({students:[],requests:[]});
 });
 it('el respaldo real de la oficina se fusiona sin perder ningún alumno',()=>{
  const ruta='ENTREGA/CEPA-DATOS-RESPALDO.json';
  if(!existsSync(ruta)){console.warn('Sin el respaldo privado de la oficina: se omite la prueba con datos reales.');return;}
  const importado=stateSchema.parse(JSON.parse(readFileSync(ruta,'utf8')));
  const local=stateSchema.parse({...importado,updatedAt:'2026-10-21T00:00:00.000Z'});
  const nube=stateSchema.parse({...importado,students:importado.students.map(s=>({...s,curp:`GODE${s.id.slice(0,6).toUpperCase()}HDFXXX09`,phone:'2220000000',email:'correo@cepa.mx'})),updatedAt:'2026-09-16T00:00:00.000Z'});
  const {state:merged,stats}=mergeStates(local,nube);
  expect(merged.students).toHaveLength(importado.students.length);
  expect(stats.recoveredFields).toBe(importado.students.length*3);
  expect(merged.students.every(s=>s.curp&&s.phone&&s.email)).toBe(true);
  const inverso=mergeStates(nube,local);
  expect(inverso.state.students.every(s=>s.curp&&s.phone&&s.email)).toBe(true);
  expect(inverso.stats.recoveredFields).toBe(0);
  expect(inverso.state.conflicts.students).toHaveLength(0);
 });
});
describe('Cambios sin internet y conflictos',()=>{
 it('lo capturado sin conexión se suma a lo que la nube ya tenía',()=>{
  const sinRed={...newStudent('CAPTURADO SIN RED'),id:'off1',curp:'LOPA010101HDFXXX01',...at('2026-10-21T10:00:00.000Z')};
  const local=state([cloudStudent,sinRed]);
  const cloud=state([cloudStudent,{...newStudent('AGREGADO EN LA NUBE'),id:'nube1',...at('2026-10-21T12:00:00.000Z')}]);
  const {state:merged,stats}=mergeStates(local,cloud);
  expect(merged.students.map(s=>s.id).sort()).toEqual(['a1','nube1','off1']);
  expect(stats.addedStudents).toBe(1);
 });
 it('dos valores distintos del mismo dato quedan en conflictos y se pueden recuperar',()=>{
  const local=state([{...cloudStudent,phone:'2221111111',...at('2026-10-21T10:00:00.000Z')}]);
  const cloud=state([{...cloudStudent,phone:'2229999999',...at('2026-10-21T09:00:00.000Z')}]);
  const {state:merged,stats}=mergeStates(local,cloud);
  expect(merged.students[0].phone).toBe('2221111111');
  expect(stats.conflicts).toBe(1);
  const conflicto=merged.conflicts.students[0];
  expect(conflicto.fields).toContain('phone');
  expect(conflicto.loser.phone).toBe('2229999999');
  const recuperado=resolveConflict(merged,'student','a1','loser');
  expect(recuperado.students[0].phone).toBe('2229999999');
  expect(recuperado.conflicts.students).toHaveLength(0);
 });
 it('no repite el mismo conflicto en cada sincronización',()=>{
  const local=state([{...cloudStudent,phone:'2221111111',...at('2026-10-21T10:00:00.000Z')}]);
  const cloud=state([{...cloudStudent,phone:'2229999999',...at('2026-10-21T09:00:00.000Z')}]);
  const una=mergeStates(local,cloud).state;
  const dos=mergeStates(una,cloud).state;
  expect(dos.conflicts.students).toHaveLength(1);
 });
 it('al borrar, el registro completo queda en la papelera y se restaura',()=>{
  const conAlumno=state([cloudStudent]);
  const borrado=recordDeletions(conAlumno,state());
  expect(borrado.deleted.students).toContain('a1');
  expect(borrado.trash.students).toHaveLength(1);
  expect(borrado.trash.students[0].data.curp).toBe('GODE000101HDFXXX09');
  const restaurado=restoreRecord(borrado,'student','a1');
  expect(restaurado.students.map(s=>s.id)).toEqual(['a1']);
  expect(restaurado.deleted.students).not.toContain('a1');
  expect(restaurado.trash.students).toHaveLength(0);
 });
 it('un borrado no vuelve aunque la nube todavía lo tenga',()=>{
  const borrado=recordDeletions(state([cloudStudent]),state());
  const {state:merged}=mergeStates(borrado,state([cloudStudent]));
  expect(merged.students).toHaveLength(0);
 });
 it('la papelera caduca a los 30 días',()=>{
  const viejo=new Date(Date.now()-40*86400000).toISOString();
  const conBasura=state([],[],{trash:{students:[{at:viejo,data:cloudStudent}],requests:[],documents:[]}});
  const {state:merged}=mergeStates(conBasura,state());
  expect(merged.trash.students).toHaveLength(0);
 });
 it('las filas que otra computadora agregó a una solicitud se conservan',()=>{
  const alumnoA={...newStudent('ALUMNO A'),id:'s1',...at('2026-09-16T00:00:00.000Z')};
  const alumnoB={...newStudent('ALUMNO B'),id:'s2',...at('2026-09-16T00:00:00.000Z')};
  const base=newRequest(state([alumnoA,alumnoB]));
  const fila=(studentId:string,name:string)=>({id:`e-${studentId}`,studentId,name,enrollment:'',firstRequest:false,subjects:[1],deposit:'',payment:0,results:{}});
  const local={...base,updatedAt:'2026-10-21T10:00:00.000Z',entries:[fila('s1',alumnoA.name)]};
  const cloud={...base,updatedAt:'2026-10-21T09:00:00.000Z',entries:[fila('s1',alumnoA.name),fila('s2',alumnoB.name)]};
  const {state:merged}=mergeStates(state([alumnoA,alumnoB],[local]),state([alumnoA,alumnoB],[cloud]));
  expect(merged.requests[0].entries.map(e=>e.studentId).sort()).toEqual(['s1','s2']);
 });
 it('una fila quitada a propósito no revive al sincronizar',()=>{
  const alumnoA={...newStudent('ALUMNO A'),id:'s1',...at('2026-09-16T00:00:00.000Z')};
  const alumnoB={...newStudent('ALUMNO B'),id:'s2',...at('2026-09-16T00:00:00.000Z')};
  const base=newRequest(state([alumnoA,alumnoB]));
  const fila=(studentId:string,name:string)=>({id:`e-${studentId}`,studentId,name,enrollment:'',firstRequest:false,subjects:[1],deposit:'',payment:0,results:{}});
  const anterior=state([alumnoA,alumnoB],[{...base,updatedAt:'2026-10-20T09:00:00.000Z',entries:[fila('s1',alumnoA.name),fila('s2',alumnoB.name)]}]);
  const conFilaQuitada={...anterior.requests[0],entries:[fila('s1',alumnoA.name)],updatedAt:'2026-10-21T10:00:00.000Z'};
  const local=recordDeletions(anterior,state([alumnoA,alumnoB],[conFilaQuitada]));
  expect(local.requests[0].removed).toContain('s2');
  const {state:merged}=mergeStates(local,anterior);
  expect(merged.requests[0].entries.map(e=>e.studentId)).toEqual(['s1']);
 });
 it('avisa de posibles duplicados por CURP, matrícula o nombre',()=>{
  const uno={...newStudent('JUAN PÉREZ'),id:'d1',curp:'PEGJ000101HDFXXX01',enrollment:'001',...at(today())};
  const dos={...newStudent('JUAN PEREZ'),id:'d2',curp:'PEGJ000101HDFXXX01',enrollment:'002',...at(today())};
  const tres={...newStudent('JUAN PÉREZ'),id:'d3',curp:'',enrollment:'001',...at(today())};
  const pares=findDuplicates([uno,dos,tres]);
  expect(pares.some(p=>p.reason==='CURP')).toBe(true);
  expect(pares.some(p=>p.reason==='Matrícula')).toBe(true);
  expect(pares.some(p=>p.reason==='Nombre')).toBe(true);
 });
});
