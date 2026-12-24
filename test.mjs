import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {dayOK,extraOK,marketsOK,reportOK,rowsOK} from './validation.mjs'
import {merge,parse,worldwide,exchange,yields} from './source.mjs'
const read=name=>JSON.parse(fs.readFileSync(name+'.json'))
const rows=read('snapshot'),markets=read('markets'),backups=read('backups'),catalog=read('catalog')
const req=path=>new Request('https://test.invalid'+path)

test('release files are complete and the inline script parses',()=>{
 const page=fs.readFileSync('docs/index.html','utf8')
 assert.doesNotMatch(page,/__(CHECKS|DATA|CATALOG|MARKETS)__/)
 new Function(page.split('<script>')[1].split('</script>')[0])
 assert.ok(rowsOK(rows)&&marketsOK(markets))
 assert.deepEqual(read('docs/backups'),backups)
 assert.deepEqual(Object.keys(catalog).slice(7).sort(),Object.keys(backups).sort())
 for(const [id,data] of Object.entries(backups))assert.ok(extraOK({data,latest:Object.keys(data).sort().at(-1)}),id)
})
test('bad dates, impossible rates, partial rows and corrupt history are rejected',()=>{
 const good={rows,markets,time:Date.now(),failed:[]}
 assert.ok(reportOK(good))
 assert.ok(!reportOK({...good,rows:rows.slice(0,2)}))
 assert.ok(!dayOK('2025-02-30')&&!dayOK('2099-01-01'))
 assert.ok(!marketsOK({...markets,fx:markets.fx.map(r=>[r[0],0,...r.slice(2)])}))
 assert.ok(!marketsOK({...markets,rates:markets.rates.slice(0,20)}))
 assert.ok(!rowsOK([rows[0],...rows]))
 assert.ok(!rowsOK([[rows[0][0]],...rows.slice(1)]))
 assert.ok(!extraOK({latest:rows[0][0],data:{}}))
})
test('invalid sources fail safely and missing funds stay missing',()=>{
 assert.throws(()=>parse('<html>Service unavailable</html>','GLD'))
 assert.throws(()=>worldwide('date,units,price'))
 assert.throws(()=>exchange(''))
 assert.throws(()=>yields('date,wrong'))
 const updated=merge(rows.slice(1),[{[rows[0][0]]:[0,0]}])
 assert.deepEqual(updated[0][1],[0,0])
 assert.deepEqual(updated[0][2],[null,null])
 assert.deepEqual(updated[1],rows[1])
})
test('all feeds offline, storage unavailable and unknown listing',async()=>{
 const original=global.fetch
 try{
  global.fetch=async()=>new Response('unavailable',{status:503})
  const {default:app}=await import('./dist/server/index.js?outage')
  const env={BUCKET:{async get(){throw Error('unavailable')},async put(){throw Error('unavailable')}}}
  const r=await app.fetch(req('/reports.json'),env)
  assert.equal(r.headers.get('access-control-allow-origin'),'https://hedoken.github.io')
  const d=await r.json()
  assert.ok(reportOK(d));assert.equal(d.failed.length,10);assert.equal(d.stored,false)
  assert.deepEqual(d.rows,rows)
  const f=await (await app.fetch(req('/fund/in-gbees'),env)).json()
  assert.ok(f.fallback&&extraOK(f))
  assert.equal((await app.fetch(req('/fund/not-a-fund'),env)).status,404)
  assert.equal((await app.fetch(req('/source/.env'),env)).status,404)
  assert.deepEqual((await app.fetch(req('/source.zip'),env).then(r=>r.bytes())).slice(0,2),new Uint8Array([80,75]))
 }finally{global.fetch=original}
})
test('a failing refresh preserves the server archive and rejects broken storage',async()=>{
 const original=global.fetch
 try{
  global.fetch=async()=>{throw Error('offline')}
  for(const value of [{rows:[[]],time:Date.now(),markets}, {rows,markets,failed:[],time:1,stored:true}]){
   const {default:app}=await import('./dist/server/index.js?stored='+value.time)
   let writes=0
   const env={BUCKET:{async get(){return {json:async()=>value}},async put(){writes++}}}
   const d=await (await app.fetch(req('/reports.json'),env)).json()
   assert.ok(reportOK(d));assert.equal(writes,0)
  }
 }finally{global.fetch=original}
})
test('GitHub Pages can recover an extra fund without the data service',async()=>{
 const page=fs.readFileSync('docs/index.html','utf8')
 const helper=page.slice(page.indexOf('let backupRequest'),page.indexOf('const apiOrigin'))
 const extra={}
 const fallback=new Function('extra','fetch','timeout','extraOK',helper+';return backupFund')(extra,async()=>Response.json(backups),()=>undefined,extraOK)
 await fallback('in-gbees')
 assert.ok(extraOK(extra['in-gbees']))
 assert.equal(extra['in-gbees'].fallback,true)
 assert.deepEqual(extra['in-gbees'].data,backups['in-gbees'])
})
test('holdings checks tolerate reordered attributes and flag inconsistent changes',()=>{
 const days=[1,2,3].map(day=>Date.UTC(2025,0,day))
 const points=a=>a.map((y,i)=>({x:days[i],y}))
 function chart(suffix,values){
 const data=[{label:'ETF Gold Holdings',data:points([30,35,43])},{label:'Daily Change',data:points(values)}]
 return '<chart-js id="us-gld-gold-daily-changes'+suffix+'" class="chart" data-dataset="'+JSON.stringify(data).replaceAll('"','&#34;')+'"></chart-js>'
 }
 const parsed=parse(chart('',[0,5,999])+chart('-usd',[0,15000,20000]),'GLD')
 assert.deepEqual(parsed['2025-01-02'],[5,15000])
 assert.equal(parsed['2025-01-03'],undefined)
})
test('only the original hosted dashboard redirects, leaving data and local previews available',async()=>{
 const {default:app}=await import('./dist/server/index.js?hostname')
 const host='https://gold-flow-desk-ak14.rifejackrabbit128.chatgpt.site'
 for(const path of ['/','/index.html']){
  const redirect=await app.fetch(new Request(host+path))
  assert.equal(redirect.status,302)
  assert.equal(redirect.headers.get('location'),'https://hedoken.github.io/gold-flow/')
 }
 assert.equal((await app.fetch(req('/'))).status,200)
 const info=await app.fetch(new Request(host+'/archive-status'))
 assert.equal(info.status,200)
 assert.equal(info.headers.get('access-control-allow-origin'),'https://hedoken.github.io')
 const page=fs.readFileSync('docs/index.html','utf8')
 assert.ok(page.includes("location.hostname==='hedoken.github.io'"))
 assert.ok(page.includes('https://github.com/Hedoken/gold-flow'))
})
import {issuerPoint,reconcile} from './audit.mjs'
import {dailyOunces,workbook} from './workbook.mjs'
test('issuer identity, report date, and units must agree',async()=>{
 const mock=JSON.stringify({data:{total_ounces:{value:'32,150.75',date:'January 2, 2025'},total_tonnes:{value:'1',date:'January 2, 2025'},metal_entitlement:{value:'0.091859',date:'January 2, 2025'},shares_outstanding:{value:'350,000',date:'January 2, 2025'}}})
 assert.deepEqual(issuerPoint('GLD',mock),['2025-01-02',32150.75])
 assert.throws(()=>issuerPoint('GLDM',mock))
 assert.throws(()=>issuerPoint('GLD',mock.replace('32,150.75','32.15')))
 assert.throws(()=>issuerPoint('GLD',mock.replace('January','February')))
 assert.throws(()=>issuerPoint('IAU','Ounces in Trust 5 as of Jan 2, 2025'))
 assert.throws(()=>issuerPoint('IAU','CUSIP 464285204 Ounces in Trust 5 as of Feb 30, 2025'))
 await assert.rejects(workbook(new ArrayBuffer(100)))
})
test('only contemporaneous same-day issuer balances get compared',async()=>{
 const original=global.fetch
 try{
 const d=new Date(),date=d.toISOString().slice(0,10)
 const label=d.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',year:'numeric',day:'numeric'})
 global.fetch=async()=>new Response('CUSIP 464285204 Ounces in Trust 12,345.00 as of '+label)
 assert.equal((await reconcile('IAU',{[date]:12347})).status,'balance agrees')
 assert.equal((await reconcile('IAU',{[date]:12348})).status,'balance differs')
 assert.equal((await reconcile('IAU',{'2020-01-01':12345})).status,'different dates')
 global.fetch=async()=>new Response('',{status:503})
 assert.equal((await reconcile('IAU',{})).status,'check unavailable')
 }finally{global.fetch=original}
})
test('no daily value across missing weekdays or blank balances',()=>{
 const a=[['2025-01-03',10000],['2025-01-06',9900],['2025-01-08',9900],['2025-01-09',null],['2025-01-10',9000]]
 assert.deepEqual(a.map((_,i)=>dailyOunces(a,i)),[null,-1,null,null,null])
})
test('withdrawn historical rows cannot survive a fresh overlapping series',()=>{
 const source=Object.fromEntries(rows.slice(0,400).map(r=>[r[0],[1,2]]))
 delete source[rows[5][0]]
 const merged=merge(rows,[source])
 assert.deepEqual(merged[5][1],[null,null])
 assert.deepEqual(merged[402],rows[402])
})
test('direct issuer table withholds a partial sum and avoids vendor substitution',async()=>{
 const page=fs.readFileSync('docs/index.html','utf8')
 const body=page.slice(page.indexOf('async function directReports'),page.indexOf('let audit=null'))
 const dom={directRows:{},directNotice:{},directTable:{querySelector:()=>({})}}
 const run=new Function('fetchIssuer','el','cls','let directPending=false,directTime=0;'+body+';return directReports')
 await run(async ticker=>ticker==='GLD'?new Map([['2025-01-02',[500,15]]]):new Map(),id=>dom[id],()=>'')()
 assert.match(dom.directRows.innerHTML,/15\.00/)
 assert.match(dom.directRows.innerHTML,/—<\/td><\/tr>$/)
 assert.match(dom.directNotice.textContent,/GLDM · withheld/)
 assert.match(page,/el\('refresh'\).onclick=refresh/)
})
import {rankGold} from './source.mjs'
import {leadersOK} from './validation.mjs'
test('global basket is unique and leaves optional products selectable',()=>{
 const saved=read('leaders'),ids=Object.keys(catalog)
 assert.ok(leadersOK(saved,ids))
 assert.ok(!saved.order.includes('us-phys')&&!saved.order.includes('ca-mnt'))
 assert.ok(saved.top.some(([k])=>!k.startsWith('us-')))
 assert.ok(!leadersOK({...saved,order:saved.order.map(()=>ids[0])},ids))
 assert.ok(!leadersOK({...saved,top:saved.top.slice(1)},ids))
})
test('absolute activity counts both directions, guards dates and rejects duplicate identities',()=>{
 const updated='2025-01-08T11:00:00Z',now=Date.parse(updated)
 const data=Object.entries(catalog).map(([id,name],i)=>({name,ticker:id.slice(3).toUpperCase(),aum:100,unitsChange:i===10?-100:1}))
 const monthly=Object.keys(catalog).map((slug,i)=>({slug,name:catalog[slug],'Jan-25':i===10?-10:0,'Dec-24':2,'Nov-24':-1}))
 const score=()=>rankGold({updated,data},{updated,data:monthly},catalog,[['2025-01-07',...Array(7).fill([1,2])]],now)
 assert.deepEqual(score().top[0],[Object.keys(catalog)[10],100,13,-100])
 data.push(data[0]);assert.throws(score);data.pop()
 data[0].unitsChange=400;assert.throws(score);data[0].unitsChange=1
 delete monthly[2]['Dec-24'];assert.throws(score)
})
import {safeCheck} from './validation.mjs'
import {staleDay} from './workbook.mjs'
test('future dates are rejected and freshness uses calendar days',()=>{
 const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10)
 assert.equal(dayOK(tomorrow),false)
 assert.deepEqual(merge([],[{[tomorrow]:[1,2]}]),[])
 assert.deepEqual(merge([],[{'2024-11-01':[1]}]),[])
 assert.equal(staleDay('2025-01-01',Date.parse('2025-01-06T23:59:59Z')),false)
 assert.equal(staleDay('2025-01-01',Date.parse('2025-01-07T00:00:00Z')),true)
})
test('issuer metadata cannot claim agreement for other dates or failed checks',()=>{
 const date='2025-01-01',entry={date,vendor:date,status:'balance agrees',change:'change agrees'}
 assert.deepEqual(safeCheck(entry,date),entry)
 for(const bad of [null,{}, {...entry,status:42},{...entry,vendor:'2025-01-02'}]){
  assert.deepEqual(safeCheck(bad,date),{status:'check unavailable'})
 }
 assert.equal(safeCheck(entry,'2025-01-02').status,'check unavailable')
 assert.equal(safeCheck({...entry,change:{}},date).change,null)
})
test('manual refresh checks recently loaded selections again',async()=>{
 const page=fs.readFileSync('docs/index.html','utf8')
 const body=page.slice(page.indexOf('let timerRender'),page.indexOf('function rangeSummary'))
 const id='in-gbees',data=backups[id],latest=Object.keys(data).sort().at(-1)
 let requests=0
 const fn=new Function('extra','fetch','extraOK','const chosen=["in-gbees"],loading=new Set(),defaults=[],apiOrigin="",timeout=()=>undefined,render=()=>{},set=()=>{};'+body+';return loadSelected')({[id]:{checked:Date.now(),latest,data}},async()=>{requests++;return Response.json({data,latest})},extraOK)
 await fn()
 assert.equal(requests,0)
 await fn(true)
 assert.equal(requests,1)
})
test('flow tables are peer tabs with the daily breakdown selected by default',()=>{
 const html=fs.readFileSync('docs/index.html','utf8').split('<script>')[0]
 const daily=html.slice(html.indexOf('<div id=daily>'),html.indexOf('<details id=guide>'))
 const tabs=[...daily.matchAll(/<button role=tab id=(\w+) aria-controls=(\w+) aria-selected=(true|false)[^>]*>([^<]+)</g)]
 assert.deepEqual(tabs.map(t=>t[4]),['Daily breakdown','Statistics','Rankings'])
 assert.deepEqual(tabs.map(t=>t[3]),['true','false','false'])
 for(const [,id,panel,selected] of tabs){
  assert.ok(daily.includes('<div id='+panel+' role=tabpanel aria-labelledby='+id+(selected==='true'?'':' hidden')+'>'))
 }
 for(const id of ['bodyrows','summaryRows','leaders'])assert.ok(daily.includes('<tbody id='+id+'>'))
 assert.ok(!daily.includes('<details'))
})
test('general notes belong to issuer checks and only contextual help follows the data',()=>{
 const html=fs.readFileSync('docs/index.html','utf8').split('<script>')[0]
 const issuer=html.slice(html.indexOf('<div id=issuer>'),html.indexOf('<div id=heat hidden>'))
 for(const id of ['dataStatus','check','asof','scope','notice','coverage']){
  assert.equal(html.split(' id='+id+'>').length+html.split(' id='+id+' ').length,3,id)
  assert.ok(issuer.includes(' id='+id),id)
 }
 for(const label of ['Data sources and calculations','How funds are ranked','ECB euro reference rates','<footer>'])assert.ok(issuer.includes(label))
 assert.match(html,/<details id=guide>[^]*How to read<\/summary>\s*<div id=tips><\/div><\/details><\/main>/)
})
test('temporary requests retry once while permanent errors do not loop',async()=>{
 const page=fs.readFileSync('docs/index.html','utf8')
 const body=page.slice(page.indexOf('async function readFeed'),page.indexOf('async function loadSelected'))
 let attempts=0
 const read=new Function('fetch','timeout','setTimeout',body+';return readFeed')
 const run=fn=>read(fn,()=>undefined,fn=>fn())('/test',100)
 assert.deepEqual(await run(async()=>++attempts===1?new Response('',{status:503}):Response.json({ok:true})),{ok:true})
 assert.equal(attempts,2)
 attempts=0
 await assert.rejects(run(async()=>{attempts++;throw Error('network')}))
 assert.equal(attempts,2)
 attempts=0
 await assert.rejects(run(async()=>{attempts++;return new Response('',{status:404})}))
 assert.equal(attempts,1)
})

const chartSource=fs.readFileSync('page.html','utf8')
const {chartWindow,chartScales,chartPath}=new Function(
 chartSource.slice(chartSource.indexOf('function chartWindow'),chartSource.indexOf('const plot=(()=>'))+
 'return {chartWindow,chartScales,chartPath}'
)()
test('chart covers every selected date and clamps zoom and pan to that range',()=>{
 for(const n of [10,30,90,365,1100]){
  assert.deepEqual(chartWindow(n,0,0),{size:n,start:0,end:n})
  assert.deepEqual(chartWindow(n,n+1,5),{size:n,start:0,end:n})
  assert.deepEqual(chartWindow(n,1,n),{size:3,start:0,end:3})
  assert.deepEqual(chartWindow(n,5,-10),{size:5,start:n-5,end:n})
 }
})
test('independent chart axes stay finite for flat, negative, and missing data',()=>{
 const blank=chartScales([{net:null,gold:null}])
 assert.ok(!blank.hasFlow&&!blank.hasPrice&&blank.limit>0&&blank.high>blank.low)
 const flat=chartScales([{net:0,gold:3500},{net:0,gold:3500}])
 assert.ok(flat.hasFlow&&flat.hasPrice&&flat.low<3500&&flat.high>3500&&flat.limit>0)
 const samples=[{net:-500000,gold:3456},{net:12345,gold:3567}]
 const {limit,high,low}=chartScales(samples)
 assert.ok(limit>=500000&&high>3567&&low<3456)
 assert.equal(chartScales(samples.map(p=>({...p,net:p.net*3500}))).high,high)
})
test('missing reports break plotted lines without conflating null and zero',()=>{
 const points=[{net:0,gold:12},{net:null,gold:13},{net:-2,gold:null},{net:9,gold:15}]
 const path=key=>chartPath(points,key,x=>x,y=>y)
 assert.equal(path('net'),'M0.00 0.00M2.00 -2.00L3.00 9.00')
 assert.equal(path('gold'),'M0.00 12.00L1.00 13.00M3.00 15.00')
})

test('single fund has one value column, including when data is missing',()=>{
 const helpers=chartSource.slice(chartSource.indexOf('function flowColumns'),chartSource.indexOf('function headers()'))
 const {flowColumns,flowValues}=new Function('sum',helpers+';return {flowColumns,flowValues}')(a=>a.every(Number.isFinite)?a.reduce((x,y)=>x+y,0):null)
 assert.deepEqual(flowColumns(['GLD'],false),['GLD'])
 assert.deepEqual(flowValues([0],false,125),[0])
 assert.deepEqual(flowValues([null],false,125),[null])
 assert.deepEqual(flowValues([-3],false,125),[-3])
 assert.deepEqual(flowColumns(['GLD','GLDM'],false),['GLD','GLDM','Net total'])
 assert.deepEqual(flowValues([-3,7],false,125),[-3,7,4])
 assert.deepEqual(flowValues([-3,null],false,125),[-3,null,null])
 assert.deepEqual(flowValues([-3],true,125),[-3,128,125])
 assert.deepEqual(flowValues([null],true,125),[null,null,125])
 assert.deepEqual(flowColumns(['GLD'],true,false),['Selected','Other funds','Global net'])
})
test('the heatmap uses multi-day windows and rankings keep daily figures on demand',()=>{
 assert.match(chartSource,/<th>Fund<\/th><th>7 days<\/th><th>30 days<\/th><th>90 days<\/th>/)
 assert.match(chartSource,/const intervals=\[7,30,90\]/)
 assert.match(chartSource,/const week=grid.map\(r=>r\[0\]\)/)
 assert.doesNotMatch(chartSource,/<th>Latest Δ · oz<\/th>/)
 assert.match(chartSource,/bindTicker\(button,catalog\[id\]\+' · Latest change '/)
})
