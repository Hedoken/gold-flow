import http from 'node:http'
import app from './dist/server/index.js'
http.createServer(async(req,res)=>{try{const r=await app.fetch(new Request('http://localhost'+req.url));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch{res.statusCode=500;res.end("Request failed")}}).listen(process.env.PORT||3000,'127.0.0.1')
