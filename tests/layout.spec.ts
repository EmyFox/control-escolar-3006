import {test,expect,type Page} from '@playwright/test';
import {emptyState,newStudent,newRequest,uid} from '../src/domain';
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('cepa-sin-login','1'));});

async function checkLayout(page:Page,name:string){
 await page.waitForTimeout(400);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' page overflow').toBe(true);
 const clipped=await page.locator('.page-heading,.metrics,.tabs,.profile-facts,.modal,.sidebar').evaluateAll(nodes=>nodes.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className));
 expect(clipped,name+' clipped containers').toEqual([]);
 await page.screenshot({path:`local-data/qa/hd-${name}.png`,fullPage:true,animations:'disabled'});
}

for(const viewport of [{width:1366,height:768},{width:1280,height:720},{width:1024,height:640}]){
 test(`visual flows ${viewport.width}x${viewport.height}`,async({page})=>{
  await page.setViewportSize(viewport);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const state=emptyState();
  state.students=Array.from({length:20},(_,i)=>({...newStudent(i===0?'MARÍA FERNANDA DE LOS ÁNGELES HERNÁNDEZ MARTÍNEZ':`ALUMNO DE PRUEBA ${i+1}`),enrollment:`263006${String(i).padStart(6,'0')}`,site:'SEDE TÉCNICA 76 TUXPAN',phone:'7831234567',email:'alumno.prueba@example.com'}));
  const request=newRequest(state);request.site='SEDE TÉCNICA 76 TUXPAN';request.entries=state.students.map(s=>({id:uid(),studentId:s.id,name:s.name,enrollment:s.enrollment,firstRequest:false,subjects:[1,2,3,4],deposit:'000123456789',payment:404,results:{}}));state.requests=[request];
  await page.goto('/');
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await page.locator('input[type=file][accept=".json"]').setInputFiles({name:'layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});
  await page.getByRole('button',{name:'Reemplazar y restaurar'}).click();
  await page.getByRole('heading',{name:'Todo listo para la siguiente etapa.'}).waitFor();
  const prefix=String(viewport.width);
  await checkLayout(page,prefix+'-dashboard');
  await page.getByRole('button',{name:'Alumnos y expedientes',exact:true}).click();
  await checkLayout(page,prefix+'-students');
  await page.getByLabel('Buscar alumnos').fill('NO EXISTE');
  await expect(page.getByText('No hay coincidencias')).toBeVisible();
  await page.getByLabel('Buscar alumnos').fill('');
  await page.getByRole('button',{name:'Expediente',exact:true}).first().click();
  await checkLayout(page,prefix+'-dossier');
  for(const tab of ['Historial de exámenes','Mapa de avance','Notas']){
   const button=page.getByRole('tab',{name:new RegExp(tab)});
   if(await button.count()){await button.click();await checkLayout(page,prefix+'-'+tab.split(' ')[0]);}
  }
  await page.getByRole('button',{name:'Editar datos',exact:true}).click();
  await checkLayout(page,prefix+'-modal');
  await page.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.getByRole('tab',{name:/Documentos/}).click();
  await page.locator('input[type=file][accept=".pdf,.png,.jpg,.jpeg"]').setInputFiles('public/brand/image1.jpeg');
  await expect(page.getByText('image1.jpeg',{exact:true})).toBeVisible();
  await checkLayout(page,prefix+'-documents');
  await page.getByRole('navigation').getByRole('button',{name:'Solicitudes',exact:true}).click();
  await checkLayout(page,prefix+'-requests');
  await page.getByRole('button',{name:'Abrir',exact:true}).click();
  await checkLayout(page,prefix+'-editor');
  await page.getByRole('checkbox',{name:'Mostrar columna de importe'}).check();
  await page.getByRole('tab',{name:'Hoja 2',exact:true}).click();
  await expect(page.getByLabel('Importe fila 19')).toBeVisible();
  await page.getByRole('tab',{name:'Hoja 1',exact:true}).click();
  await page.getByLabel('Agregar fila: buscar alumno').fill('ALUMNO');
  await expect(page.locator('.suggestions')).toBeVisible();
  const search=await page.locator('.wb-search .searchbox').boundingBox();const suggestions=await page.locator('.suggestions').boundingBox();
  expect(suggestions!.y).toBeGreaterThanOrEqual(search!.y+search!.height);
  await checkLayout(page,prefix+'-suggestions');
  await page.getByLabel('Agregar fila: buscar alumno').press('Escape');
  await page.getByRole('button',{name:'Seleccionar etapa',exact:true}).click();
  await checkLayout(page,prefix+'-stage');
  await page.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Configuración',exact:true}).click();
  await checkLayout(page,prefix+'-settings');
  await page.getByRole('button',{name:'Alumnos y expedientes',exact:true}).click();
  await page.getByRole('button',{name:'Identificar por foto',exact:true}).click();
  await checkLayout(page,prefix+'-identify');
  await page.getByLabel('Cerrar',{exact:true}).click();
  await page.route('http://localhost:8090/**',route=>route.fulfill({contentType:'text/html',body:'<html lang="es"><body style="background:#142c27;color:white">Vista de prueba del servidor de cámaras</body></html>'}));
  await page.getByRole('button',{name:'Cámaras de seguridad',exact:true}).click();
  await checkLayout(page,prefix+'-cameras');
  expect(errors).toEqual([]);
 });
}
