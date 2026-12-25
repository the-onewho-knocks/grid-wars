import assert from 'node:assert/strict'
import {activeProfile,saveProfile,records,saveDuel,seatKey} from './src/history.js'
import {palette,previewStyle} from './src/palette.js'

globalThis.localStorage={
  getItem(key){return this[key]??null},
  setItem(key,value){this[key]=value},
  removeItem(key){delete this[key]}
}
const a=saveProfile('Player A')
const seat={code:'abcde123',player:1,kind:'medium',key:'example'}
const session={Ready:true,Moves:3,Winner:0}
saveDuel(a.id,'delta',seat,session)
assert.equal(records(a.id)[0].seat.key,seat.key)
const b=saveProfile('Player B')
assert.equal(activeProfile().id,b.id)
assert.equal(records(b.id).length,0)
assert.notEqual(seatKey(a.id,'delta'),seatKey(b.id,'delta'))
assert.throws(()=>saveProfile('player a'))
saveProfile('Renamed',a.id)
const final={...session,Winner:1,Duration:4700,Result:'Three sides',Moves:21}
saveDuel(a.id,'delta',seat,final)
saveDuel(a.id,'delta',seat,final)
assert.equal(records(a.id).length,1)
assert.equal(records(a.id)[0].outcome,'Win')
assert.equal(records(a.id)[0].seat,undefined)
assert.equal(records(a.id)[0].duration,4700)
assert.equal(activeProfile().name,'Renamed')
for(let i=0;i<360;i++){
  const code=i.toString(16).padStart(8,'0')
  const {style,names}=palette(code)
  const hues=Object.values(style).map(c=>Number(c.match(/\d+/)[0]))
  assert.equal(Math.abs(hues[0]-hues[1]),180)
  assert.notEqual(names[1],names[2])
  assert.deepEqual(style,palette(code.toUpperCase()).style)
}
console.log('Profile separation, resume, deduplication, rename and all 360 opposite color pairs passed')

const {ratings,tier}=await import('./src/rating.js')
const rated=(kind,outcome,mode='crown')=>({kind,outcome,mode,key:kind})
const hard=rated('hard','Win')
const easy=rated('easy','Win')
const score=game=>ratings([game]).games.crown.score
assert.ok(score(hard)>score(easy))
assert.ok(score(rated('easy','Loss'))<score(rated('hard','Loss')))
assert.equal(score(rated('online','Draw')),1000)
const ladder=ratings([rated('private','Win'),rated('local','Win'),rated('easy','Left'),rated('medium','Loss','hex'),hard])
assert.equal(ladder.games.crown.score,score(hard))
assert.equal(ladder.games.crown.played,1)
assert.equal(ladder.games.hex.best,1000)
assert.equal(tier(ladder.games.hex.score),'Bronze')
assert.equal(ladder.changes.size,2)
console.log('Rating changes, difficulty weighting, best scores and unrated matches passed')

const previews=['gridwars','hex','crown','delta','spire','relay'].flatMap(mode=>Object.values(previewStyle(mode)))
assert.equal(new Set(previews).size,12)
console.log('Six preview palettes use 12 distinct colors')
