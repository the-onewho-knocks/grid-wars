export const titles={
  hex:'Hex',gridwars:'Grid Wars',delta:'Delta',crown:'Crown',spire:'Spire',relay:'Relay',classic:'Shared battlefield',
}
export const opponent=kind=>({local:'Pass & play',online:'Online',private:'Private room',classic:'Multiplayer'})[kind] || 'Bot · '+kind

function read(key,fallback){
  try {return JSON.parse(localStorage.getItem(key)) ?? fallback}
  catch {return fallback}
}

export function profiles(){
  return read('gw-profiles',[])
}
let signedIn=null
export function setAccount(user){
  signedIn=user?{id:user.id,name:user.name}:null
  if(!user)return
  const remote=new Set()
  for(const entry of user.history||[]){
    remote.add(entry.key)
    localStorage.setItem('gw-match:'+user.id+':'+entry.key,JSON.stringify(entry))
  }
  for(const entry of records(user.id)){
    if(entry.outcome && !remote.has(entry.key))syncResult(user.id,entry)
  }
}
export function syncResult(playerId,entry){
  if(!entry.outcome || signedIn?.id!==playerId)return
  // Local results remain available for retry on the next session refresh.
  fetch('/api/auth/history',{method:'POST',keepalive:true,
    headers:{'Content-Type':'application/json','X-Grid-Wars':'1'},
    body:JSON.stringify({playerId,entry})}).catch(()=>{})
}
export function account(){return signedIn}
export function activeProfile(){
  if(signedIn)return signedIn
  const id=localStorage.getItem('gw-active')
  return profiles().find(p=>p.id===id)
}
export function selectProfile(profile){
  localStorage.setItem('gw-active',profile.id)
  localStorage.setItem('gw-name',profile.name)
}
export function saveProfile(name,id){
  const list=profiles()
  const value=name.trim()
  if(!value) throw Error('Enter a player name.')
  if(list.some(p=>p.id!==id && p.name.toLowerCase()===value.toLowerCase())) throw Error('That name is already in use.')
  const profile={name:value,id:id||(crypto.randomUUID?.() || Date.now().toString(36))}
  localStorage.setItem('gw-profiles',JSON.stringify([...list.filter(p=>p.id!==id),profile]))
  selectProfile(profile)
  return profile
}

export const seatKey=(id,mode)=>id?'gw-seat:'+id+':'+mode:mode
export function records(id){
  const prefix='gw-match:'+id+':'
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>read(k,null))
    .filter(Boolean).sort((a,b)=>b.date-a.date)
}
export function record(id,entry){
  if(!id)return
  const key='gw-match:'+id+':'+entry.key
  const old=read(key,null)
  if(old?.outcome || (old && !entry.outcome && old.moves===entry.moves))return
  const result={...entry,date:Date.now()}
  localStorage.setItem(key,JSON.stringify(result))
  syncResult(id,result)
}

export function saveDuel(id,mode,seat,game,leaving=false){
  if(!id || !seat)return
  const key=mode+':'+seat.code+':'+seat.player
  if(leaving && !game?.Ready){
    localStorage.removeItem('gw-match:'+id+':'+key)
    return
  }
  const outcome=leaving?'Left':game.Winner===3?'Draw':game.Winner?game.Winner===seat.player?'Win':'Loss':null
  record(id,{key,mode,kind:seat.kind,outcome,moves:game.Moves||0,duration:game.Duration,
    reason:leaving?'Left match':game.Result || (game.Winner===3?'Draw':game.Winner?'Connected':''),
    seat:outcome?undefined:seat})
}

