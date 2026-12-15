// Shared checks for network responses, persistent storage and browser caches.
export function dayOK(d){
 if(typeof d!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d))return false
 const t=Date.parse(d)
 return Number.isFinite(t)&&t<=Date.now()&&new Date(t).toISOString().slice(0,10)===d
}
export function ordered(a,min){
 return Array.isArray(a)&&a.length>=min&&a.every((r,i)=>Array.isArray(r)&&dayOK(r[0])&&(!i||r[0]<a[i-1][0]))
}
export function numbers(v,n,nullable=false){
 return Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)||(nullable&&x===null))
}
export function rowsOK(a){
 return ordered(a,365)&&a.length<=1100&&a.every(r=>r.length===9&&r.slice(1,8).every(v=>numbers(v,2,true))&&numbers(r[8],3,true)&&(r[8][1]===null||r[8][1]>0))
}
export function marketsOK(m){
 return ordered(m?.fx,21)&&ordered(m?.rates,21)&&m.fx.every(r=>numbers(r.slice(1),7)&&r.slice(1).every(x=>x>0))&&m.rates.every(r=>numbers(r.slice(1),2))
}
export function extraOK(obj){
 if(!dayOK(obj?.latest)||!obj.data||typeof obj.data!=='object'||Array.isArray(obj.data))return false
 const days=Object.keys(obj.data)
 return days.length>=2&&days.length<=1100&&days.includes(obj.latest)&&days.every(d=>dayOK(d)&&d<=obj.latest&&numbers(obj.data[d],2,true))
}
export function reportOK(d){
 return rowsOK(d?.rows)&&marketsOK(d.markets)&&Number.isFinite(d.time)&&d.time>0&&d.time<=Date.now()+300000&&Array.isArray(d.failed)&&d.failed.every(s=>typeof s==='string')
}
export function leadersOK(v,ids){
 const eligible=ids.filter(id=>!['us-phys','ca-mnt'].includes(id))
 return dayOK(v?.day)&&Array.isArray(v.order)&&v.order.length===eligible.length&&new Set(v.order).size===eligible.length&&v.order.every(id=>eligible.includes(id))&&Array.isArray(v.top)&&v.top.length===10&&v.top.every((r,i)=>Array.isArray(r)&&r[0]===v.order[i]&&numbers(r.slice(1),3)&&r[1]>0&&r[2]>=0)&&Array.isArray(v.periods)&&v.periods.length===3&&v.periods.every(s=>/^[A-Z][a-z]{2}-\d{2}$/.test(s))
}

export function safeCheck(check,reportDay){
 const unavailable={status:'check unavailable'}
 if(!check||typeof check!=='object')return unavailable
 const {status,date,vendor,change}=check
 if(['stale or missing','different dates','BOLD unavailable','check unavailable'].includes(status)){
  return {status,date:dayOK(date)?date:null,vendor:dayOK(vendor)?vendor:null}
 }
 if(!['balance agrees','balance differs'].includes(status)||!dayOK(date)||date!==vendor||date!==reportDay)return unavailable
 return {status,date,vendor,change:['change unavailable','change agrees','change differs'].includes(change)?change:null}
}
