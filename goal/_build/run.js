// Refresh pipeline for the Supervisor Goal Board snapshot.
// node run.js <xlsxDir> <dbDir> <password>
//   xlsxDir: staff.xlsx, sales.xlsx, audit.xlsx, demand.xlsx (Google Sheets exported as xlsx)
//   dbDir:   current artifact db docs (config/, monthly/, stock/, team/, sync/) as saved by ArtifactData out_dir
// Writes: <dbDir>/sync/{staff,sales,audit,demand}.json refreshed, _out/sync_*.json (to write back to the db),
//         ../index.html (encrypted page)
const fs=require('fs'),path=require('path');global.XLSX=require('xlsx');
const P=require('./proc.js');const [xd,dd,pw]=process.argv.slice(2);
if(!xd||!dd||!pw){console.error('usage: node run.js <xlsxDir> <dbDir> <password>');process.exit(1);}
const rd=f=>XLSX.read(fs.readFileSync(path.join(xd,f)));const now=Date.now();
const out={};const log=[];
const step=(name,file,fn)=>{if(!fs.existsSync(path.join(xd,file))){log.push(`${name}: ไม่มีไฟล์ ใช้ข้อมูลเดิม`);return;}try{out[name]=Object.assign({updatedAt:now},fn(rd(file)));log.push(`${name}: OK`);}catch(e){log.push(`${name}: ERROR ${e.message}`);}};
step('staff','staff.xlsx',wb=>P.parseStaff(wb));
step('sales','sales.xlsx',wb=>P.parseSales(wb));
// old evaluation sheet -> auditm/<month> documents; sync/audit keeps only an empty stub (one document passed the size limit)
let auditR=null;step('audit','audit.xlsx',wb=>{auditR=P.parseAudit(wb);return {audits:[],visits:[],logs:[],diag:{}};});
if(auditR){const by=P.splitAudit(auditR),ad=path.join(dd,'auditm');fs.mkdirSync(ad,{recursive:true});fs.mkdirSync(path.join(__dirname,'_out'),{recursive:true});
  const ids=new Set([...fs.readdirSync(ad).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)),...Object.keys(by)]);
  for(const id of ids){const j=JSON.stringify(Object.assign({updatedAt:now},by[id]||{audits:[],visits:[],logs:[],diag:{items:[]}}));fs.writeFileSync(path.join(ad,id+'.json'),j);fs.writeFileSync(path.join(__dirname,'_out','auditm_'+id+'.json'),j);}
  log.push(`audit months: ${Object.keys(by).length}, audits ${auditR.audits.length}, visits ${auditR.visits.length}`);}
step('demand','demand.xlsx',wb=>P.parseDemand(wb));
// Store Visit form -> storevisit/<month> documents (needs the staff list for employee codes)
if(fs.existsSync(path.join(xd,'storevisit.xlsx'))){try{
  const stf=out.staff||(j=>j.data||j)(JSON.parse(fs.readFileSync(path.join(dd,'sync','staff.json'),'utf8')));
  const r=P.parseStoreVisit(rd('storevisit.xlsx'),stf.people),by=P.splitByMonth(r),sd=path.join(dd,'storevisit');fs.mkdirSync(sd,{recursive:true});fs.mkdirSync(path.join(__dirname,'_out'),{recursive:true});
  const ids=new Set([...fs.readdirSync(sd).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)),...Object.keys(by)]);
  for(const id of ids){const j=JSON.stringify(Object.assign({updatedAt:now},by[id]||{audits:[],visits:[],diag:{items:[]}}));fs.writeFileSync(path.join(sd,id+'.json'),j);fs.writeFileSync(path.join(__dirname,'_out','storevisit_'+id+'.json'),j);}
  log.push(`storevisit: OK ${r.diag.total} entries, audits ${r.diag.audits}, visits ${r.diag.visits}`);}catch(e){log.push('storevisit: ERROR '+e.message);}}
else log.push('storevisit: ไม่มีไฟล์ ใช้ข้อมูลเดิม (WARNING not refreshed)');
fs.mkdirSync(path.join(dd,'sync'),{recursive:true});fs.mkdirSync(path.join(__dirname,'_out'),{recursive:true});
for(const [k,v] of Object.entries(out)){const j=JSON.parse(JSON.stringify(v));fs.writeFileSync(path.join(dd,'sync',k+'.json'),JSON.stringify(j));fs.writeFileSync(path.join(__dirname,'_out','sync_'+k+'.json'),JSON.stringify(j));}
// inline proc into the page, then encrypt
const page=fs.readFileSync(path.join(__dirname,'page.src.html'),'utf8').replace('/*PROC*/',()=>fs.readFileSync(path.join(__dirname,'proc.js'),'utf8'));
const tmp=path.join(__dirname,'_out','goal-setting.html');fs.writeFileSync(tmp,page);
process.env.PAGE=tmp;process.argv=[process.argv[0],'snapshot.js',dd,pw,path.join(__dirname,'..','index.html')];require('./snapshot.js');
const s=out.sales||JSON.parse(fs.readFileSync(path.join(dd,'sync','sales.json'),'utf8'));const m=s.months||(s.data&&s.data.months)||{};const last=Object.keys(m).sort().pop();
console.log(log.join('\n'));if(last)console.log('sales last date',m[last].lastDate,'BKK',m[last].BKK.sales,'UPC',m[last].UPC.sales);
// every source must be refreshed: a skipped sheet leaves the board silently stale (demand was stuck at 29 Sep this way)
const dmd=out.demand||(()=>{try{const j=JSON.parse(fs.readFileSync(path.join(dd,'sync','demand.json'),'utf8'));return j.data||j;}catch(e){return null;}})();
const dLast=dmd&&dmd.rows&&dmd.rows.length?dmd.rows.map(r=>r.d).sort().pop():null;console.log('demand last date',dLast,out.demand?'(refreshed)':'(NOT refreshed)');
const miss=['staff','sales','audit','demand'].filter(k=>!out[k]);if(miss.length)console.log('WARNING not refreshed:',miss.join(', '));
