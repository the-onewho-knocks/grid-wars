import {ratings,tier,signed} from './rating.js'
import {useState} from 'react'
import {account,activeProfile,profiles,selectProfile,saveProfile,records,opponent,titles,seatKey} from './history.js'
import './profile.css'

function duration(ms){
  const s=Math.floor(ms/1000)
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
}

export default function Profile({close}){
  const [user,setUser]=useState(activeProfile)
  const [editing,edit]=useState(user?null:'create')
  const [name,setName]=useState(localStorage.getItem('gw-name')||'')
  const [error,setError]=useState('')
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  function select(next){
    selectProfile(next);setUser(next);edit(null);setFilter('');setPage(0)
  }
  function submit(e){
    e.preventDefault()
    try{select(saveProfile(name,editing==='rename'?user.id:null))}
    catch(e){setError(e.message)}
  }
  if(editing) return <form className="profile" onSubmit={submit}>
    <label>{editing==='rename'?'New name':'Player name'}
      <input required maxLength={24} autoComplete="off" value={name} placeholder="Enter callsign" onChange={e=>setName(e.target.value)}/>
    </label>
    <p>Your profile, progress and match history are saved in this browser on this device.</p>
    <output>{error}</output>
    <button className="save">{editing==='rename'?'Save name':'Create profile'}</button>
    {user && <button type="button" onClick={()=>edit(null)}>Cancel</button>}
  </form>

  const history=records(user.id)
  const ladder=ratings(history)
  const finished=history.filter(m=>m.outcome)
  const completed=finished.filter(m=>m.outcome!=='Left')
  const visible=finished.filter(m=>!filter || m.mode===filter)
  const wins=completed.filter(m=>m.outcome==='Win').length
  const resume=history.filter(m=>m.seat)
  const games=Object.keys(titles).filter(mode=>finished.some(m=>m.mode===mode))
  function resumeRoom(m){
    sessionStorage.setItem(seatKey(user.id,m.mode),JSON.stringify(m.seat))
    close()
    location.hash=m.mode
  }
  return <div className="profile">
    {account()?<div className="profile-controls"><strong>{user.name}</strong><small>Signed in</small></div>:
    <div className="profile-controls">
      <select aria-label="Active player" value={user.id} onChange={e=>select(profiles().find(p=>p.id===e.target.value))}>
        {profiles().map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button onClick={()=>{setError('');setName(user.name);edit('rename')}}>Rename</button>
      <button onClick={()=>{setError('');setName('');edit('create')}}>+ New profile</button>
    </div>}
    <div className="profile-stats">
      {[[completed.length,'Completed'],[wins,'Wins'],[completed.length?Math.round(100*wins/completed.length)+'%':'—','Win rate']].map(([v,k])=>
        <div key={k}><strong>{v}</strong>{k}</div>)}
    </div>
    <h3>Skill ratings</h3>
    <div className="ladder">
      {Object.keys(titles).filter(k=>k!=='classic').map(key=>{
        const skill=ladder.games[key]
        return <div key={key}><b>{titles[key]}</b>
          <strong>{skill?.score ?? 1000}</strong>
          <small>{skill?tier(skill.score)+' · Best '+skill.best:'Unrated'}</small>
        </div>
      })}
    </div>
    <details className="rating-help"><summary>How ratings work</summary>
      <p>Each game starts at 1,000. This device estimates your skill with Elo using fixed opponents. Easy is 750, Medium 1,150, Hard 1,450 and random online 1,000. Beating a stronger opponent earns more. Only completed bot and random matches count.</p>
    </details>
    {!!resume.length && <><h3>In progress</h3>
      {resume.map(m=><button key={m.key} className="resume" onClick={()=>resumeRoom(m)}>
        {titles[m.mode]} · {opponent(m.kind)} · {m.moves} moves → Resume</button>)}
      <p>Clocks keep running. Rooms expire when the server restarts or after inactivity.</p></>}
    {!!completed.length && <><h3>Progress by game</h3>
      {games.map(mode=>{
        const matches=completed.filter(m=>m.mode===mode)
        const won=matches.filter(m=>m.outcome==='Win').length
        return matches.length?<div className="progress-game" key={mode}>
          {titles[mode]}<progress value={won} max={matches.length}/><span>{won}/{matches.length} wins</span>
        </div>:null
      })}</>}
    <div className="profile-controls"><h3>Match history</h3>
      {!!games.length && <select aria-label="Filter history" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}>
        <option value="">All games</option>
        {games.map(k=><option key={k} value={k}>{titles[k]}</option>)}
      </select>}
    </div>
    {!visible.length && <p>Complete a match to see your first result.</p>}
    {visible.slice(page*6,page*6+6).map(m=><div className="profile-row" key={m.key}>
      <div>{titles[m.mode]} · {opponent(m.kind)}<strong data-result={m.outcome}>{m.outcome}
        {ladder.changes.has(m.key) && ' · '+signed(ladder.changes.get(m.key).delta)+' pts'}</strong></div>
      <small>{new Date(m.date).toLocaleString()} · {m.reason}{m.duration!=null && ' · '+duration(m.duration)}{m.moves!=null && ' · '+m.moves+' moves'}</small>
    </div>)}
    {page>0 && <button onClick={()=>setPage(page-1)}>Newer</button>}
    {(page+1)*6<visible.length && <button onClick={()=>setPage(page+1)}>Older</button>}
    <p>{account()?"Completed matches sync to your account.":"Saved on this device."} Pass & play counts Player 1. Matches you leave are excluded from win rate.</p>
  </div>
}
