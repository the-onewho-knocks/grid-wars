import assert from 'node:assert/strict'
const root=process.argv[2] || 'http://127.0.0.1:5173/api/'
async function api(mode,action,user={},id=-1,second=-1,kind='private'){
  const params=new URLSearchParams({mode,room:user.code,id,second,kind})
  const r=await fetch(root+'duel/'+action+'?'+params,{method:'POST',headers:{'X-Hex':'1','X-Player':user.key||''}})
  assert.equal(r.status,200,mode+' '+action+' '+r.status)
  return r.json()
}
function search(mode,name='Pilot'){
  const ws=new WebSocket(root.replace(/^http/,'ws')+'queue/?mode='+mode+'&callsign='+name)
  const ticket=new Promise((resolve,reject)=>{
    ws.onmessage=e=>resolve(JSON.parse(e.data))
    ws.onerror=()=>reject(new Error('Socket failed'))
    ws.onclose=()=>resolve(null)
  })
  return {ws,ticket}
}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const canceled=search('hex')
await new Promise((ok,no)=>{canceled.ws.onopen=ok;canceled.ws.onerror=no})
canceled.ws.close()
await canceled.ticket
const first=search('hex'), unrelated=search('delta'), second=search('hex','Rook')
const [a,b]=await Promise.all([first.ticket,second.ticket])
assert.ok(a && b)
assert.equal(a.code,b.code)
assert.notEqual(a.player,b.player)
const names=(await api('hex','state',a)).Callsigns
assert.equal(names[a.player-1],'Pilot')
assert.equal(names[b.player-1],'Rook')
unrelated.ws.close()
assert.equal(await unrelated.ticket,null)
const winner=a.player===1?a:b
const other=a.player===1?b:a
await api('hex','move',winner,0)
assert.equal((await api('hex','state',other)).Board[0],1)
console.log('Pairing, separation, cancellation and room state passed')
const disconnect=(async()=>{
  await pause(5600)
  assert.ok((await api('hex','state',winner)).Away)
  await api('hex','state',other)
  assert.ok(!(await api('hex','state',winner)).Away)
  for(let i=0;i<5;i++){await pause(4100); await api('hex','state',winner)}
  const end=await api('hex','state',winner)
  assert.equal(end.Winner,1)
  assert.equal(end.Result,'Disconnected')
  console.log('Reconnect and disconnect passed')
})()
for(const [mode,id] of Object.entries({hex:60,delta:25,crown:84,relay:112,spire:40,gridwars:24})){
  for(const kind of ['local','easy','medium','hard']){
    const u=await api(mode,'create',{},-1,-1,kind)
    let g=await api(mode,'move',u,id,id+1)
    if(kind==='local'){
      assert.equal(g.Turn,2)
      g=await api(mode,'move',u,id-2,id-1)
    }
    assert.ok(g.Board.includes(2))
    assert.equal(g.Turn,1)
  }
  console.log(mode,'passed local and 3 levels')
}
await disconnect
