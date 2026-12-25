import assert from 'node:assert/strict'
const root=process.argv[2] || 'http://127.0.0.1:5173/api/duel/'
async function call(action,user={},id){
  const query=new URLSearchParams({mode:'crown',room:user.code,id})
  query.set('callsign',action==='join'?'Rook':'Knight')
  const res=await fetch(root+action+'?'+query,{method:'POST',headers:{'X-Hex':'1','X-Player':user.key||''}})
  assert.equal(res.status,200,action)
  return res.json()
}
const a=await call('create')
const b=await call('join',a)
for(let i=0;i<7;i++){
  await call('move',a,6+i)
  if(i<6) await call('move',b,84+i)
}
const end=await call('state',a)
assert.equal(end.Result,'Bridge')
assert.equal(end.Moves,13)
assert.ok(end.Duration>=0)
await new Promise(ok=>setTimeout(ok,200))
assert.equal((await call('state',b)).Duration,end.Duration)
assert.equal((await call('rematch',a)).ticket,null)
await call('withdraw',a)
assert.equal((await call('rematch',b)).ticket,null)
const first=(await call('rematch',a)).ticket
const second=(await call('rematch',b)).ticket
assert.notEqual(first.code,a.code)
assert.equal(first.code,second.code)
assert.equal(first.player,2)
assert.deepEqual((await call('state',first)).Callsigns,['Rook','Knight'])
assert.equal(second.player,1)
assert.equal((await call('state',first)).Moves,0)
assert.equal((await call('move',second,84)).Moves,1)
console.log('Bridge result, frozen stats, withdrawal, rematch and seat swap passed')
