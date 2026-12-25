import assert from 'node:assert/strict'
const base = process.argv[2] || 'http://localhost:5173/api/hex'
async function api(action, player={}, id='', status=200) {
  const res = await fetch(base+'/'+action+'?callsign=Pilot&room='+player.code+'&id='+id,
    {method:'POST',headers:{'X-Hex':'1','X-Player':player.key || ''}})
  assert.equal(res.status,status,action+' '+id+' '+res.status)
  return res.json()
}
for (const pinkWins of [false,true]) {
  const a = await api('create')
  assert.equal((await api('state',a)).Ready,false)
  await api('move',a,1,409)
  const b = await api('join',a)
  await api('join',a,'',409)
  await api('move',b,2,409)
  await api('move',a,121,409)
  for(let i=0;i<11;i++) {
    const id = pinkWins ? i+11 : 10+i*10
    await api('move',a,id)
    if (!i) await api('move',b,id,409)
    if (pinkWins || i<10) await api('move',b,pinkWins ? i : 11*i)
  }
  const end = await api('state',b)
  assert.equal(end.Winner,pinkWins?2:1)
  assert.equal(end.Path.length,11)
  await api('move',a,115,409)
}
console.log('Both multiplayer matches passed')
