import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {HubConnectionBuilder} from '@microsoft/signalr'

const base='http://127.0.0.1:15094'
const server=spawn(process.env.DOTNET || 'dotnet',[resolve('../hex-backend/bin/Debug/net10.0/GridWars.dll'),'--urls',base],{
  cwd:mkdtempSync(join(tmpdir(),'gw-test-')),stdio:'inherit',
  env:{...process.env,Logging__LogLevel__Default:'Warning',ConnectionStrings__Postgres:undefined,ConnectionStrings__Redis:undefined}
})
const hub=new HubConnectionBuilder().withUrl(base+'/api/classic/live').build()
let cookie=''
async function call(path,body,status=200,token=''){
  const res=await fetch(base+'/api/'+path,{
    method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Grid-Wars':'1','X-Battle-Token':token,cookie},
    body:JSON.stringify(body)})
  const text=await res.text()
  assert.equal(res.status,status,path+' '+res.status+' '+text.slice(0,120))
  if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
  if(status===200 && text)return JSON.parse(text)
}
try{
  for(let i=0;i<100;i++){
    if(server.exitCode!==null)throw Error('Server failed')
    if(await fetch(base+'/health').catch(()=>false))break
    await new Promise(done=>setTimeout(done,100))
  }
  const credentials={name:'Test',email:'tester@example.org',password:'local test password'}
  const {user}=await call('auth/signup',credentials)
  await call('auth/signup',credentials,400)
  assert.equal((await call('auth/session')).user.id,user.id)
  for(let i=0;i<2;i++)await call('auth/history',{playerId:user.id,entry:{key:'hex:test:1',outcome:'Win',mode:'hex'}})
  await call('auth/logout',{})
  assert.equal((await call('auth/session')).user,null)
  await call('auth/login',{...credentials,password:'incorrect test'},401)
  assert.equal((await call('auth/login',credentials)).user.history.length,1)
  const events=[]
  hub.on('event',event=>events.push(event))
  await hub.start()
  const a=await call('classic/register',{name:'One',color:'#ff2222'})
  const b=await call('classic/register',{name:'Two',color:'#22ffff'})
  const move={tileId:1,userId:a.id}
  await call('classic/capture',move,401,b.token)
  await call('classic/capture',move,200,a.token)
  await call('classic/capture',{...move,tileId:2},429,a.token)
  await call('classic/capture',{...move,userId:b.id},409,b.token)
  assert.equal((await call('classic/leaderboard'))[0].count,1)
  assert.equal((await call('classic/tiles'))[0].ownerId,a.id)
  for(let i=0;i<50 && !events.length;i++)await new Promise(done=>setTimeout(done,20))
  assert.equal(events[0].ownerId,a.id)
  console.log('Identity, match sync, shared captures and SignalR passed')
}finally{
  await hub.stop()
  server.kill()
}
