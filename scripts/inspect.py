import zipfile, pathlib, xml.etree.ElementTree as E, json
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
out=[]
for f in pathlib.Path('.').glob('*.xlsx'):
 z=zipfile.ZipFile(f)
 ss=[''.join(t.text or '' for t in x.iter('{'+ns['m']+'}t')) for x in E.fromstring(z.read('xl/sharedStrings.xml'))]
 root=E.fromstring(z.read('xl/worksheets/sheet1.xml'))
 cells={c.attrib['r']:ss[int(c.find('m:v',ns).text)] if c.attrib.get('t')=='s' else c.find('m:v',ns).text for c in root.findall('.//m:sheetData/m:row/m:c',ns) if c.find('m:v',ns) is not None}
 out.append({'file':f.name,'cells':cells,'xml':z.read('xl/worksheets/sheet1.xml').decode(),'drawing':z.read('xl/drawings/drawing1.xml').decode()})
 print(f.name, {k:v for k,v in cells.items() if int(''.join(filter(str.isdigit,k))) not in range(12,30)}, 'rows', sum('E'+str(r) in cells for r in range(12,30)))
pathlib.Path('local-data').mkdir(exist_ok=True)
pathlib.Path('local-data/inspection.json').write_text(json.dumps(out,ensure_ascii=False),encoding='utf-8')
z=zipfile.ZipFile(next(pathlib.Path('.').glob('*.xlsx')))
pathlib.Path('public/brand').mkdir(parents=True,exist_ok=True)
for n in z.namelist():
 if n.startswith('xl/media/'): pathlib.Path('public/brand/'+n.split('/')[-1]).write_bytes(z.read(n))
