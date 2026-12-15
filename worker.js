const pendingFunds=new Map()
async function extraFund(id,bucket){
 const file='funds/'+id+'.json'
 let old
 try{old=await (await bucket?.get(file))?.json()}catch{}
 if(!extraOK(old)||!Number.isFinite(old.time)||old.time>Date.now()+300000)old=null
 if(old&&!staleDay(old.latest)&&Date.now()-old.time<1800000)return old
 const fallback=old?.data||backups[id]||{}
 const latest=x=>Object.keys(x).sort().at(-1)
 try{
 const res=await fetch('https://bold.report/etfs/gold/'+id+'/',{signal:AbortSignal.timeout(22000)})
 if(!res.ok)throw Error()
 const fresh=parse(await res.text(),id)
 if(!extraOK({data:fresh,latest:latest(fresh)})||!latest(fresh)||latest(fresh)<latest(fallback))throw Error()
 const first=Object.keys(fresh).sort()[0]
 // Do not replace a long archive with a truncated response that silently drops rows.
 const overlap=Object.keys(fallback).filter(d=>d>=first)
 if(overlap.length>10&&overlap.filter(d=>Object.hasOwn(fresh,d)).length<overlap.length*.9)throw Error('Incomplete history')
 const data=Object.fromEntries(Object.entries({...Object.fromEntries(Object.entries(fallback).filter(([d])=>d<first)),...fresh}).sort((a,b)=>a[0].localeCompare(b[0])).slice(-1100))
 const value={data,time:Date.now(),latest:latest(data)}
 try{await bucket?.put(file,JSON.stringify(value))}catch{}
 return value
 }catch{return {data:fallback,time:old?.time||null,latest:latest(fallback),fallback:true}}
}
let memory,pending
const key='daily-v3.json'
async function read(bucket){
 if(!bucket)return memory
 try{return await (await bucket.get(key))?.json()||memory||await (await bucket.get('daily-v2.json'))?.json()}catch{return memory}
}
async function update(bucket){
 const stored=await read(bucket)
 const old=reportOK(stored)?stored:memory
 if(old?.markets&&old.audit&&leadersOK(old.leaders,Object.keys(catalog))&&Date.now()-old.time<(old.failed.length?1200000:1800000))return memory=old
 const failed=[],audit={},levels={}
 async function load(f){
 try{
 const res=await fetch('https://bold.report/'+(f==='Global'?'api/v1/gold/funds/units.csv':'etfs/gold/us-'+f.toLowerCase()+'/'),{signal:AbortSignal.timeout(23000)})
 if(!res.ok)throw Error()
 const page=await res.text()
 const data=f==='Global'?worldwide(page):parse(page,f,levels[f]={})
 const previous=old?.rows||seed,index=list.indexOf(f)+1
 const start=Object.keys(data).sort()[0],overlap=previous.filter(r=>r[0]>=start&&r[index][0]!=null)
 if(overlap.filter(r=>Object.hasOwn(data,r[0])).length<overlap.length*.9)throw Error('Incomplete history')
 if(!Object.keys(data).every(dayOK)||Object.keys(data).length<365||Object.keys(data).sort().at(-1)<(old?.rows||seed).find(r=>r[list.indexOf(f)+1][0]!=null)?.[0])throw Error()
 return data
 }catch{failed.push(f);return null}
 }
 async function market(id,url,parseSeries){
 const previous=old?.markets?.[id]||marketSeed[id]
 try{
 const res=await fetch(url,{signal:AbortSignal.timeout(26000)})
 if(!res.ok)throw Error()
 const a=parseSeries(await res.text())
 if(!marketsOK({...marketSeed,[id]:a})||a[0][0]<previous[0][0]||Date.now()-Date.parse(a[0][0])>6*86400000)throw Error()
 return a
 }catch{failed.push(id);return previous}
 }
 const ranking=Promise.all(['summary','flows/summary'].map(async id=>{
  const r=await fetch('https://bold.report/api/v1/gold/'+id+'.json',{signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error()
  return r.json()
 })).catch(()=>null)
 const extra=Promise.all([market('fx','https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml',exchange),market('rates','https://bold.report/api/v1/combined/all.csv',yields)])
 const values=[]
 const list=[...funds,'Global']
 for(let i=0;i<8;i+=4)values.push(...await Promise.all(list.slice(i,i+4).map(load)))
 await Promise.all(['GLD','GLDM','IAU'].map(async f=>{
  audit[f]=failed.includes(f)?{status:'BOLD unavailable'}:await reconcile(f,levels[f],values[list.indexOf(f)])
 }))
 const [fx,rates]=await extra
 const result={audit,markets:{fx,rates},rows:merge(old?.rows||seed,values),time:Date.now(),failed,stored:false}
 const feeds=await ranking
 try{
  if(!feeds||failed.some(f=>funds.includes(f)))throw Error()
  result.leaders=rankGold(...feeds,catalog,result.rows)
 }catch{
  if(leadersOK(old?.leaders,Object.keys(catalog)))result.leaders=old.leaders
  result.rankFallback=true
 }
 if(!reportOK(result))return memory={...(old||{markets:marketSeed,rows:seed}),time:Date.now(),failed:[...list,'fx','rates'],stored:false}
 if(bucket&&failed.length<10){
 try{await bucket.put(key,JSON.stringify({...result,stored:true}));result.stored=true}catch{}
 }
 return memory=result
}
export default {async fetch(req,env){
 const {pathname:path,hostname}=new URL(req.url)
 if(hostname==='gold-flow-desk-ak14.rifejackrabbit128.chatgpt.site'&&(path==='/'||path==='/index.html')){
  return Response.redirect('https://hedoken.github.io/gold-flow/',302)
 }
 if(path==='/backups.json')return Response.json(backups)
 if(path==='/source'||path.startsWith('/source/')||path==='/source.zip')return publicFiles(path)
 if(path.startsWith('/fund/')){
 const id=path.slice(6)
 if(!Object.hasOwn(catalog,id)||!Object.hasOwn(backups,id))return new Response('Unknown fund',{status:404})
 if(!pendingFunds.has(id))pendingFunds.set(id,extraFund(id,env?.BUCKET).finally(()=>pendingFunds.delete(id)))
 return Response.json(await pendingFunds.get(id),{headers:{'cache-control':'no-store','access-control-allow-origin':'https://hedoken.github.io'}})
 }
 if(path==='/reports.json'||path==='/archive-status'){
 const bucket=env?.BUCKET
 if(path==='/archive-status'){
 const record=await read(bucket)
 const a=reportOK(record)?record:null
 return Response.json({stored:!!a?.stored,latest:a?.rows[0][0],time:a?.time,failed:a?.failed,count:a?.rows.length},{headers:{'cache-control':'no-store','access-control-allow-origin':'https://hedoken.github.io'}})
 }
 if(!memory||Date.now()-memory.time>600000)await (pending??=update(bucket).finally(()=>pending=null))
 return Response.json(memory,{headers:{'cache-control':'no-store','access-control-allow-origin':'https://hedoken.github.io'}})
 }
 if(path!=='/'&&path!=='/index.html')return new Response('Not found',{status:404})
 return new Response(html,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'}})
}}
