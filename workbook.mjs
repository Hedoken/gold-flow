// Narrow reader for the unmodified US SPDR historical XLSX layout.
export async function workbook(buffer){
 if(buffer.byteLength>3000000)throw Error('Size')
 const view=new DataView(buffer),u=i=>view.getUint16(i,true),n=i=>view.getUint32(i,true)
 const end=buffer.byteLength-22,decode=b=>new TextDecoder().decode(b),parts={}
 if(n(end)!==0x06054b50||u(end+10)>60)throw Error('ZIP')
 let pos=n(end+16)
 for(let i=0;i<u(end+10);i++){
  if(n(pos)!==0x02014b50)throw Error('Directory')
  const path=decode(buffer.slice(pos+46,pos+46+u(pos+28)))
  if(['xl/workbook.xml','xl/sharedStrings.xml','xl/worksheets/sheet2.xml'].includes(path)){
   const at=n(pos+42),start=at+30+u(at+26)+u(at+28),size=n(pos+24)
   if(size>7000000||parts[path]||u(pos+10)!==8||n(at)!==0x04034b50)throw Error('Entry')
   const stream=new Response(buffer.slice(start,start+n(pos+20))).body.pipeThrough(new DecompressionStream('deflate-raw'))
   const bytes=new Uint8Array(size)
   let offset=0
   const reader=stream.getReader()
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    bytes.set(value,offset);offset+=value.length
   }
   if(offset!==size)throw Error('Truncated')
   parts[path]=decode(bytes)
  }
  pos+=46+u(pos+28)+u(pos+30)+u(pos+32)
 }
 const fund=/name="US (GLDM?) Historical Archive" sheetId="2"/.exec(parts['xl/workbook.xml'])?.[1]
 const strings=parts['xl/sharedStrings.xml'].split('<si>').slice(1).map(s=>s.match(/^<t>([^<]*)<\/t>/)?.[1])
 const rows=parts['xl/worksheets/sheet2.xml'].split('<row ').slice(1)
 if(!fund||strings[9]!=='Total Ounces of Gold in the Trust'||!strings[7]?.includes('of '+fund+' Mid')||!rows[0].includes('r="I1" s="18" t="s"><v>9</v>')||rows.length<3)throw Error('Schema')
 const values=[]
 for(const row of rows.slice(-Math.min(1102,rows.length-1))){
  const label=strings[row.match(/<c r="A\d+" t="s"><v>(\d+)<\/v>/)?.[1]]
  const [,day,month,year]=/^(\d{1,2})-([A-Z][a-z]{2})-(\d{4})$/.exec(label)||[]
  const date=issuerDate(month+' '+day+', '+year)
  if(date<=values.at(-1)?.[0])throw Error('Order')
  const oz=Number(row.match(/<c r="I\d+"(?: s="\d+")?><v>([\d.]+)<\/v>/)?.[1])
  const tonnes=Number(row.match(/<c r="J\d+"(?: s="\d+")?><v>([\d.]+)<\/v>/)?.[1])
  const valid=oz>0&&oz<1e9&&Math.abs(oz/32150.7465686-tonnes)<.05
  values.push([date,valid?Math.round(oz*100):null])
 }
 if(values.at(-1)[1]===null)throw Error('No current ounces')
 return {fund,values}
}
export function dailyOunces(values,i){
 const [date,x]=values[i], [prior,y]=values[i-1]||[]
 if(x==null||y==null||Date.parse(date)-Date.parse(prior)>4*86400000)return null
 // A weekday gap may be a holiday or missing data. Never assume.
 for(let t=Date.parse(prior)+86400000;t<Date.parse(date);t+=86400000)
  if(![0,6].includes(new Date(t).getUTCDay()))return null
 return (x-y)/100
}
export function issuerDate(s){
 const m=/^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(s)
 if(!m)throw Error('Date missing')
 const month=['January','February','March','April','May','June','July','August','September','October','November','December'].findIndex(x=>x===m[1]||x.slice(0,3)===m[1])
 const d=m[3]+'-'+String(month+1).padStart(2,'0')+'-'+m[2].padStart(2,'0')
 const time=Date.parse(d)
 if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==d||d>new Date().toISOString().slice(0,10))throw Error('Invalid date')
 return d
}

export function staleDay(date,now=Date.now()){
 const t=Date.parse(date),age=Math.floor(now/86400000)-Math.floor(t/86400000)
 return !Number.isFinite(age)||age<0||age>5
}
