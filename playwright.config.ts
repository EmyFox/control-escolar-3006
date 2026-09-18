import {defineConfig} from '@playwright/test';
// La nube se apaga en las pruebas (cepa-cloud-enabled=0) para que cada prueba
// trabaje aislada: sin descargas de Firebase que ensucien los datos locales.
export default defineConfig({
 testDir:'./tests',
 timeout:60000,
 use:{
  baseURL:'http://127.0.0.1:1420',
  channel:'chrome',
  viewport:{width:1440,height:1000},
  headless:true,
  storageState:{cookies:[],origins:[{origin:'http://127.0.0.1:1420',localStorage:[{name:'cepa-cloud-enabled',value:'0'}]}]},
 },
 webServer:{command:'npm run dev',url:'http://127.0.0.1:1420',reuseExistingServer:true},
 workers:1,
});
