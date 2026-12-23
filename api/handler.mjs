import {get,put} from '@vercel/blob'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {DatabaseSync} from 'node:sqlite'
import {application} from '../server/http.mjs'
import {database} from '../server/db.mjs'
export const config={api:{bodyParser:false}}
for(const k of Object.keys(process.env))if(k.startsWith('HAZTAP_'))process.env[k]=process.env[k].trim()
const memory=database(':memory:')
const files={access:'private',useCache:false}
async function serve(req,url,body){
 const snapshot=await get('db/showcase.sqlite',files)
 if(!snapshot || snapshot.statusCode!==200)throw Error('Missing database')
 const bytes=Buffer.from(await new Response(snapshot.stream).arrayBuffer())
 const folder=mkdtempSync(join(tmpdir(),'haztap-')),file=join(folder,'accounts.sqlite')
 let db
 try{
  writeFileSync(file,bytes)
  db=new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON')
  const app=application(memory,{personalDb:db,demo:false,production:true})
  const input=Object.assign(Readable.from([body]),{method:req.method,headers:req.headers,url,socket:{remoteAddress:req.headers['x-vercel-forwarded-for']||req.socket.remoteAddress}})
  const out={headers:{},setHeader(k,v){this.headers[k]=v},writeHead(code,headers){this.code=code;Object.assign(this.headers,headers)},end(data){this.data=data}}
  await app.listeners('request')[0](input,out)
  db.close();db=null
  const after=readFileSync(file)
  if(!after.equals(bytes))await put('db/showcase.sqlite',after,{access:'private',allowOverwrite:true,addRandomSuffix:false,ifMatch:snapshot.blob.etag.replace(/^W\//,''),contentType:'application/octet-stream'})
  return out
 }finally{db?.close();rmSync(folder,{recursive:true,force:true})}
}
export default async function handler(req,res){
 try{
  const path=new URL(req.url,'https://local')
  const route=path.searchParams.get('route')
  if(path.pathname==='/api/handler'&&route)path.pathname='/api/'+route
  path.searchParams.delete('route')
  if(!/^\/api\/[\w/-]+$/.test(path.pathname))return res.writeHead(404).end()
  const chunks=[]
  for await(const b of req)chunks.push(Buffer.from(b))
  const body=Buffer.concat(chunks)
  for(let i=0;i<5;i++){
   try{
    const out=await serve(req,path.pathname+path.search,body)
    res.writeHead(out.code,out.headers);res.end(out.data);return
   }catch(e){if(e.name!=='BlobPreconditionFailedError'||i===4)throw e}
  }
 }catch(e){console.error('Server error',e.name,e.code);res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({error:'Xidmət müvəqqəti əlçatan deyil.'}))}
}
