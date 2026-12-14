export const funds=['GLD','IAU','GLDM','SGOL','AAAU','BAR','FGDL']
export function parse(page,name){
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
 return new Map(data.filter(p=>Number.isFinite(p.y)).slice(-1100).map(p=>[new Date(p.x).toISOString().slice(0,10),p.y]))
 })
 if(series.some(m=>m.size<2))throw Error('Incomplete chart')
 for(let i=1;i<holdings.length;i++){
 const p=holdings[i-1],q=holdings[i],day=new Date(q.x).toISOString().slice(0,10)
 if(!Number.isFinite(q.y)||(Number.isFinite(p.y)&&Math.abs(q.y-p.y-series[0].get(day))>2)){
 series[0].delete(day);series[1].delete(day)
 }
 }
 return Object.fromEntries([...series[0]].map(([d,v])=>[d,[v,series[1].get(d)??null]]))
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
 changes.forEach((obj,i)=>{for(let [d,v] of Object.entries(obj||{})){
 if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>new Date(Date.now()+86400000).toISOString().slice(0,10)||!v.every(Number.isFinite))continue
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
