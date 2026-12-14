export function publicFiles(path){
 if(path==='/source.zip'){
  const bytes=Uint8Array.from(atob(archive64),c=>c.charCodeAt(0))
  return new Response(bytes,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="gold-flow.zip"','Cache-Control':'no-cache'}})
 }
 const files={...sourceText,'backups.json':backups,'snapshot.json':seed,'markets.json':marketSeed,'catalog.json':catalog}
 const file=path.slice('/source/'.length)
 const home=path==='/source'||path==='/source/'
 if(!home&&!Object.hasOwn(files,file))return new Response('File not found',{status:404})
 const read=name=>typeof files[name]==='string'?files[name]:JSON.stringify(files[name])
 const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const names=Object.keys(files)
 const list=names.map(name=>'<a href="/source/'+name+'">'+name+'<small>'+Math.ceil(read(name).length/1024)+' KB</small></a>').join('')
 const title=home?'Project files':file
 const content=home?'<p>Browse the current code and bundled data. The ZIP contains all '+names.length+' files, including the setup guide.</p><section>'+list+'</section>':'<pre>'+esc(read(file))+'</pre>'
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Gold Flow</title>
 <style>*{box-sizing:border-box}body{background:#0a0c0f;color:#e8ebef;font:15px system-ui;margin:0}main{width:min(94%,1050px);margin:40px auto}nav,section a{display:flex;align-items:center;justify-content:space-between;gap:12px}nav{flex-wrap:wrap}a{color:#f1cb83;text-decoration:none}a:hover{text-decoration:underline}nav a:last-child{background:#f1cb83;color:#18150d;padding:10px 15px;font-weight:600;border-radius:8px}h1{margin:34px 0 10px;letter-spacing:-1px}p,small{color:#a3abb7}section,pre{background:#111418;border:1px solid #282d35;border-radius:12px;overflow:hidden}section a{padding:13px 20px;border-bottom:1px solid #282d35;font-family:monospace}section a:hover{background:#1e2229}pre{padding:20px;font:14px/1.65 monospace;white-space:pre-wrap;overflow-wrap:anywhere}</style>
 <main><nav><a href="/">← Gold Flow</a>${home?'':'<a href="/source">All files</a>'}<a href="/source.zip" download>Download ZIP ↓</a></nav><h1>${title}</h1>${content}</main></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}})
}
