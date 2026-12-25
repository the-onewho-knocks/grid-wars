// Exercise the local shared round using the same cooldown and seats as real players.
const api='http://127.0.0.1:5094/api/classic/'
async function post(action, body, token=''){
  const response=await fetch(api+action,{method:'POST',headers:{'Content-Type':'application/json','X-Battle-Token':token},body:JSON.stringify(body)})
  if(!response.ok)throw Error(await response.text() || response.statusText)
  return response.json()
}
const players=await Promise.all(['#bbff00','#dd3344','#4499ff','#cc44aa','#22ffaa'].map((color,i)=>post('register',{name:'Bot '+i,color})))
const occupied=new Set((await (await fetch(api+'tiles')).json()).map(t=>t.id))
let index=0
for(let tileId=1;tileId<=1000;tileId++){
  if(occupied.has(tileId))continue
  const {id,token}=players[index++%players.length]
  await post('capture',{tileId,userId:id},token)
  await new Promise(done=>setTimeout(done,500))
}
