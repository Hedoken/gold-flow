import fs from 'node:fs'
import {parse,combine,funds,worldwide,merge} from './source.mjs'
if(process.argv[2]){
const data=merge([], [...funds.map(f=>parse(fs.readFileSync(process.argv[2]+'/'+f.toLowerCase(),'utf8'),f)),worldwide(fs.readFileSync(process.argv[2]+'/units.csv','utf8'))])
console.log(data[0],data.filter(r=>r.slice(1).flat().includes(null)).length)
fs.writeFileSync('snapshot.json',JSON.stringify(data))
}
const auditCode=fs.readFileSync('audit.mjs','utf8').split('\n').slice(1).join('\n')
const issuerParser=auditCode.slice(0,auditCode.indexOf('export async function reconcile')).replaceAll('export ','')
const checks=fs.readFileSync('workbook.mjs','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('validation.mjs','utf8').replaceAll('export function ','function ')
const catalog=fs.readFileSync('catalog.json','utf8')
const markets=fs.readFileSync('markets.json','utf8')
const html=fs.readFileSync('page.html','utf8').replace('__CHECKS__',()=>checks+'\n'+issuerParser).replace('__LEADERS__',fs.readFileSync('leaders.json','utf8')).replace('__CATALOG__',catalog).replace('__MARKETS__',markets).replace('__DATA__',fs.readFileSync('snapshot.json','utf8')).replace('__FUNDS__',JSON.stringify(funds))
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js',checks+'\n'+auditCode+'\n'+fs.readFileSync('source.mjs','utf8')+'\nconst catalog='+catalog+';const backups='+fs.readFileSync('backups.json','utf8')+';const marketSeed='+markets+';const seed='+fs.readFileSync('snapshot.json','utf8')+';const html='+JSON.stringify(html)+';\n'+fs.readFileSync('worker.js','utf8'))
if(process.argv[2])fs.writeFileSync('../GoldFlows.html',html)

import {execFileSync} from 'node:child_process'
const sources=['leaders.json','workbook.mjs','audit.mjs','validation.mjs','test.mjs','README.md','page.html','source.mjs','worker.js','files.mjs','build.mjs','dev.mjs','package.json']
const publicList=[...sources,'catalog.json','snapshot.json','markets.json','backups.json']
const archive=execFileSync('zip',['-q','-X','-',...publicList],{maxBuffer:12*1024*1024})
const sourceText=Object.fromEntries(sources.map(name=>[name,fs.readFileSync(name,'utf8')]))
fs.appendFileSync('dist/server/index.js','\nconst sourceText='+JSON.stringify(sourceText)+';const archive64='+JSON.stringify(archive.toString('base64'))+';\n'+fs.readFileSync('files.mjs','utf8'))

fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/index.html',html)

fs.copyFileSync('backups.json','docs/backups.json')
