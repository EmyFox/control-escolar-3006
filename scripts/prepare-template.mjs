import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import fs from 'node:fs/promises';
const source='ETAPA 2610-A CALZADA Y COBOS.xlsx';
const bytes=await fs.readFile(source);
const zip=await JSZip.loadAsync(bytes);
const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);
const sheet=workbook.worksheets[0];
for(let r=12;r<=29;r++)for(let c=2;c<=12;c++)sheet.getCell(r,c).value=null;
for(const cell of ['C8','E8','F8','G8','H8','I8','J8','K8','L8','D34','F34','K37','L37','K39','L39'])sheet.getCell(cell).value=null;
sheet.getCell('E6').value='CENTRO DE SERVICIOS 3006 TUXPAN';
sheet.getCell('E37').value=''; // El responsable se configura en la app (Configuración) y se imprime al exportar.
sheet.getCell('E39').value='DEL RESPONSABLE DE SOLICITUD';
// ExcelJS omits shapes and image cropping. Preserve original OOXML drawing separately.
const model=sheet.model;model.media=[];sheet.model=model;
workbook.creator='CEPA';workbook.lastModifiedBy='CEPA';
await fs.mkdir('public/template-assets',{recursive:true});
await workbook.xlsx.writeFile('public/solicitud-base.xlsx');
for(const [from,to] of [['xl/drawings/drawing1.xml','drawing.xml'],['xl/drawings/_rels/drawing1.xml.rels','drawing.xml.rels']])await fs.writeFile('public/template-assets/'+to,await zip.file(from).async('nodebuffer'));
console.log('Plantilla sin alumnos preparada; dos logos y encabezado original preservados.');
