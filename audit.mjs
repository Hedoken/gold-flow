import {workbook,dailyOunces,issuerDate} from './workbook.mjs'
// Compare internally. Publish status and dates only, never issuer datasets.
function quantity(x){
 if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(x))throw Error('Invalid quantity')
 const v=Number(x.replaceAll(',',''))
 if(!(v>0&&v<1e9))throw Error('Invalid ounces')
 return v
}
export function issuerPoint(f,body){
 if(f==='IAU'){
  const text=body.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
  if(!text.includes('CUSIP 464285204'))throw Error('Wrong trust')
  const points=[...text.matchAll(/Ounces in Trust ([\d,.]+) as of ([A-Z][a-z]+ \d{1,2}, \d{4})/g)]
  if(!points.length||points.some(m=>m[0]!==points[0][0]))throw Error('Ambiguous holdings')
  return [issuerDate(points[0][2]),quantity(points[0][1])]
 }
 const {total_ounces:o,total_tonnes:t,metal_entitlement:e,shares_outstanding:s}=JSON.parse(body).data
 const oz=quantity(o.value),share=quantity(e.value)
 if(!['GLD','GLDM'].includes(f)||!(f==='GLD'?share>.05&&share<.11:share>.01&&share<.03)||
  [t,e,s].some(x=>x.date!==o.date)||Math.abs(oz/32150.7465686-quantity(t.value))>0.02||
  Math.abs(oz/quantity(s.value)-share)>share*0.003)throw Error('Inconsistent units or fund')
 return [issuerDate(o.date),oz]
}
export async function reconcile(f,levels,changes){
 try{
  const url=f==='IAU'?'https://www.ishares.com/us/products/239561/ishares-gold-trust-fund':
   'https://api.spdrgoldshares.com/api/v1/data?product='+f.toLowerCase()+'&exchange=NYSE&lang=en'
  const response=await fetch(url,{signal:AbortSignal.timeout(16000)})
  if(!response.ok)throw Error()
  const [date,oz]=issuerPoint(f,await response.text())
  const days=Object.keys(levels).sort(),vendor=days.at(-1)
  const result={date,vendor,status:'different dates'}
  if(!vendor||Date.now()-Date.parse(date)>5*86400000)return {...result,status:'stale or missing'}
  if(date!==vendor)return result
  result.status=Math.abs(levels[date]-oz)<=2?'balance agrees':'balance differs'
  if(f!=='IAU')try{
   const archive=await fetch(url.replace('/data?', '/historical-archive?'),{signal:AbortSignal.timeout(14000)})
   if(!archive.ok)throw Error()
   const {fund,values}=await workbook(await archive.arrayBuffer())
   const i=values.length-1,change=dailyOunces(values,i)
   if(fund!==f||values[i][0]!==date||values[i][1]!==Math.round(oz*100))throw Error()
   if(change!=null&&values[i-1][0]===days.at(-2)&&Number.isFinite(changes?.[date]?.[0])){
    result.change=Math.abs(changes[date][0]-change)<=2?'change agrees':'change differs'
   }
  }catch{result.change='change unavailable'}
  return result
 }catch{return {status:'check unavailable'}}
}
