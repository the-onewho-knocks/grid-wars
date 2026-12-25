import assert from 'node:assert/strict'
const url=process.argv[2] || 'http://127.0.0.1:5173/api/duel/'
async function api(mode,action,user={},move=[],status=200){
  const [id,second]=[move].flat()
  const query=new URLSearchParams({mode,room:user.code,id,second})
  query.set('callsign',action==='join'?'Rook':'Knight')
  const res=await fetch(url+action+'?'+query,{method:'POST',headers:{'X-Hex':'1','X-Player':user.key||''}})
  assert.equal(res.status,status,mode+' '+action+' '+move+' '+res.status)
  return res.json()
}
async function room(mode){
  const a=await api(mode,'create')
  await api(mode==='delta'?'relay':'delta','join',a,[],409)
  const b=await api(mode,'join',a)
  await api(mode,'move',b,0,409)
  return [a,b]
}
async function match(mode,result,moves,other){
  const [a,b]=await room(mode)
  let end
  for(const [i,move] of moves.entries()){
    end=await api(mode,'move',a,move)
    if(i<moves.length-1) await api(mode,'move',b,other[i])
  }
  assert.equal(end.Winner,1)
  assert.equal(end.Result,result)
  await api(mode,'move',b,1,409)
  console.log(result,'passed')
}
const filler=[6,8,10,12,19,21,23,25,32,34]
await match('crown','Ring',[85,97,96,83,71,72],filler)
await match('crown','Bridge',[6,7,8,9,10,11,12],[84,85,86,87,88,89])
await match('crown','Fork',[18,19,20,21,22,23,24,25,7],[84,85,86,87,88,89,90,96])
await match('delta','Three sides',[0,1,2,3,4,5,6,7,8,9,10],[11,12,13,14,15,16,17,18,19,22])
await match('spire','Summit',[[36,37],[38,39],[40,41],[42,43],[44,35]],[[4,5],[6,7],[12,13],[14,15]])
await match('relay','Relay',[7,38,67,98,127,158,187,218],[15,30,45,60,75,90,105])
const [a,b]=await room('spire')
await api('spire','move',a,[40,42],409)
await api('spire','move',a,[40,41])
await api('spire','move',b,[42,43])
const stacked=await api('spire','move',a,[41,42])
assert.equal(stacked.Height[42],2)
assert.equal(stacked.Board[42],1)
const [c,d]=await room('relay')
await api('relay','move',c,15,409)
await api('relay','move',c,32)
await api('relay','move',d,33)
await api('relay','move',c,63)
const blocked=await api('relay','move',d,62)
assert.equal(blocked.Links.length,1)
console.log('Stacking and blocked links passed')
