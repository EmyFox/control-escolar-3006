import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();const dataDir=path.join(root,'local-data','native-smoke-'+Date.now());await fs.mkdir(dataDir,{recursive:true});
async function boot(){
 const child=spawn(path.join(root,'src-tauri/target/debug/cepa-control-escolar.exe'),[],{env:{...process.env,CEPA_TEST_DATA_DIR:dataDir,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=9238',WEBVIEW2_USER_DATA_FOLDER:path.join(dataDir,'webview')},windowsHide:true,stdio:'ignore'});
 let browser;try{for(let i=0;i<60;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:9238');break;}catch{await new Promise(r=>setTimeout(r,500));}}
 if(!browser)throw Error('WebView2 no expone CDP');
 const page=browser.contexts()[0].pages()[0];await page.waitForLoadState('domcontentloaded');await page.getByRole('button',{name:'Configuración',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.storage-path')?.textContent?.includes('cepa.sqlite'));
 const location=await page.locator('.storage-path').textContent();if(!location?.includes(dataDir))throw Error(`No se confirmó el directorio aislado de pruebas; no se modificarán datos. Ubicación: ${location}`);
 return {child,browser,page};}catch(e){if(browser)await browser.close();child.kill();throw e;}
}
let session;
try{
 session=await boot();const {page}=session;
 await page.getByRole('button',{name:'Alumnos y expedientes',exact:true}).click();await page.getByRole('button',{name:'Nuevo alumno',exact:true}).click();await page.getByLabel('Nombre completo').fill('PRUEBA NATIVA SQLITE');await page.getByLabel('Matrícula',{exact:true}).fill('TEST-NATIVE-01');await page.getByRole('button',{name:'Guardar alumno',exact:true}).click();await page.getByText('PRUEBA NATIVA SQLITE',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Expediente',exact:true}).click();await page.getByRole('button',{name:'Detectar escáner',exact:true}).click();await page.getByText('Windows no detecta un escáner WIA disponible.',{exact:false}).waitFor();await page.screenshot({path:'local-data/qa/native-desktop.png',fullPage:true});
 await session.browser.close();session.child.kill();await new Promise(r=>setTimeout(r,1500));
 session=await boot();await session.page.getByRole('button',{name:'Alumnos y expedientes',exact:true}).click();await session.page.getByText('PRUEBA NATIVA SQLITE',{exact:true}).waitFor();
 console.log(JSON.stringify({nativeBoot:true,sqlitePersistedAfterRestart:true,scannerWia:'No devices available',isolatedDatabase:path.join(dataDir,'cepa.sqlite')}));
}finally{if(session){await session.browser.close().catch(()=>{});session.child.kill();}}
