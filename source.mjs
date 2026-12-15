export const funds=['GLD','IAU','GLDM','SGOL','AAAU','BAR','FGDL']
export function parse(page,name,levels={}){
 const slug=name.includes('-')?name:'us-'+name.toLowerCase()
 let holdings
 const series=['','-usd'].map(s=>{
 let marker='id="'+slug+'-gold-daily-changes'+s+'"'
 let start=page.indexOf(marker)
 if(start<0)throw Error('Missing chart')
 const end=page.indexOf('>',start)
 start=page.indexOf('data-dataset="',start)
 if(start<0||start>=end)throw Error('Missing dataset')
 start+='data-dataset="'.length
 let datasets=JSON.parse(page.slice(start,page.indexOf('"',start)).replace(/&#34;|&quot;/g,'"'))
 if(!s)holdings=datasets.find(v=>v.label==='ETF Gold Holdings').data.slice(-1101)
 let data=datasets.find(v=>v.label==='Daily Change').data
 for(const points of [data,...(s?[]:[holdings])]){
  if(points.some((p,i)=>!Number.isSafeInteger(p.x)||p.x%86400000!==0||i&&p.x<=points[i-1].x))throw Error('Ambiguous reporting date')
 }
 return new Map(data.filter(p=>Number.isFinite(p.y)).slice(-1100).map(p=>[new Date(p.x).toISOString().slice(0,10),p.y]))
 })
 if(series.some(m=>m.size<2))throw Error('Incomplete chart')
 const result={}
 for(let i=0;i<holdings.length;i++){
 const p=holdings[i-1],q=holdings[i],day=new Date(q.x).toISOString().slice(0,10)
 if(Number.isFinite(q.y)&&q.y>=0)levels[day]=q.y
 if(!i||!Number.isFinite(p.y)||p.y<0||levels[day]==null||q.x-p.x>7*86400000)continue
 const v=series[0].get(day),usd=series[1].get(day)
 if(!Number.isFinite(v)||Math.abs(q.y-p.y-v)>2||!Number.isFinite(usd))continue
 result[day]=[v,usd]
 }
 return result
}
export function combine(a){
 let dates=[...new Set(a.flatMap(x=>Object.keys(x)))].sort().reverse().slice(0,1100)
 return dates.map(d=>[d,...a.map(x=>x[d]||[null,null])])
}
export function worldwide(csv){
 if(csv.trim().split(/\r?\n/,1)[0]!=='date,price,units')throw Error('Unexpected holdings columns')
 let a=csv.trim().split(/\r?\n/).slice(1).map(r=>r.split(',')).slice(-1101)
 if(a.length<366||a.some(([d,p,u],i)=>!/^\d{4}-\d\d-\d\d$/.test(d)||!(Number.isFinite(+p)&&Number.isFinite(+u)&&p>0&&u>0)||i&&d<=a[i-1][0]))throw Error('Invalid holdings')
 return Object.fromEntries(a.slice(1).map(([d,p,u],i)=>[d,[u-a[i][2],+p,+u]]))
}
export function merge(old,changes){
 let map=new Map(old.map(row=>[row[0],row.slice()]))
 changes.forEach((obj,i)=>{
 if(obj&&Object.keys(obj).length>=365){
  const days=Object.keys(obj).sort()
  for(const [d,r] of map)if(d>=days[0]&&d<=days.at(-1)&&!Object.hasOwn(obj,d))r[i+1]=i===7?[null,null,null]:[null,null]
 }
 for(let [d,v] of Object.entries(obj||{})){
 if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>new Date(Date.now()).toISOString().slice(0,10)||!Array.isArray(v)||v.length!==(i===7?3:2)||!v.every(Number.isFinite))continue
 if(!map.has(d))map.set(d,[d,...funds.map(()=>[null,null]),[null,null,null]])
 map.get(d)[i+1]=v
 }})
 return [...map.values()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,1100)
}
export function exchange(xml){
 const a=[...xml.matchAll(/<Cube\s+time=["']([\d-]{10})["']\s*>([\s\S]*?)<\/Cube>/g)].map(m=>{
 const q=Object.fromEntries([...m[2].matchAll(/currency=["']([A-Z]{3})["']\s+rate=["']([\d.]+)["']/g)].map(x=>[x[1],Number(x[2])]))
 return [m[1],q.USD,q.USD/q.GBP,q.USD/q.AUD,q.JPY/q.USD,q.CHF/q.USD,q.CAD/q.USD,q.INR/q.USD]
 }).filter(r=>r.slice(1).every(x=>Number.isFinite(x)&&x>0)).sort((a,b)=>b[0].localeCompare(a[0]))
 if(a.length<25)throw Error('Missing FX')
 return a
}
export function yields(csv){
 const [h,...rows]=csv.trim().split(/\r?\n/),keys=h.split(',')
 const a=rows.slice(-100).reverse().map(line=>{
 const r=line.split(',')
 return [r[0],...['10YBondYield','10YBreakEven'].map(k=>Number(r[keys.indexOf(k)]||NaN))]
 }).filter(r=>/^\d{4}-\d\d-\d\d$/.test(r[0])&&r.slice(1).every(Number.isFinite))
 if(a.length<25)throw Error('Missing yields')
 return a
}

// The summary lacks country codes. Match ticker AND name before using a regional slug.
export function rankGold(summary,monthly,catalog,rows,now=Date.now()){
 const stamps=[summary.updated,monthly.updated].map(Date.parse)
 if(stamps.some(x=>!Number.isFinite(x)||x>now+300000||now-x>5*86400000)||Math.abs(stamps[0]-stamps[1])>21600000)throw Error('Summary dates')
 const [day,...core]=rows[0]
 if(Math.floor(now/86400000)*86400000-Date.parse(day)>5*86400000||Math.min(...stamps)<Date.parse(day))throw Error('Report dates')
 const periods=Array.from({length:3},(_,i)=>{
  const d=new Date(day)
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-i)
  return d.toLocaleString('en-US',{month:'short',timeZone:'UTC'})+'-'+String(d.getUTCFullYear()).slice(-2)
 })
 const all=Object.entries(catalog).map(([id,name],i)=>{
  const match=summary.data.filter(x=>x.name===name&&x.ticker===id.slice(3).toUpperCase())
  const flow=monthly.data.filter(x=>x.slug===id&&x.name===name)
  if(match.length!==1||flow.length!==1)throw Error('Ambiguous listing')
  const {aum,unitsChange:delta}=match[0],months=periods.map(k=>flow[0][k])
  if(![aum,delta,...months].every(Number.isFinite)||aum<=0)throw Error('Incomplete ranking')
  if(i<7&&(!Number.isFinite(core[i][0])||Math.abs(core[i][0]-delta)>2))throw Error('Unaligned daily reports')
  return {id,aum,activity:months.reduce((s,v)=>s+Math.abs(v),0),delta}
 }).filter(x=>!['us-phys','ca-mnt'].includes(x.id))
 for(const r of all){
  const score=k=>all.filter(x=>Math.abs(x[k])<Math.abs(r[k])).length
  r.score=40*score('aum')+35*score('activity')+25*score('delta')
 }
 all.sort((a,b)=>b.score-a.score||b.aum-a.aum||a.id.localeCompare(b.id))
 return {day,periods,order:all.map(r=>r.id),top:all.slice(0,10).map(({id,aum,activity,delta})=>[id,aum,activity,delta])}
}
